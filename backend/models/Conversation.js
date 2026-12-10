const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      required: [true, "Message role is required."],
      enum: {
        values: ["user", "assistant", "system"],
        message: "Role must be 'user', 'assistant', or 'system'."
      }
    },
    content: {
      type: String,
      required: [true, "Message content cannot be empty."],
      trim: true,
      maxlength: [20000, "Message content cannot exceed 20,000 characters."]
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    isSimulated: {
      type: Boolean,
      default: false
    },
    citations: {
      type: [
        {
          id: String,
          sourceType: { type: String, enum: ["resource", "note"] },
          sourceId: String,
          name: String,
          label: String,
          chunkIndex: Number
        }
      ],
      default: undefined
    },
    notices: {
      type: [
        {
          code: String,
          name: String,
          message: String
        }
      ],
      default: undefined
    },
    isIncomplete: {
      type: Boolean,
      default: undefined
    },
    model: {
      type: String,
      default: undefined
    },
    usage: {
      promptTokens: Number,
      outputTokens: Number,
      totalTokens: Number
    }
  },
  {
    _id: true,
    timestamps: false
  }
);

// Format embedded message _id as id
messageSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    delete ret._id;
    return ret;
  }
});

const attachmentSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: [true, "Attachment type is required."],
      enum: {
        values: ["note", "resource"],
        message: "Attachment type must be 'note' or 'resource'."
      }
    },
    itemId: {
      type: String,
      required: [true, "Item ID is required."],
      trim: true
    },
    name: {
      type: String,
      required: [true, "Attachment name is required."],
      trim: true,
      maxlength: [200, "Attachment name cannot exceed 200 characters."]
    },
    mimeType: {
      type: String,
      trim: true,
      default: ""
    }
  },
  {
    _id: true,
    timestamps: false
  }
);

attachmentSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    delete ret._id;
    return ret;
  }
});

const conversationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Conversation title is required."],
      trim: true,
      default: "New Chat",
      maxlength: [120, "Conversation title cannot exceed 120 characters."]
    },
    titleManuallySet: {
      type: Boolean,
      default: false
    },
    folder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      required: [true, "Folder reference is required."],
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Owner reference is required."],
      index: true
    },
    messageCount: {
      type: Number,
      default: 0,
      min: [0, "Message count cannot be negative."]
    },
    attachments: {
      type: [attachmentSchema],
      default: []
    },
    messages: [messageSchema]
  },
  {
    timestamps: true
  }
);

// Compound index for fast folder sidebar listing sorted by most recently updated
conversationSchema.index({ owner: 1, folder: 1, updatedAt: -1 });

// Clean serialization: format _id as id string, folder as folderId, omit __v and owner
conversationSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    if (ret.folder) {
      ret.folderId = ret.folder.toString();
    }
    ret.messageCount =
      typeof ret.messageCount === "number"
        ? ret.messageCount
        : Array.isArray(ret.messages)
        ? ret.messages.length
        : 0;

    // Ensure embedded messages are cleanly serialized if present
    if (Array.isArray(ret.messages)) {
      ret.messages = ret.messages.map((m) => {
        if (m && typeof m.toJSON === "function") {
          return m.toJSON();
        }
        if (m && m._id) {
          const cleanM = { ...m, id: m._id.toString() };
          delete cleanM._id;
          return cleanM;
        }
        return m;
      });
    }

    // Ensure attachments are cleanly serialized
    if (Array.isArray(ret.attachments)) {
      ret.attachments = ret.attachments.map((a) => {
        if (a && typeof a.toJSON === "function") {
          return a.toJSON();
        }
        if (a && a._id) {
          const cleanA = { ...a, id: a._id.toString() };
          delete cleanA._id;
          return cleanA;
        }
        return a;
      });
    } else {
      ret.attachments = [];
    }

    delete ret._id;
    delete ret.__v;
    delete ret.owner;
    delete ret.folder;
    return ret;
  }
});

module.exports = mongoose.model("Conversation", conversationSchema);

