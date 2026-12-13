const fs = require("fs");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const Conversation = require("../models/Conversation");
const FlashcardDeck = require("../models/FlashcardDeck");
const { requireApiAuth } = require("../middleware/auth");
const resourceRoutes = require("./resources");
const { deleteExtractionsForFolder } = require("../services/extraction");

const router = express.Router();

// Enforce authentication on all folder routes
router.use(requireApiAuth);

/**
 * Validate MongoDB ObjectId format (24-hex string)
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

/**
 * Validate folder name input
 * - Must be a string
 * - Must not be empty after trimming
 * - Must not exceed 100 characters
 */
function validateFolderName(name) {
  if (typeof name !== "string") {
    return { valid: false, error: "Folder name must be a string." };
  }
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: "Folder name cannot be empty or whitespace only." };
  }
  if (trimmed.length > 100) {
    return { valid: false, error: "Folder name cannot exceed 100 characters." };
  }
  return { valid: true, name: trimmed };
}

/**
 * POST /api/folders
 * Create a new folder owned by the authenticated user
 */
router.post("/", async (req, res, next) => {
  try {
    const { name } = req.body || {};
    const validation = validateFolderName(name);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.error });
    }

    const folder = new Folder({
      name: validation.name,
      owner: req.session.user.id,
      lastAccessedAt: new Date()
    });

    await folder.save();

    const folderJson = folder.toJSON();
    return res.status(201).json({
      ...folderJson,
      folder: folderJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/folders
 * Retrieve all folders owned by the authenticated user, sorted newest first,
 * enriched with real per-folder itemCount (notes + resources + conversations).
 */
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const ownerObjectId = new mongoose.Types.ObjectId(userId);

    const [folders, noteCounts, resourceCounts, chatCounts] = await Promise.all([
      Folder.find({ owner: userId }).sort({ createdAt: -1 }),
      Note.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ]),
      Resource.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ]),
      Conversation.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ])
    ]);

    const addCounts = (map, rows) => {
      for (const row of rows) {
        if (!row._id) continue;
        const key = row._id.toString();
        map.set(key, (map.get(key) || 0) + (row.count || 0));
      }
    };

    const countMap = new Map();
    addCounts(countMap, noteCounts);
    addCounts(countMap, resourceCounts);
    addCounts(countMap, chatCounts);

    return res.status(200).json({
      folders: folders.map((f) => {
        const json = f.toJSON();
        json.itemCount = countMap.get(json.id) || 0;
        return json;
      })
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/folders/:id
 * Retrieve a single folder owned by the authenticated user
 */
router.get("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const folder = await Folder.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    const folderJson = folder.toJSON();
    return res.status(200).json({
      ...folderJson,
      folder: folderJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/folders/:id/access
 * Record that the authenticated user accessed a folder and update lastAccessedAt
 */
router.post("/:id/access", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const folder = await Folder.findOneAndUpdate(
      { _id: id, owner: req.session.user.id },
      { lastAccessedAt: new Date() },
      { returnDocument: "after", runValidators: true }
    );

    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    const folderJson = folder.toJSON();
    return res.status(200).json({
      ...folderJson,
      folder: folderJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/folders/:id
 * Rename an existing folder owned by the authenticated user
 */
router.patch("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const { name } = req.body || {};
    const validation = validateFolderName(name);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.error });
    }

    // Scoped strictly to the authenticated owner
    const folder = await Folder.findOneAndUpdate(
      { _id: id, owner: req.session.user.id },
      { name: validation.name },
      { returnDocument: "after", runValidators: true }
    );

    if (!folder) {
      // 404 returned both for nonexistent folders and folders owned by other users
      return res.status(404).json({ message: "Folder not found." });
    }

    const folderJson = folder.toJSON();
    return res.status(200).json({
      ...folderJson,
      folder: folderJson
    });
  } catch (error) {
    next(error);
  }
});

// Base directory for physical file storage
const UPLOAD_DIR = path.resolve(__dirname, "../uploads/resources");

/**
 * Validate and resolve a safe file path within UPLOAD_DIR
 */
function getSafeFilePath(storageFilename) {
  if (typeof resourceRoutes.getSafeFilePath === "function") {
    return resourceRoutes.getSafeFilePath(storageFilename);
  }
  if (!storageFilename || typeof storageFilename !== "string") return null;
  const sanitized = path.basename(storageFilename);
  if (sanitized !== storageFilename) return null;
  const resolvedPath = path.resolve(UPLOAD_DIR, sanitized);
  if (!resolvedPath.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) return null;
  return resolvedPath;
}

/**
 * DELETE /api/folders/:id
 * Delete a folder owned by the authenticated user with full cascade policy:
 * 1. Check folder exists and belongs to user (return 404 if not found).
 * 2. Unlink all physical resource files from disk (ENOENT is safe; other unlink errors abort with 500).
 * 3. Delete all Resource documents in this folder from MongoDB.
 * 4. Clean up conversation attachments referencing deleted resources.
 * 5. Delete all Conversation documents in this folder (and their embedded messages).
 * 6. Unfile all Note documents in this folder (folder: null) to safely preserve user notes.
 * 7. Delete the Folder document.
 * 8. Return 200 with summary counts.
 */
router.delete("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    const userId = req.session.user.id;

    // 1. Verify folder exists and is owned by authenticated user
    const folder = await Folder.findOne({ _id: id, owner: userId });
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    // 2. Fetch all resources belonging to this folder and user
    const resources = await Resource.find({ folder: id, owner: userId });

    // Safely delete all physical files from disk BEFORE modifying database records
    for (const resource of resources) {
      const filePath = getSafeFilePath(resource.storageFilename);
      if (filePath) {
        try {
          await fs.promises.unlink(filePath);
        } catch (unlinkErr) {
          // ENOENT is acceptable: file was already deleted or never existed on disk
          if (unlinkErr.code !== "ENOENT") {
            console.error(`StudyOS: Failed to unlink physical file (${filePath}) during folder deletion:`, unlinkErr);
            return res.status(500).json({
              message: "Failed to delete physical resource file from disk. Folder deletion aborted to preserve data integrity."
            });
          }
        }
      }
    }

    // 3. Delete all resources in this folder from MongoDB
    const resourceDeleteResult = await Resource.deleteMany({ folder: id, owner: userId });

    // Clean up any remaining conversation attachments referencing these deleted resources
    const deletedResourceIds = resources.map((r) => r._id.toString());
    if (deletedResourceIds.length > 0) {
      await Conversation.updateMany(
        { owner: userId },
        { $pull: { attachments: { itemId: { $in: deletedResourceIds }, type: "resource" } } }
      );
    }

    // 4. Delete all conversations in this folder (including embedded messages)
    const convDeleteResult = await Conversation.deleteMany({ folder: id, owner: userId });

    // 5. Unfile all notes in this folder — PRESERVED with folder set to null
    const noteUpdateResult = await Note.updateMany(
      { folder: id, owner: userId },
      { $set: { folder: null } }
    );

    // 5b. Unlink folderId on flashcard decks in this folder — PRESERVED in central Flashcards Library
    await FlashcardDeck.updateMany(
      { folderId: id, userId },
      { $set: { folderId: null } }
    );

    // 6. Delete the Folder document itself
    await Folder.deleteOne({ _id: id, owner: userId });

    // 7. Non-blocking cleanup of folder-scoped extraction docs & chunks
    try {
      await deleteExtractionsForFolder(userId, id);
    } catch (cleanupErr) {
      console.error("StudyOS Extraction: Failed to clean up folder extractions:", cleanupErr);
    }

    return res.status(200).json({
      message: "Folder deleted successfully.",
      notesPreservedCount: noteUpdateResult.modifiedCount,
      resourcesDeletedCount: resourceDeleteResult.deletedCount,
      conversationsDeletedCount: convDeleteResult.deletedCount
    });
  } catch (error) {
    next(error);
  }
});

router.getSafeFilePath = getSafeFilePath;
router.UPLOAD_DIR = UPLOAD_DIR;

module.exports = router;

