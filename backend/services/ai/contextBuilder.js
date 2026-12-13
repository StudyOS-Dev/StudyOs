/**
 * Builds server-side <sources> context and inline binary parts from conversation attachments.
 * Recomputed per request and never persisted inside conversation history.
 */

const fs = require("fs/promises");
const path = require("path");
const mongoose = require("mongoose");

const Note = require("../../models/Note");
const Resource = require("../../models/Resource");
const ResourceExtraction = require("../../models/ResourceExtraction");
const ExtractionChunk = require("../../models/ExtractionChunk");
const {
  getOrCreateExtraction,
  resolveSafeResourcePath
} = require("../extraction");
const { aiConfig } = require("../../config/ai");
const { selectChunksWithinBudget } = require("./chunkScorer");

const MAX_ATTACHMENTS = 15;
const EXTRACTION_WAIT_TIMEOUT_MS = 10000;
const EXTRACTION_POLL_INTERVAL_MS = 500;
const MAX_INLINE_IMAGES = 3;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_INLINE_PDFS = 2;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_INLINE_BYTES = 12 * 1024 * 1024;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeXmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Prevents untrusted document text from breaking out of <chunk>/<source>/<sources> tags.
 */
function sanitizeChunkText(text) {
  return String(text ?? "").replace(/<\/(chunk|source|sources)\s*>/gi, "&lt;/$1>");
}

/**
 * Waits briefly when a newly uploaded attachment is still being extracted in the background.
 */
async function waitForExtraction(extraction, owner) {
  let current = extraction;
  const deadline = Date.now() + EXTRACTION_WAIT_TIMEOUT_MS;

  while (
    current &&
    (current.status === "pending" || current.status === "processing") &&
    Date.now() < deadline
  ) {
    await sleep(EXTRACTION_POLL_INTERVAL_MS);
    current = await ResourceExtraction.findOne({
      _id: current._id,
      owner
    }).lean();
  }

  return current;
}

/**
 * Reads an attached resource safely from UPLOAD_DIR without exposing path internals.
 */
async function readResourceBufferSafe(storageFilename) {
  if (!storageFilename) return null;
  const resolvedPath = resolveSafeResourcePath(storageFilename);
  return fs.readFile(resolvedPath);
}

/**
 * Pure formatting helper that converts budgeted text chunks and inline files into
 * XML-delimited <sources> text plus citationIndex metadata.
 */
function formatSourcesPayload(selectedTextSources, inlineEntries = []) {
  const citationIndex = new Map();
  let chunkCounter = 0;
  let fileCounter = 0;
  const parts = [];

  for (const source of selectedTextSources) {
    if (!source.chunks || source.chunks.length === 0) continue;
    const chunkLines = [];

    for (const chunk of source.chunks) {
      chunkCounter += 1;
      const cid = `C${chunkCounter}`;
      const label = chunk.locator?.label || "Document";

      citationIndex.set(cid, {
        id: cid,
        sourceType: source.sourceType,
        sourceId: source.sourceId,
        name: source.name,
        label,
        chunkIndex: chunk.chunkIndex
      });

      chunkLines.push(
        `<chunk id="${cid}" source="${escapeXmlAttr(source.name)}" location="${escapeXmlAttr(label)}">\n${sanitizeChunkText(chunk.text)}\n</chunk>`
      );
    }

    parts.push(
      `<source name="${escapeXmlAttr(source.name)}" type="${escapeXmlAttr(source.sourceType)}">\n${chunkLines.join("\n")}\n</source>`
    );
  }

  const inlineParts = [];
  for (const item of inlineEntries) {
    fileCounter += 1;
    const fid = `F${fileCounter}`;

    citationIndex.set(fid, {
      id: fid,
      sourceType: item.sourceType,
      sourceId: item.sourceId,
      name: item.name,
      label: "File"
    });

    parts.push(
      `<inline_file id="${fid}" name="${escapeXmlAttr(item.name)}"/>`
    );
    inlineParts.push({
      inlineData: {
        mimeType: item.mimeType,
        data: item.base64
      }
    });
  }

  const sourcesText = parts.length > 0 ? `<sources>\n${parts.join("\n")}\n</sources>` : "";
  return { sourcesText, inlineParts, citationIndex };
}

/**
 * Resolves attachments for a conversation, enforces ownership, respects token and byte budgets,
 * and builds the prompt context + notices.
 */
