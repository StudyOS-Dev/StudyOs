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

    delete ret._id;
    delete ret.__v;
    delete ret.owner;
    delete ret.folder;
    return ret;
  }
});

module.exports = mongoose.model("Conversation", conversationSchema);

