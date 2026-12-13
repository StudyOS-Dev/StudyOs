const express = require("express");
const mongoose = require("mongoose");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const ResourceExtraction = require("../models/ResourceExtraction");
const ExtractionChunk = require("../models/ExtractionChunk");
const { requireApiAuth } = require("../middleware/auth");
const {
  enqueueExtraction,
  getOrCreateExtraction,
  recoverStaleExtractionsForFolder
} = require("../services/extraction");

const router = express.Router();

const NOTE_ID_REGEX = /^note_[0-9a-f-]{36}$/;
const BACKFILL_MAX_ITEMS = 200;
const CHUNK_PREVIEW_MAX_LEN = 300;
const TERMINAL_OR_ACTIVE_STATUSES = new Set([
  "ready",
  "low_text",
  "vision_only",
  "unsupported",
  "pending",
  "processing"
]);

// Enforce authentication on all extraction routes
router.use(requireApiAuth);

// Rate limiter for POST extraction triggers: 30 requests per 10 minutes per user (with IPv6-safe IP fallback)
const extractPostLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.session && req.session.user && req.session.user.id) || ipKeyGenerator(req.ip),
  message: { message: "Too many extraction requests. Please try again later." }
});

/**
 * Validates MongoDB ObjectId format (24-hex string).
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

/**
 * Validates StudyOS note string IDs (`note_<uuid>`).
 */
function isValidNoteId(id) {
  return typeof id === "string" && NOTE_ID_REGEX.test(id);
}

/**
 * Formats a ResourceExtraction document into a clean API summary without chunk text.
 */
function formatExtractionSummary(doc) {
  return {
    id: doc._id ? doc._id.toString() : undefined,
    sourceType: doc.sourceType,
    sourceId: doc.sourceId,
    sourceName: doc.sourceName || "",
    mimeType: doc.mimeType || "",
    folderId: doc.folder ? doc.folder.toString() : null,
    status: doc.status,
    statusReason: doc.statusReason || "",
    errorMessage: doc.errorMessage || doc.statusReason || "",
    extractorVersion: doc.extractorVersion || 1,
    pageCount: doc.pageCount || 0,
    slideCount: doc.slideCount || 0,
    charCount: doc.charCount || 0,
    chunkCount: doc.chunkCount || 0,
    tokenEstimate: doc.tokenEstimate || 0,
    warnings: Array.isArray(doc.warnings) ? doc.warnings : [],
    attempts: doc.attempts || 0,
    extractedAt: doc.extractedAt || null,
    updatedAt: doc.updatedAt || null
  };
}

/**
 * GET /api/resources/:id/extraction
 * Returns extraction status summary for a resource, lazily enqueueing if missing or stale.
 */
