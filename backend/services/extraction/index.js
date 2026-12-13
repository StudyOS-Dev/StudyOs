const fs = require("fs");
const path = require("path");

const ResourceExtraction = require("../../models/ResourceExtraction");
const ExtractionChunk = require("../../models/ExtractionChunk");
const Resource = require("../../models/Resource");
const Note = require("../../models/Note");
const { createQueue } = require("./queue");
const { chunkUnits } = require("./chunker");

const textExtractor = require("./extractors/text");
const pdfExtractor = require("./extractors/pdf");
const pptxExtractor = require("./extractors/pptx");
const noteExtractor = require("./extractors/note");

const EXTRACTOR_VERSION = 1;
const MAX_EXTRACT_CHARS = 1_500_000;
const EXTRACTION_TIMEOUT_MS = 60_000;
const STALE_PROCESSING_MS = 90_000; // 90s (safely above 60s extraction timeout)
const UPLOAD_DIR = path.resolve(__dirname, "../../uploads/resources");

const VISION_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const TEXT_EXTENSIONS = new Set([".txt", ".md"]);
const PPTX_EXTENSIONS = new Set([".pptx", ".ppsx"]);

const queue = createQueue((extractionId) => processExtractionJob(extractionId), 2);

/**
 * Resolves a resource file path safely inside UPLOAD_DIR to prevent path traversal.
 */
function resolveSafeResourcePath(storageFilename) {
  if (!storageFilename || typeof storageFilename !== "string") return null;
  const safeName = path.basename(storageFilename);
  if (safeName !== storageFilename) return null;
  const fullPath = path.join(UPLOAD_DIR, safeName);
  const resolved = path.resolve(fullPath);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

/**
 * Computes the current source fingerprint for change detection.
 */
async function computeSourceFingerprint(sourceType, sourceDoc) {
  if (sourceType === "resource") {
    return `${sourceDoc.size}:${sourceDoc.storageFilename}`;
  }
  const result = await noteExtractor.extract({
    title: sourceDoc.title,
    content: sourceDoc.content
  });
  return result.fingerprint || "";
}

/**
 * Runs a promise with a strict upper-bound timeout to prevent hung parsers from stalling workers.
 */
function runWithTimeout(promise, timeoutMs, abortController = null) {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => {
      if (abortController && !abortController.signal.aborted) {
        abortController.abort(new Error("Timed out"));
      }
      const err = new Error("Timed out");
      err.code = "EXTRACTION_TIMEOUT";
      reject(err);
    }, timeoutMs);
    if (typeof timerId.unref === "function") {
      timerId.unref();
    }
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

/**
 * Executes the extraction pipeline for a single resource document without touching the DB.
 */
async function runResourceExtraction(resource, signal = null) {
  const ext = path.extname(resource.storageFilename || resource.originalName || resource.name || "").toLowerCase();

  if (ext === ".ppt") {
    return {
      status: "unsupported",
      statusReason: "Legacy .ppt is not supported. Save as .pptx.",
      units: [],
      warnings: []
    };
  }

  if (VISION_EXTENSIONS.has(ext)) {
    return {
      status: "vision_only",
      statusReason: "Image. Will be read with vision when used in chat.",
      units: [],
      warnings: []
    };
  }

  const filePath = resolveSafeResourcePath(resource.storageFilename);
  if (!filePath) {
    return {
      status: "failed",
      statusReason: "File missing on disk",
      units: [],
      warnings: []
    };
  }

  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
  } catch (_) {
    return {
      status: "failed",
      statusReason: "File missing on disk",
      units: [],
      warnings: []
    };
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    return textExtractor.extract({ filePath, ext, name: resource.name, signal });
  }
  if (ext === ".pdf") {
    return pdfExtractor.extract({ filePath, name: resource.name, signal });
  }
  if (PPTX_EXTENSIONS.has(ext)) {
    return pptxExtractor.extract({ filePath, name: resource.name, signal });
  }

  return {
    status: "unsupported",
    statusReason: `Unsupported file format (${ext || resource.mimeType || "unknown"}).`,
    units: [],
    warnings: []
  };
}

