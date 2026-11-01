const express = require("express");
const mongoose = require("mongoose");
const Folder = require("../models/Folder");
const { requireApiAuth } = require("../middleware/auth");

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
 * Retrieve all folders owned by the authenticated user, sorted newest first
 */
router.get("/", async (req, res, next) => {
  try {
    const folders = await Folder.find({ owner: req.session.user.id })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      folders: folders.map((f) => f.toJSON())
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

/**
 * DELETE /api/folders/:id
 * Delete a folder owned by the authenticated user.
 *
 * Deletion policy note:
 * Currently, StudyOS Resources, Notes, and Chat history reside purely client-side
 * (in browser IndexedDB and localStorage). There are no backend database records
 * referencing this folder yet. When future backend sprints introduce Resources and
 * Chat database collections, a safe deletion policy (such as rejecting deletion of
 * non-empty folders or cascading file cleanup) must be enforced.
 */
router.delete("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    // Scoped strictly to the authenticated owner
    const folder = await Folder.findOneAndDelete({
      _id: id,
      owner: req.session.user.id
    });

    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    return res.status(200).json({ message: "Folder deleted successfully." });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