router.get("/resources/:id/extraction", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const extraction = await getOrCreateExtraction({
      owner: req.session.user.id,
      sourceType: "resource",
      sourceId: id
    });

    if (!extraction) {
      return res.status(404).json({ message: "Resource not found." });
    }

    return res.status(200).json(formatExtractionSummary(extraction));
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/resources/:id/extract
 * Enqueues (or forces re-extraction of) a resource owned by the authenticated user.
 */
router.post("/resources/:id/extract", extractPostLimiter, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const force = Boolean(req.body && req.body.force);
    const extraction = await enqueueExtraction({
      owner: req.session.user.id,
      sourceType: "resource",
      sourceId: id,
      force
    });

    if (!extraction) {
      return res.status(404).json({ message: "Resource not found." });
    }

    return res.status(202).json(formatExtractionSummary(extraction));
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/resources/:id/extraction/chunks?limit=5&offset=0
 * Returns truncated chunk previews (first 300 chars) for debugging extraction output.
 */
router.get("/resources/:id/extraction/chunks", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const userId = req.session.user.id;
    const resource = await Resource.findOne({ _id: id, owner: userId }).select("_id").lean();
    if (!resource) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const rawLimit = Number.parseInt(req.query.limit, 10);
    const rawOffset = Number.parseInt(req.query.offset, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, rawLimit)) : 5;
    const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

    const extraction = await ResourceExtraction.findOne({
      owner: userId,
      sourceType: "resource",
      sourceId: id
    }).lean();

    if (!extraction) {
      return res.status(200).json({
        status: "none",
        total: 0,
        limit,
        offset,
        chunks: []
      });
    }

    const chunks = await ExtractionChunk.find({
      extraction: extraction._id,
      owner: userId
    })
      .sort({ chunkIndex: 1 })
      .skip(offset)
      .limit(limit)
      .select("chunkIndex locator charCount tokenEstimate text")
      .lean();

    return res.status(200).json({
      status: extraction.status,
      total: extraction.chunkCount || 0,
      limit,
      offset,
      chunks: chunks.map((c) => ({
        chunkIndex: c.chunkIndex,
        locator: c.locator || { kind: "file", start: null, end: null, label: "" },
        charCount: c.charCount,
        tokenEstimate: c.tokenEstimate,
        preview: typeof c.text === "string" ? c.text.slice(0, CHUNK_PREVIEW_MAX_LEN) : ""
      }))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/notes/:id/extraction
 * Returns extraction status summary for a note, lazily enqueueing if missing or fingerprint-stale.
 */
router.get("/notes/:id/extraction", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidNoteId(id)) {
      return res.status(400).json({ message: "Invalid note ID format." });
    }

    const extraction = await getOrCreateExtraction({
      owner: req.session.user.id,
      sourceType: "note",
      sourceId: id
    });

    if (!extraction) {
      return res.status(404).json({ message: "Note not found." });
    }

    return res.status(200).json(formatExtractionSummary(extraction));
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/notes/:id/extract
 * Enqueues (or forces re-extraction of) a note owned by the authenticated user.
 */
router.post("/notes/:id/extract", extractPostLimiter, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidNoteId(id)) {
      return res.status(400).json({ message: "Invalid note ID format." });
    }

    const force = Boolean(req.body && req.body.force);
    const extraction = await enqueueExtraction({
      owner: req.session.user.id,
      sourceType: "note",
      sourceId: id,
      force
    });

    if (!extraction) {
      return res.status(404).json({ message: "Note not found." });
    }

    return res.status(202).json(formatExtractionSummary(extraction));
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/folders/:id/extractions
 * Lists compact extraction status summaries for all extracted sources in a folder.
 */
router.get("/folders/:id/extractions", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const userId = req.session.user.id;
    const folder = await Folder.findOne({ _id: id, owner: userId }).select("_id").lean();
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    await recoverStaleExtractionsForFolder(userId, id);

    const docs = await ResourceExtraction.find({ owner: userId, folder: id })
      .select("sourceType sourceId status statusReason errorMessage chunkCount charCount")
      .lean();

    return res.status(200).json({
      extractions: docs.map((d) => ({
        sourceType: d.sourceType,
        sourceId: d.sourceId,
        status: d.status,
        statusReason: d.statusReason || "",
        errorMessage: d.errorMessage || d.statusReason || "",
        chunkCount: d.chunkCount || 0,
        charCount: d.charCount || 0
      }))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/folders/:id/extractions/backfill
 * Lazily enqueues up to 200 resources and notes in a folder that lack a ready/terminal extraction.
 */
router.post("/folders/:id/extractions/backfill", extractPostLimiter, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const userId = req.session.user.id;
    const folder = await Folder.findOne({ _id: id, owner: userId }).select("_id").lean();
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    const [resources, notes, existingDocs] = await Promise.all([
      Resource.find({ folder: id, owner: userId }).select("_id").lean(),
      Note.find({ folder: id, owner: userId }).select("_id").lean(),
      ResourceExtraction.find({ owner: userId, folder: id })
        .select("sourceType sourceId status")
        .lean()
    ]);

    const statusByKey = new Map();
    existingDocs.forEach((doc) => {
      statusByKey.set(`${doc.sourceType}:${doc.sourceId}`, doc.status);
    });

    const candidates = [];
    for (const r of resources) {
      const sourceId = r._id.toString();
      const status = statusByKey.get(`resource:${sourceId}`);
      if (!status || !TERMINAL_OR_ACTIVE_STATUSES.has(status)) {
        candidates.push({ sourceType: "resource", sourceId });
      }
    }
    for (const n of notes) {
      const sourceId = n._id.toString();
      const status = statusByKey.get(`note:${sourceId}`);
      if (!status || !TERMINAL_OR_ACTIVE_STATUSES.has(status)) {
        candidates.push({ sourceType: "note", sourceId });
      }
    }

    const capped = candidates.slice(0, BACKFILL_MAX_ITEMS);
    let queued = 0;

    for (const item of capped) {
      const enqueued = await enqueueExtraction({
        owner: userId,
        sourceType: item.sourceType,
        sourceId: item.sourceId,
        force: true
      });
      if (enqueued) queued += 1;
    }

    return res.status(202).json({ queued });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