async function buildContext({ owner, conversation, question }) {
  const attachments = Array.isArray(conversation?.attachments)
    ? conversation.attachments.slice(0, MAX_ATTACHMENTS)
    : [];

  if (attachments.length === 0) {
    return {
      sourcesText: "",
      inlineParts: [],
      citationIndex: new Map(),
      notices: []
    };
  }

  const notices = [];
  const textSources = [];
  const inlineEntries = [];
  let inlineImagesCount = 0;
  let inlinePdfsCount = 0;
  let totalInlineBytes = 0;

  for (const att of attachments) {
    const sourceType = att?.type;
    const sourceId = att?.itemId ? String(att.itemId) : "";
    const fallbackName = att?.name || (sourceType === "note" ? "Untitled Note" : "Untitled File");

    if (!sourceId || (sourceType !== "note" && sourceType !== "resource")) {
      notices.push({
        code: "ATTACHMENT_MISSING",
        name: fallbackName,
        message: `${fallbackName} is unavailable.`
      });
      continue;
    }

    let sourceDoc = null;
    if (sourceType === "note") {
      sourceDoc = await Note.findOne({ _id: sourceId, owner })
        .select("title folder")
        .lean();
    } else if (mongoose.Types.ObjectId.isValid(sourceId)) {
      sourceDoc = await Resource.findOne({ _id: sourceId, owner })
        .select("name originalName mimeType storageFilename size folder")
        .lean();
    }

    if (!sourceDoc) {
      notices.push({
        code: "ATTACHMENT_MISSING",
        name: fallbackName,
        message: `${fallbackName} was deleted or is unavailable.`
      });
      continue;
    }

    const displayName =
      sourceDoc.title || sourceDoc.name || sourceDoc.originalName || fallbackName;

    let extraction = await getOrCreateExtraction({
      owner,
      sourceType,
      sourceId
    });

    if (
      extraction &&
      (extraction.status === "pending" || extraction.status === "processing")
    ) {
      extraction = await waitForExtraction(extraction, owner);
    }

    if (
      !extraction ||
      extraction.status === "pending" ||
      extraction.status === "processing"
    ) {
      notices.push({
        code: "NOT_READY",
        name: displayName,
        message: `${displayName} is still being processed, ask again in a moment`
      });
      continue;
    }

    if (extraction.status === "unsupported") {
      notices.push({
        code: "UNSUPPORTED",
        name: displayName,
        message: extraction.statusReason || `${displayName} is an unsupported format.`
      });
      continue;
    }

    if (extraction.status === "failed") {
      notices.push({
        code: "FAILED",
        name: displayName,
        message: extraction.statusReason || `${displayName} failed text extraction.`
      });
      continue;
    }

    if (extraction.status === "vision_only") {
      if (inlineImagesCount >= MAX_INLINE_IMAGES) {
        notices.push({
          code: "IMAGE_LIMIT",
          name: displayName,
          message: `${displayName} skipped (max ${MAX_INLINE_IMAGES} images per turn).`
        });
        continue;
      }

      try {
        const buffer = await readResourceBufferSafe(sourceDoc.storageFilename);
        if (
          !buffer ||
          buffer.length > MAX_IMAGE_BYTES ||
          totalInlineBytes + buffer.length > MAX_TOTAL_INLINE_BYTES
        ) {
          notices.push({
            code: "SKIPPED_TOO_LARGE",
            name: displayName,
            message: `${displayName} exceeds the inline image size limit.`
          });
          continue;
        }

        inlineImagesCount += 1;
        totalInlineBytes += buffer.length;
        inlineEntries.push({
          sourceType,
          sourceId,
          name: displayName,
          mimeType: sourceDoc.mimeType || extraction.mimeType || "image/png",
          base64: buffer.toString("base64")
        });
      } catch (_err) {
        notices.push({
          code: "FAILED",
          name: displayName,
          message: `${displayName} could not be read from storage.`
        });
      }
      continue;
    }

    // Load extracted chunks for 'ready' and 'low_text' sources
    const chunks = await ExtractionChunk.find({
      extraction: extraction._id,
      owner
    })
      .sort({ chunkIndex: 1 })
      .select("text locator chunkIndex tokenEstimate")
      .lean();

    if (chunks.length > 0) {
      textSources.push({
        sourceType,
        sourceId,
        name: displayName,
        chunks
      });
    }

    // For scanned/low_text PDFs, also attach the raw PDF inline when within size/count limits
    if (extraction.status === "low_text" && sourceType === "resource") {
      const ext = path.extname(sourceDoc.originalName || sourceDoc.name || "").toLowerCase();
      const isPdf = ext === ".pdf" || sourceDoc.mimeType === "application/pdf";

      if (isPdf) {
        if (inlinePdfsCount >= MAX_INLINE_PDFS) {
          notices.push({
            code: "SKIPPED_TOO_LARGE",
            name: displayName,
            message: `${displayName} skipped inline PDF attachment (limit ${MAX_INLINE_PDFS}).`
          });
          continue;
        }

        try {
          const buffer = await readResourceBufferSafe(sourceDoc.storageFilename);
          if (
            !buffer ||
            buffer.length > MAX_PDF_BYTES ||
            totalInlineBytes + buffer.length > MAX_TOTAL_INLINE_BYTES
          ) {
            notices.push({
              code: "SKIPPED_TOO_LARGE",
              name: displayName,
              message: `${displayName} is too large to send inline as a PDF.`
            });
            continue;
          }

          inlinePdfsCount += 1;
          totalInlineBytes += buffer.length;
          inlineEntries.push({
            sourceType,
            sourceId,
            name: displayName,
            mimeType: "application/pdf",
            base64: buffer.toString("base64")
          });
        } catch (_err) {
          notices.push({
            code: "FAILED",
            name: displayName,
            message: `${displayName} could not be read from storage.`
          });
        }
      }
    }
  }

  const { selectedBySource, trimmed } = selectChunksWithinBudget(
    textSources,
    question,
    aiConfig.maxContextTokens
  );

  if (trimmed) {
    notices.push({
      code: "TRIMMED",
      name: "Context trimmed",
      message: "Long attachments: used the most relevant parts"
    });
  }

  const { sourcesText, inlineParts, citationIndex } = formatSourcesPayload(
    selectedBySource,
    inlineEntries
  );

  return {
    sourcesText,
    inlineParts,
    citationIndex,
    notices
  };
}

module.exports = {
  buildContext,
  formatSourcesPayload,
  sanitizeChunkText
};