/**
 * Atomically claims and executes a pending extraction job, replacing chunks before
 * updating the summary metadata document. Never throws unhandled rejections.
 */
async function processExtractionJob(extractionId) {
  const jobStartMs = Date.now();
  let claimedJob = null;
  const abortController = new AbortController();

  try {
    claimedJob = await ResourceExtraction.findOneAndUpdate(
      { _id: extractionId, status: "pending" },
      {
        $set: {
          status: "processing",
          processingStartedAt: new Date(),
          errorMessage: ""
        },
        $inc: { attempts: 1 }
      },
      { returnDocument: "after" }
    );

    if (!claimedJob) {
      return;
    }

    const workPromise = (async () => {
      let sourceDoc = null;
      let folderId = claimedJob.folder || null;
      let sourceName = claimedJob.sourceName || "";
      let mimeType = claimedJob.mimeType || "";
      let sourceFingerprint = claimedJob.sourceFingerprint || "";
      let extractResult = null;
      let noteParseMs = 0;

      if (claimedJob.sourceType === "resource") {
        sourceDoc = await Resource.findOne({
          _id: claimedJob.sourceId,
          owner: claimedJob.owner
        }).lean();

        if (!sourceDoc) {
          extractResult = {
            status: "failed",
            statusReason: "Source resource not found.",
            units: [],
            warnings: []
          };
        } else {
          folderId = sourceDoc.folder;
          sourceName = sourceDoc.name || "";
          mimeType = sourceDoc.mimeType || "";
          sourceFingerprint = `${sourceDoc.size}:${sourceDoc.storageFilename}`;
          extractResult = await runResourceExtraction(sourceDoc, abortController.signal);
        }
      } else {
        sourceDoc = await Note.findOne({
          _id: claimedJob.sourceId,
          owner: claimedJob.owner
        })
          .select("content title folder owner")
          .lean();

        if (!sourceDoc) {
          extractResult = {
            status: "failed",
            statusReason: "Source note not found.",
            units: [],
            warnings: []
          };
        } else {
          folderId = sourceDoc.folder || null;
          sourceName = sourceDoc.title || "Untitled Note";
          mimeType = "text/html";
          const noteStart = Date.now();
          extractResult = await noteExtractor.extract(sourceDoc);
          noteParseMs = Date.now() - noteStart;
          sourceFingerprint = extractResult.fingerprint || "";
        }
      }

      const fileReadMs = extractResult.timings?.fileReadMs ?? 0;
      const parserMs = extractResult.timings?.parseMs ?? noteParseMs;

      const warnings = Array.isArray(extractResult.warnings) ? [...extractResult.warnings] : [];
      const shouldChunk =
        extractResult.status !== "failed" &&
        extractResult.status !== "unsupported" &&
        extractResult.status !== "vision_only";

      const chunkStart = Date.now();
      const chunkResult = shouldChunk
        ? chunkUnits(extractResult.units || [], { maxTotalChars: MAX_EXTRACT_CHARS })
        : { chunks: [], charCount: 0, tokenEstimate: 0, truncated: false };
      const chunkingMs = Date.now() - chunkStart;

      if (chunkResult.truncated && !warnings.includes("truncated")) {
        warnings.push("truncated");
      }

      let finalStatus = extractResult.status || "ready";
      let statusReason = extractResult.statusReason || "";

      if (finalStatus === "ready" && chunkResult.chunks.length === 0) {
        finalStatus = "low_text";
        statusReason = statusReason || "No readable text found.";
      }

      const errorMessage = finalStatus === "failed" ? (statusReason || "Extraction failed.") : "";

      const dbStart = Date.now();
      // Replace chunks in strict order: delete old -> insert new -> update metadata doc
      await ExtractionChunk.deleteMany({ extraction: claimedJob._id });

      if (chunkResult.chunks.length > 0) {
        const chunkDocs = chunkResult.chunks.map((c) => ({
          extraction: claimedJob._id,
          owner: claimedJob.owner,
          folder: folderId,
          sourceType: claimedJob.sourceType,
          sourceId: claimedJob.sourceId,
          chunkIndex: c.chunkIndex,
          text: c.text,
          charCount: c.charCount,
          tokenEstimate: c.tokenEstimate,
          locator: c.locator
        }));
        await ExtractionChunk.insertMany(chunkDocs);
      }

      await ResourceExtraction.updateOne(
        { _id: claimedJob._id },
        {
          $set: {
            folder: folderId,
            sourceName,
            mimeType,
            status: finalStatus,
            statusReason,
            errorMessage,
            extractorVersion: EXTRACTOR_VERSION,
            sourceFingerprint,
            pageCount: extractResult.pageCount || 0,
            slideCount: extractResult.slideCount || 0,
            charCount: chunkResult.charCount,
            chunkCount: chunkResult.chunks.length,
            tokenEstimate: chunkResult.tokenEstimate,
            warnings,
            extractedAt: new Date()
          }
        }
      );
      const dbSaveMs = Date.now() - dbStart;

      console.log(
        JSON.stringify({
          event: "extraction_timing",
          extractionId: claimedJob._id.toString(),
          sourceType: claimedJob.sourceType,
          status: finalStatus,
          fileReadMs,
          parserMs,
          chunkingMs,
          dbSaveMs,
          totalMs: Date.now() - jobStartMs,
          chunkCount: chunkResult.chunks.length
        })
      );
    })();

    await runWithTimeout(workPromise, EXTRACTION_TIMEOUT_MS, abortController);
  } catch (err) {
    const idForLog = claimedJob ? claimedJob._id.toString() : String(extractionId);
    console.error("StudyOS Extraction: Job failed", {
      extractionId: idForLog,
      totalMs: Date.now() - jobStartMs,
      error: err && err.message ? err.message : String(err)
    });

    if (claimedJob) {
      try {
        const reason = err && err.message === "Timed out"
          ? "Timed out after 60s."
          : (err && err.message ? String(err.message).slice(0, 240) : "Extraction failed.");
        await ResourceExtraction.updateOne(
          { _id: claimedJob._id },
          {
            $set: {
              status: "failed",
              statusReason: reason,
              errorMessage: reason
            }
          }
        );
      } catch (updateErr) {
        console.error("StudyOS Extraction: Failed to mark job as failed", {
          extractionId: idForLog,
          error: updateErr && updateErr.message ? updateErr.message : String(updateErr)
        });
      }
    }
  }
}

