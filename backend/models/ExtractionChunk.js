const mongoose = require("mongoose");

const extractionChunkSchema = new mongoose.Schema(
  {
    extraction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResourceExtraction",
      required: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    // Nullable so unfiled notes (Note.folder === null) can store chunks cleanly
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
    sourceId: {
      type: String,
      required: true
    },
    chunkIndex: {
      type: Number,
      required: true
    },
    text: {
      type: String,
      required: true
    },
    charCount: {
      type: Number,
      required: true
    },
    tokenEstimate: {
      type: Number,
      required: true
    },
    // Citation metadata consumed by Phase 2 AI chat
    locator: {
      kind: {
        type: String,
        enum: ["page", "slide", "section", "file"],
        default: "file"
      },
      start: {
        type: Number,
        default: null
      },
      end: {
        type: Number,
        default: null
      },
      label: {
        type: String,
        default: ""
      }
    }
  },
  {
    timestamps: true
  }
);

extractionChunkSchema.index({ extraction: 1, chunkIndex: 1 }, { unique: true });
extractionChunkSchema.index({ owner: 1, sourceType: 1, sourceId: 1 });
extractionChunkSchema.index({ owner: 1, folder: 1 });

module.exports = mongoose.model("ExtractionChunk", extractionChunkSchema);
