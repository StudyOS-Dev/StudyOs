const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");

const Resource = require("../models/Resource");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const { requireApiAuth } = require("../middleware/auth");
const { enqueueExtraction, deleteExtractionsForResource } = require("../services/extraction");

const router = express.Router();

// Enforce session authentication across all resource routes
router.use(requireApiAuth);

// Base directory for physical file storage
const UPLOAD_DIR = path.resolve(__dirname, "../uploads/resources");

// Ensure upload directory exists synchronously on startup
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Supported file extensions mapped to their allowed MIME types
const ALLOWED_MIME_BY_EXT = {
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
  ".txt": ["text/plain"],
  ".md": ["text/markdown", "text/x-markdown", "text/plain"],
  ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ".ppt": ["application/vnd.ms-powerpoint"],
  ".ppsx": ["application/vnd.openxmlformats-officedocument.presentationml.slideshow"]
};

// Multer Disk Storage: safe random UUID filename prevents overwrite and path traversal
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeStorageName = `${crypto.randomUUID()}${ext}`;
    cb(null, safeStorageName);
  }
});

// Multer file validation filter
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = (file.mimetype || "").toLowerCase();

  if (!ALLOWED_MIME_BY_EXT[ext]) {
    const error = new Error("Unsupported file extension. Allowed formats: PDF, PNG, JPG, JPEG, WEBP, TXT, MD, PPT, PPTX, PPSX.");
    error.code = "INVALID_EXTENSION";
    return cb(error);
  }

  const validMimes = ALLOWED_MIME_BY_EXT[ext];
  if (!validMimes.includes(mime)) {
    const error = new Error(`Invalid MIME type "${mime}" for extension "${ext}".`);
    error.code = "INVALID_MIME";
    return cb(error);
  }

  cb(null, true);
};

// Multer upload middleware with 25 MB limit
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 25 * 1024 * 1024 // 25 MB in bytes
  }
});

/**
 * Validate MongoDB ObjectId format (24-hex string)
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

/**
 * Generate a unique display name if a resource with the same name already exists in the folder
 */
async function getUniqueResourceName(folderId, userId, originalName) {
  const existing = await Resource.find({ folder: folderId, owner: userId }, { name: 1 });
  const existingNames = new Set(existing.map((r) => r.name.toLowerCase()));

  if (!existingNames.has(originalName.toLowerCase())) {
    return originalName;
  }

  const lastDot = originalName.lastIndexOf(".");
  const baseName = lastDot !== -1 ? originalName.slice(0, lastDot) : originalName;
  const ext = lastDot !== -1 ? originalName.slice(lastDot) : "";

  let counter = 1;
  let candidate = `${baseName} (${counter})${ext}`;
  while (existingNames.has(candidate.toLowerCase())) {
    counter++;
    candidate = `${baseName} (${counter})${ext}`;
  }

  return candidate;
}

/**
 * Resolve disk path and enforce strict path-traversal prevention
 */
function getSafeFilePath(storageFilename) {
  if (!storageFilename || typeof storageFilename !== "string") {
    return null;
  }
  const sanitized = path.basename(storageFilename);
  if (sanitized !== storageFilename) {
    return null;
  }
  const resolvedPath = path.resolve(UPLOAD_DIR, sanitized);
  const normalizedUploadDir = path.resolve(UPLOAD_DIR);
  if (!resolvedPath.startsWith(normalizedUploadDir + path.sep)) {
    return null;
  }
  return resolvedPath;
}

/**
 * Format safe Content-Disposition header with RFC 5987 / RFC 6266 encoding
 */
function formatContentDisposition(type, filename) {
  const safeAscii = (filename || "resource").replace(/[^a-zA-Z0-9._-]/g, "_");
  const encoded = encodeURIComponent(filename || "resource");
  return `${type}; filename="${safeAscii}"; filename*=UTF-8''${encoded}`;
}

/**
 * POST /api/folders/:folderId/resources
 * Upload a resource to the specified folder
 */
router.post("/folders/:folderId/resources", async (req, res, next) => {
  const { folderId } = req.params;

  if (!isValidObjectId(folderId)) {
    return res.status(400).json({ message: "Invalid folder ID format." });
  }

  // Pre-validate folder existence and ownership before saving file to disk
  try {
    const folder = await Folder.findOne({ _id: folderId, owner: req.session.user.id });
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }
  } catch (err) {
    return next(err);
  }

  // Run Multer upload
  upload.single("file")(req, res, async (uploadErr) => {
    if (uploadErr) {
      if (uploadErr instanceof multer.MulterError && uploadErr.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "File size exceeds the 25 MB limit." });
      }
      return res.status(400).json({ message: uploadErr.message || "File upload failed." });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file provided for upload." });
    }

    const savedFilePath = req.file.path;

    try {
      const rawName = (req.body && req.body.name ? req.body.name.trim() : "") || req.file.originalname || "Untitled Resource";
      const uniqueName = await getUniqueResourceName(folderId, req.session.user.id, rawName);

      const resource = new Resource({
        name: uniqueName,
        originalName: req.file.originalname,
        storageFilename: path.basename(savedFilePath),
        mimeType: req.file.mimetype.toLowerCase(),
        size: req.file.size,
        folder: folderId,
        owner: req.session.user.id
      });

      await resource.save();

      const resourceJson = resource.toJSON();
      res.status(201).json({
        ...resourceJson,
        resource: resourceJson
      });

      // Fire-and-forget asynchronous extraction after upload response is sent
      enqueueExtraction({
        owner: req.session.user.id,
        sourceType: "resource",
        sourceId: resource._id.toString()
      }).catch((extractErr) => {
        console.error("StudyOS Extraction: Failed to enqueue after resource upload:", extractErr);
      });
      return;
    } catch (dbErr) {
      // Partial failure cleanup: remove newly written disk file if MongoDB save fails
      if (savedFilePath) {
        try {
          await fs.promises.unlink(savedFilePath);
        } catch (unlinkErr) {
          console.error("StudyOS: Failed to clean up file after database failure:", unlinkErr);
        }
      }
      next(dbErr);
    }
  });
});