/**
 * Verifies source ownership, upserts a ResourceExtraction doc to 'pending' (unless already
 * up-to-date and force is false), and schedules asynchronous extraction.
 */
async function enqueueExtraction({ owner, sourceType, sourceId, force = false }) {
  if (!owner || !sourceType || !sourceId) return null;

  const cleanSourceId = String(sourceId);
  let sourceDoc = null;
  let folderId = null;
  let sourceName = "";
  let mimeType = "";

  if (sourceType === "resource") {
    sourceDoc = await Resource.findOne({ _id: cleanSourceId, owner }).lean();
    if (!sourceDoc) return null;
    folderId = sourceDoc.folder;
    sourceName = sourceDoc.name || "";
    mimeType = sourceDoc.mimeType || "";
  } else if (sourceType === "note") {
    sourceDoc = await Note.findOne({ _id: cleanSourceId, owner })
      .select("content title folder owner")
      .lean();
    if (!sourceDoc) return null;
    folderId = sourceDoc.folder || null;
    sourceName = sourceDoc.title || "Untitled Note";
    mimeType = "text/html";
  } else {
    return null;
  }

  const fingerprint = await computeSourceFingerprint(sourceType, sourceDoc);
  const existing = await ResourceExtraction.findOne({
    owner,
    sourceType,
    sourceId: cleanSourceId
  });

  if (existing && !force) {
    const isSameSource =
      existing.sourceFingerprint === fingerprint &&
      existing.extractorVersion === EXTRACTOR_VERSION;

    if (existing.status === "ready" && isSameSource) {
      return existing;
    }
    if (existing.status === "processing") {
      const startedMs = existing.processingStartedAt
        ? new Date(existing.processingStartedAt).getTime()
        : 0;
      if (startedMs && Date.now() - startedMs <= STALE_PROCESSING_MS) {
        return existing;
      }
    }
    if (existing.status === "pending" && isSameSource) {
      queue.enqueue(existing._id.toString());
      return existing;
    }
  }

  const updateFilter = { owner, sourceType, sourceId: cleanSourceId };
  const updatePayload = {
    $set: {
      folder: folderId,
      sourceName,
      mimeType,
      status: "pending",
      statusReason: "",
      errorMessage: "",
      extractorVersion: EXTRACTOR_VERSION,
      sourceFingerprint: fingerprint,
      processingStartedAt: null
    }
  };

  let doc;
  try {
    doc = await ResourceExtraction.findOneAndUpdate(
      updateFilter,
      updatePayload,
      { upsert: true, returnDocument: "after" }
    );
  } catch (err) {
    // Handle concurrent insert race cleanly without surfacing E11000
    if (err && err.code === 11000) {
      doc = await ResourceExtraction.findOneAndUpdate(
        updateFilter,
        updatePayload,
        { returnDocument: "after" }
      );
    } else {
      throw err;
    }
  }

  if (doc) {
    queue.enqueue(doc._id.toString());
  }
  return doc;
}

