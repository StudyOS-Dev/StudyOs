const mongoose = require("mongoose");
const crypto = require("crypto");
const { convert } = require("html-to-text");

const NOTE_PREVIEW_MAX_CHARS = 260;

/**
 * Extracts a safe plain-text preview and word count from note HTML server-side
 * without transferring full 15 MB rich-HTML/base64 payloads in list endpoints.
 */
function extractNoteSummary(htmlContent) {
  if (!htmlContent || typeof htmlContent !== "string") {
    return { preview: "", wordCount: 0 };
  }

  // Strip embedded base64/img/style/script blocks before converting to text
  const strippedMedia = htmlContent
    .replace(/<img\b[^>]*>/gi, " ")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");

  const rawText = convert(strippedMedia, {
    wordwrap: false,
    selectors: [
      { selector: "img", format: "skip" },
      { selector: "a", options: { ignoreHref: true } }
    ]
  });

  const normalized = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!normalized) {
    return { preview: "", wordCount: 0 };
  }

  const wordCount = normalized.split(" ").filter(Boolean).length;
  const preview =
    normalized.length > NOTE_PREVIEW_MAX_CHARS
      ? `${normalized.slice(0, NOTE_PREVIEW_MAX_CHARS).trimEnd()}…`
      : normalized;

  return { preview, wordCount };
}

const noteSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => "note_" + crypto.randomUUID()
    },
    title: {
      type: String,
      required: [true, "Note title is required."],
      trim: true,
      maxlength: [200, "Note title cannot exceed 200 characters."],
      default: "Untitled Note"
    },
    content: {
      type: String,
      default: "<p></p>"
    },
    preview: {
      type: String,
      default: ""
    },
    wordCount: {
      type: Number,
      default: 0
    },
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Owner reference is required."],
      index: true
    }
  },
  {
    timestamps: true
  }
);

noteSchema.pre("save", function () {
  if (this.isNew || this.isModified("content") || typeof this.preview !== "string") {
    const { preview, wordCount } = extractNoteSummary(this.content);
    this.preview = preview;
    this.wordCount = wordCount;
  }
});

// Compound index for fast queries of a user's notes filtered by folder, ordered by most recently updated
noteSchema.index({ owner: 1, folder: 1, updatedAt: -1 });

// Compound index for fast queries of all notes owned by a user, ordered by most recently updated
noteSchema.index({ owner: 1, updatedAt: -1 });

// Clean serialization: format _id as id string, folder as folderId, omit __v, owner, and internal folder
noteSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    if (ret.folder) {
      ret.folderId = ret.folder._id ? ret.folder._id.toString() : ret.folder.toString();
    } else {
      ret.folderId = null;
    }
    delete ret._id;
    delete ret.__v;
    delete ret.owner;
    delete ret.folder;
    return ret;
  }
});

const Note = mongoose.model("Note", noteSchema);
Note.extractNoteSummary = extractNoteSummary;

module.exports = Note;