/**
 * GET /api/folders/:folderId/resources
 * List all resources for a specific folder owned by the authenticated user
 */
router.get("/folders/:folderId/resources", async (req, res, next) => {
  try {
    const { folderId } = req.params;

    if (!isValidObjectId(folderId)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    // Verify folder ownership
    const folder = await Folder.findOne({ _id: folderId, owner: req.session.user.id });
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    const resources = await Resource.find({
      folder: folderId,
      owner: req.session.user.id
    }).sort({ createdAt: -1 });

    const serialized = resources.map((r) => r.toJSON());
    return res.status(200).json({
      resources: serialized
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/resources/:id
 * Retrieve metadata for a single resource owned by the authenticated user
 */
router.get("/resources/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const resource = await Resource.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!resource) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const resourceJson = resource.toJSON();
    return res.status(200).json({
      ...resourceJson,
      resource: resourceJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/resources/:id/preview
 * Stream resource binary inline for modal or embedded preview
 */
router.get("/resources/:id/preview", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const resource = await Resource.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!resource) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const filePath = getSafeFilePath(resource.storageFilename);
    if (!filePath) {
      return res.status(403).json({ message: "Access denied: Invalid file path." });
    }

    try {
      await fs.promises.access(filePath, fs.constants.R_OK);
    } catch {
      return res.status(404).json({ message: "Resource binary file not found on disk." });
    }

    res.setHeader("Content-Type", resource.mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", formatContentDisposition("inline", resource.name));

    return res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/resources/:id/download
 * Download resource binary as attachment
 */
router.get("/resources/:id/download", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const resource = await Resource.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!resource) {
      return res.status(404).json({ message: "Resource not found." });
    }

    const filePath = getSafeFilePath(resource.storageFilename);
    if (!filePath) {
      return res.status(403).json({ message: "Access denied: Invalid file path." });
    }

    try {
      await fs.promises.access(filePath, fs.constants.R_OK);
    } catch {
      return res.status(404).json({ message: "Resource binary file not found on disk." });
    }

    res.setHeader("Content-Type", resource.mimeType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", formatContentDisposition("attachment", resource.name));

    return res.download(filePath, resource.name);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/resources/:id
 * Delete a resource, remove its binary from disk, and prune conversation attachments
 */
router.delete("/resources/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid resource ID format." });
    }

    const resource = await Resource.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!resource) {
      return res.status(404).json({ message: "Resource not found." });
    }

    // Safely remove disk file BEFORE removing database metadata
    const filePath = getSafeFilePath(resource.storageFilename);
    if (filePath) {
      try {
        await fs.promises.unlink(filePath);
      } catch (unlinkErr) {
        // ENOENT is acceptable: file was already deleted or never created
        if (unlinkErr.code !== "ENOENT") {
          console.error(`StudyOS: Failed to unlink physical file (${filePath}):`, unlinkErr);
          return res.status(500).json({
            message: "Failed to delete physical resource file from disk. Metadata preserved for retry."
          });
        }
      }
    }

    // Delete resource metadata from MongoDB
    await Resource.deleteOne({
      _id: id,
      owner: req.session.user.id
    });

    // Prune references to this deleted resource from user conversations
    await Conversation.updateMany(
      { owner: req.session.user.id },
      { $pull: { attachments: { itemId: id, type: "resource" } } }
    );

    // Non-blocking cleanup of extracted text and chunks
    try {
      await deleteExtractionsForResource(req.session.user.id, id);
    } catch (cleanupErr) {
      console.error("StudyOS Extraction: Failed to clean up resource extraction:", cleanupErr);
    }

    return res.status(200).json({ message: "Resource deleted successfully." });
  } catch (error) {
    next(error);
  }
});

// Export internal helpers on router object for automated testing verification
router.fileFilter = fileFilter;
router.formatContentDisposition = formatContentDisposition;
router.getSafeFilePath = getSafeFilePath;
router.getUniqueResourceName = getUniqueResourceName;
router.ALLOWED_MIME_BY_EXT = ALLOWED_MIME_BY_EXT;
router.UPLOAD_DIR = UPLOAD_DIR;
router.upload = upload;

module.exports = router;
