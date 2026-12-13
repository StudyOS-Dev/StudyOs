const mongoose = require("mongoose");

const resourceExtractionSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    // Nullable so unfiled notes (Note.folder === null) can also be extracted
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      default: null
    },
    sourceType: {
      type: String,
      enum: ["resource", "note"],
      required: true
    },
    // Stored as String for both types (Note._id is a UUID string; Resource._id is stringified ObjectId)
    sourceId: {
      type: String,
      required: true
    },
    sourceName: {
      type: String,
      default: ""
    },
    mimeType: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: ["pending", "processing", "ready", "low_text", "vision_only", "unsupported", "failed"],
      default: "pending"
    },
    statusReason: {
      type: String,
      default: ""
    },
    errorMessage: {
      type: String,
      default: ""
    },
    extractorVersion: {
      type: Number,
      default: 1
    },
    // Resource: `${size}:${storageFilename}`; Note: sha256 of stripped text
    sourceFingerprint: {
      type: String,
      default: ""
    },
    pageCount: {
      type: Number,
      default: 0
    },
    slideCount: {
      type: Number,
      default: 0
    },
    charCount: {
      type: Number,
      default: 0
    },
    chunkCount: {
      type: Number,
      default: 0
    },
    tokenEstimate: {
      type: Number,
      default: 0
    },
    warnings: {
      type: [String],
      default: []
    },
    attempts: {
      type: Number,
      default: 0
    },
    processingStartedAt: {
      type: Date,
      default: null
    },
    extractedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

resourceExtractionSchema.index({ owner: 1, sourceType: 1, sourceId: 1 }, { unique: true });
resourceExtractionSchema.index({ owner: 1, folder: 1, status: 1 });

module.exports = mongoose.model("ResourceExtraction", resourceExtractionSchema);