/**
 * Lazy-backfill accessor: creates or refreshes an extraction if missing, pending,
 * stale in 'processing', outdated extractorVersion, or changed fingerprint.
 */
async function getOrCreateExtraction({ owner, sourceType, sourceId }) {
  if (!owner || !sourceType || !sourceId) return null;

  const cleanSourceId = String(sourceId);
  let sourceDoc = null;

  if (sourceType === "resource") {
    sourceDoc = await Resource.findOne({ _id: cleanSourceId, owner }).lean();
  } else if (sourceType === "note") {
    sourceDoc = await Note.findOne({ _id: cleanSourceId, owner })
      .select("content title folder owner")
      .lean();
  }
  if (!sourceDoc) return null;

  const existing = await ResourceExtraction.findOne({
    owner,
    sourceType,
    sourceId: cleanSourceId
  });

  if (!existing) {
    return enqueueExtraction({ owner, sourceType, sourceId: cleanSourceId });
  }

  if (existing.status === "pending") {
    queue.enqueue(existing._id.toString());
    return existing;
  }

  if (existing.status === "processing") {
    const startedMs = existing.processingStartedAt ? new Date(existing.processingStartedAt).getTime() : 0;
    if (!startedMs || Date.now() - startedMs > STALE_PROCESSING_MS) {
      return enqueueExtraction({ owner, sourceType, sourceId: cleanSourceId, force: true });
    }
    return existing;
  }

  const currentFingerprint = await computeSourceFingerprint(sourceType, sourceDoc);
  const isStaleVersion = existing.extractorVersion !== EXTRACTOR_VERSION;
  const isStaleFingerprint = existing.sourceFingerprint !== currentFingerprint;

  if (isStaleVersion || isStaleFingerprint) {
    return enqueueExtraction({ owner, sourceType, sourceId: cleanSourceId, force: true });
  }

  return existing;
}

/**
 * Recovers extractions stuck in 'processing' (all on startup, or older than 90s during runtime)
 * and re-enqueues pending leftovers.
 */
