const express = require("express");
const mongoose = require("mongoose");
const Note = require("../models/Note");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const { requireApiAuth } = require("../middleware/auth");
const { deleteExtractionsForNote, updateExtractionFolder } = require("../services/extraction");

const router = express.Router();

// Enforce session authentication across all note routes
router.use(requireApiAuth);

/**
 * Validate MongoDB ObjectId format (24-hex string)
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

/**
 * Validate note string ID format (alphanumeric, hyphens, underscores, dots; 1-100 chars)
 */
function isValidNoteId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_\-.]{1,100}$/.test(id.trim());
}

/**
 * Validate note title input
 */
function validateNoteTitle(title) {
  if (title === undefined || title === null) {
    return { valid: true, title: "Untitled Note" };
  }
  if (typeof title !== "string") {
    return { valid: false, error: "Note title must be a string." };
  }
  const trimmed = title.trim();
  if (trimmed.length > 200) {
    return { valid: false, error: "Note title cannot exceed 200 characters." };
  }
  return { valid: true, title: trimmed || "Untitled Note" };
}

/**
 * Validate note content input
 */
function validateNoteContent(content) {
  if (content === undefined || content === null) {
    return { valid: true, content: "<p></p>" };
  }
  if (typeof content !== "string") {
    return { valid: false, error: "Note content must be a string." };
  }
  // Enforce 15 MB limit to stay safely within MongoDB 16MB document boundary
  if (Buffer.byteLength(content, "utf8") > 15 * 1024 * 1024) {
    return { valid: false, error: "Note content exceeds the 15 MB storage limit. Please reduce image sizes." };
  }
  return { valid: true, content };
}

/**
 * GET /api/notes
 * List authenticated user's notes, optionally filtered by folderId.
 * Supports:
 *   ?folderId=<objectId>  -> notes in that folder
 *   ?folderId=unfiled     -> notes with folder: null
 *   ?folderId=null        -> notes with folder: null
 *   no query param        -> all notes for user
 */
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { folderId, summary, preview } = req.query;
    const isSummaryMode =
      summary === "1" || summary === "true" || preview === "1" || preview === "true";

    const query = { owner: userId };

    if (folderId !== undefined && folderId !== "") {
      if (folderId === "unfiled" || folderId === "null") {
        query.folder = null;
      } else {
        if (!isValidObjectId(folderId)) {
          return res.status(400).json({ message: "Invalid folder ID format." });
        }

        // Verify folder exists and belongs to the user
        const folder = await Folder.findOne({ _id: folderId, owner: userId });
        if (!folder) {
          return res.status(404).json({ message: "Folder not found." });
        }

        query.folder = folderId;
      }
    }

    if (isSummaryMode) {
      const notes = await Note.find(query)
        .select("_id title folder preview wordCount createdAt updatedAt")
        .sort({ updatedAt: -1 });

      // Lazily backfill preview & wordCount for legacy notes saved before summary fields existed
      const missingSummaryIds = notes
        .filter((n) => n.wordCount === undefined || n.preview === undefined)
        .map((n) => n._id);

      const summaryMap = new Map();
      if (missingSummaryIds.length > 0) {
        const legacyDocs = await Note.find({
          _id: { $in: missingSummaryIds },
          owner: userId
        })
          .select("_id content")
          .lean();

        const bulkOps = [];
        for (const doc of legacyDocs) {
          const computed = Note.extractNoteSummary(doc.content);
          summaryMap.set(doc._id.toString(), computed);
          bulkOps.push({
            updateOne: {
              filter: { _id: doc._id, owner: userId },
              update: { $set: { preview: computed.preview, wordCount: computed.wordCount } }
            }
          });
        }
        if (bulkOps.length > 0) {
          Note.bulkWrite(bulkOps).catch((err) => {
            console.warn("StudyOS Notes: Failed background summary backfill:", err.message);
          });
        }
      }

      return res.status(200).json({
        notes: notes.map((n) => {
          const json = n.toJSON();
          const computed = summaryMap.get(json.id);
          if (computed) {
            json.preview = computed.preview;
            json.wordCount = computed.wordCount;
          } else {
            json.preview = typeof json.preview === "string" ? json.preview : "";
            json.wordCount = typeof json.wordCount === "number" ? json.wordCount : 0;
          }
          delete json.content;
          return json;
        })
      });
    }

    const notes = await Note.find(query).sort({ updatedAt: -1 });

    return res.status(200).json({
      notes: notes.map((n) => n.toJSON())
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/notes/migrate
 * Idempotently migrate an array of notes from browser localStorage into MongoDB.
 * Defined BEFORE /:id to prevent route clash.
 */
router.post("/migrate", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { notes } = req.body || {};

    if (!Array.isArray(notes)) {
      return res.status(400).json({ message: "Notes payload must be an array." });
    }

    if (notes.length > 500) {
      return res.status(400).json({ message: "Migration batch exceeds maximum limit of 500 notes." });
    }

    // Preload user's existing folders for validation
    const userFolders = await Folder.find({ owner: userId }).select("_id");
    const validFolderIdSet = new Set(userFolders.map((f) => f._id.toString()));

    let imported = 0;
    let skipped = 0;
    const errors = [];

    for (let i = 0; i < notes.length; i++) {
      const raw = notes[i];
      if (!raw || typeof raw !== "object") {
        skipped++;
        continue;
      }

      // Check note ID
      let noteId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : null;
      if (noteId && !isValidNoteId(noteId)) {
        noteId = null; // Fall back to generated ID if invalid format
      }

      // If note with this ID already exists for this user, skip to preserve idempotency
      if (noteId) {
        const existing = await Note.findOne({ _id: noteId, owner: userId });
        if (existing) {
          skipped++;
          continue;
        }
      }

      const titleVal = validateNoteTitle(raw.title);
      const contentVal = validateNoteContent(raw.content);

      if (!contentVal.valid) {
        errors.push({ index: i, id: noteId, error: contentVal.error });
        skipped++;
        continue;
      }

      // Resolve folder: if valid and owned by user, link it; otherwise safe unfiled fallback
      let resolvedFolder = null;
      if (raw.folderId && typeof raw.folderId === "string") {
        const trimmedFolderId = raw.folderId.trim();
        if (validFolderIdSet.has(trimmedFolderId)) {
          resolvedFolder = trimmedFolderId;
        } else {
          // Folder deleted or invalid; safely fall back to unfiled as instructed
          resolvedFolder = null;
        }
      }

      // Construct note with preserved timestamps if valid
      const noteDoc = new Note({
        _id: noteId || undefined,
        title: titleVal.title,
        content: contentVal.content,
        folder: resolvedFolder,
        owner: userId
      });

      if (raw.createdAt && !isNaN(new Date(raw.createdAt).getTime())) {
        noteDoc.createdAt = new Date(raw.createdAt);
      }
      if (raw.updatedAt && !isNaN(new Date(raw.updatedAt).getTime())) {
        noteDoc.updatedAt = new Date(raw.updatedAt);
      }

      await noteDoc.save();
      imported++;
    }

    return res.status(200).json({
      success: true,
      imported,
      skipped,
      total: notes.length,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/notes/:id
 * Retrieve a single note owned by the authenticated user.
 */
router.get("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidNoteId(id)) {
      return res.status(400).json({ message: "Invalid note ID format." });
    }

    const note = await Note.findOne({ _id: id, owner: userId });
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    const noteJson = note.toJSON();
    return res.status(200).json({
      ...noteJson,
      note: noteJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/notes
 * Create a new note owned by the authenticated user.
 */
router.post("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id, title, content, folderId } = req.body || {};

    // Validate ID if provided
    let customId = undefined;
    if (id !== undefined && id !== null) {
      if (!isValidNoteId(id)) {
        return res.status(400).json({ message: "Invalid note ID format." });
      }
      const existing = await Note.findOne({ _id: id.trim(), owner: userId });
      if (existing) {
        return res.status(409).json({ message: "A note with this ID already exists." });
      }
      customId = id.trim();
    }

    // Validate title
    const titleVal = validateNoteTitle(title);
    if (!titleVal.valid) {
      return res.status(400).json({ message: titleVal.error });
    }

    // Validate content
    const contentVal = validateNoteContent(content);
    if (!contentVal.valid) {
      return res.status(400).json({ message: contentVal.error });
    }

    // Validate folder
    let resolvedFolder = null;
    if (folderId !== undefined && folderId !== null && folderId !== "" && folderId !== "unfiled") {
      if (!isValidObjectId(folderId)) {
        return res.status(400).json({ message: "Invalid folder ID format." });
      }
      const folder = await Folder.findOne({ _id: folderId, owner: userId });
      if (!folder) {
        return res.status(404).json({ message: "Folder not found." });
      }
      resolvedFolder = folderId;
    }

    const note = new Note({
      _id: customId,
      title: titleVal.title,
      content: contentVal.content,
      folder: resolvedFolder,
      owner: userId
    });

    await note.save();

    if (folderId !== undefined) {
      try {
        await updateExtractionFolder({
          owner: userId,
          sourceType: "note",
          sourceId: id,
          folderId: note.folder
        });
      } catch (syncErr) {
        console.error("StudyOS Extraction: Failed to update note extraction folder:", syncErr);
      }
    }

    const noteJson = note.toJSON();
    return res.status(201).json({
      ...noteJson,
      note: noteJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/notes/:id
 * Update title, content, or folder association of a note owned by the user.
 */
router.patch("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidNoteId(id)) {
      return res.status(400).json({ message: "Invalid note ID format." });
    }

    const note = await Note.findOne({ _id: id, owner: userId });
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    const { title, content, folderId } = req.body || {};

    if (title !== undefined) {
      const titleVal = validateNoteTitle(title);
      if (!titleVal.valid) {
        return res.status(400).json({ message: titleVal.error });
      }
      note.title = titleVal.title;
    }

    if (content !== undefined) {
      const contentVal = validateNoteContent(content);
      if (!contentVal.valid) {
        return res.status(400).json({ message: contentVal.error });
      }
      note.content = contentVal.content;
    }

    if (folderId !== undefined) {
      if (folderId === null || folderId === "" || folderId === "unfiled") {
        note.folder = null;
      } else {
        if (!isValidObjectId(folderId)) {
          return res.status(400).json({ message: "Invalid folder ID format." });
        }
        const folder = await Folder.findOne({ _id: folderId, owner: userId });
        if (!folder) {
          return res.status(404).json({ message: "Folder not found." });
        }
        note.folder = folderId;
      }
    }

    await note.save();

    if (folderId !== undefined) {
      try {
        await updateExtractionFolder({
          owner: userId,
          sourceType: "note",
          sourceId: id,
          folderId: note.folder
        });
      } catch (syncErr) {
        console.error("StudyOS Extraction: Failed to update note extraction folder:", syncErr);
      }
    }

    const noteJson = note.toJSON();
    return res.status(200).json({
      ...noteJson,
      note: noteJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/notes/:id
 * Delete a note owned by the authenticated user.
 */
router.delete("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidNoteId(id)) {
      return res.status(400).json({ message: "Invalid note ID format." });
    }

    const deleted = await Note.findOneAndDelete({ _id: id, owner: userId });
    if (!deleted) {
      return res.status(404).json({ message: "Note not found." });
    }

    // Prune references to this deleted note from user conversations
    await Conversation.updateMany(
      { owner: userId },
      { $pull: { attachments: { itemId: id, type: "note" } } }
    );

    // Non-blocking cleanup of extracted text and chunks
    try {
      await deleteExtractionsForNote(userId, id);
    } catch (cleanupErr) {
      console.error("StudyOS Extraction: Failed to clean up note extraction:", cleanupErr);
    }

    return res.status(200).json({
      success: true,
      message: "Note deleted successfully."
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