async function recoverStaleExtractions({ recoverAllProcessingOnBoot = false } = {}) {
  try {
    const staleFilter = recoverAllProcessingOnBoot
      ? { status: "processing" }
      : {
          status: "processing",
          $or: [
            { processingStartedAt: null },
            { processingStartedAt: { $lt: new Date(Date.now() - STALE_PROCESSING_MS) } }
          ]
        };

    const staleDocs = await ResourceExtraction.find(staleFilter)
      .select("_id")
      .lean();

    if (staleDocs.length > 0) {
      const staleIds = staleDocs.map((d) => d._id);
      await ResourceExtraction.updateMany(
        { _id: { $in: staleIds }, status: "processing" },
        { $set: { status: "pending", processingStartedAt: null } }
      );
      staleIds.forEach((id) => queue.enqueue(id.toString()));
    }

    const pendingDocs = await ResourceExtraction.find({ status: "pending" })
      .select("_id")
      .limit(500)
      .lean();

    pendingDocs.forEach((doc) => queue.enqueue(doc._id.toString()));

    return staleDocs.length + pendingDocs.length;
  } catch (err) {
    console.error("StudyOS Extraction: Startup recovery error:", err && err.message ? err.message : err);
    return 0;
  }
}

/**
 * Recovers any folder-scoped extractions stuck in 'processing' beyond STALE_PROCESSING_MS
 * or sitting in 'pending' without an active worker.
 */
async function recoverStaleExtractionsForFolder(owner, folderId) {
  try {
    const staleCutoff = new Date(Date.now() - STALE_PROCESSING_MS);
    const staleDocs = await ResourceExtraction.find({
      owner,
      folder: folderId,
      status: "processing",
      $or: [
        { processingStartedAt: null },
        { processingStartedAt: { $lt: staleCutoff } }
      ]
    })
      .select("_id")
      .lean();

    if (staleDocs.length > 0) {
      const staleIds = staleDocs.map((d) => d._id);
      await ResourceExtraction.updateMany(
        { _id: { $in: staleIds }, status: "processing" },
        { $set: { status: "pending", processingStartedAt: null } }
      );
      staleIds.forEach((id) => queue.enqueue(id.toString()));
    }
    return staleDocs.length;
  } catch (err) {
    console.error("StudyOS Extraction: Folder stale recovery error:", err && err.message ? err.message : err);
    return 0;
  }
}

/**
 * Deletes extraction chunks and metadata for a deleted resource (owner-scoped).
 */
async function deleteExtractionsForResource(owner, resourceId) {
  const cleanId = String(resourceId);
  await ExtractionChunk.deleteMany({ owner, sourceType: "resource", sourceId: cleanId });
  await ResourceExtraction.deleteMany({ owner, sourceType: "resource", sourceId: cleanId });
}

/**
 * Deletes extraction chunks and metadata for a deleted note (owner-scoped).
 */
async function deleteExtractionsForNote(owner, noteId) {
  const cleanId = String(noteId);
  await ExtractionChunk.deleteMany({ owner, sourceType: "note", sourceId: cleanId });
  await ResourceExtraction.deleteMany({ owner, sourceType: "note", sourceId: cleanId });
}

/**
 * Deletes all extraction chunks and metadata scoped to a deleted folder (owner-scoped).
 */
async function deleteExtractionsForFolder(owner, folderId) {
  await ExtractionChunk.deleteMany({ owner, folder: folderId });
  await ResourceExtraction.deleteMany({ owner, folder: folderId });
}

/**
 * Keeps folder references in sync on ResourceExtraction and ExtractionChunk when a note moves.
 */
async function updateExtractionFolder({ owner, sourceType, sourceId, folderId }) {
  const cleanId = String(sourceId);
  const nextFolder = folderId || null;
  await ResourceExtraction.updateMany(
    { owner, sourceType, sourceId: cleanId },
    { $set: { folder: nextFolder } }
  );
  await ExtractionChunk.updateMany(
    { owner, sourceType, sourceId: cleanId },
    { $set: { folder: nextFolder } }
  );
}

module.exports = {
  enqueueExtraction,
  getOrCreateExtraction,
  recoverStaleExtractions,
  recoverStaleExtractionsForFolder,
  deleteExtractionsForResource,
  deleteExtractionsForNote,
  deleteExtractionsForFolder,
  updateExtractionFolder,
  processExtractionJob,
  resolveSafeResourcePath,
  EXTRACTOR_VERSION,
  MAX_EXTRACT_CHARS,
  EXTRACTION_TIMEOUT_MS,
  STALE_PROCESSING_MS,
  UPLOAD_DIR
};
