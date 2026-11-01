const express = require("express");
const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Folder = require("../models/Folder");
const { requireApiAuth } = require("../middleware/auth");

const router = express.Router();

// Enforce session authentication across all chat routes
router.use(requireApiAuth);

/**
 * Validate MongoDB ObjectId format (24-hex string)
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

/**
 * Validate conversation title input
 */
function validateTitle(title) {
  if (typeof title !== "string") {
    return { valid: false, error: "Conversation title must be a string." };
  }
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: "Conversation title cannot be empty or whitespace only." };
  }
  if (trimmed.length > 120) {
    return { valid: false, error: "Conversation title cannot exceed 120 characters." };
  }
  return { valid: true, title: trimmed };
}

/**
 * POST /api/folders/:folderId/conversations
 * Create a new conversation in a folder owned by the authenticated user
 */
router.post("/folders/:folderId/conversations", async (req, res, next) => {
  try {
    const { folderId } = req.params;

    if (!isValidObjectId(folderId)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    // Verify folder existence and ownership
    const folder = await Folder.findOne({ _id: folderId, owner: req.session.user.id });
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    let initialTitle = "New Chat";
    let isManual = false;

    if (req.body && req.body.title !== undefined) {
      const validation = validateTitle(req.body.title);
      if (!validation.valid) {
        return res.status(400).json({ message: validation.error });
      }
      initialTitle = validation.title;
      isManual = true;
    }

    const conversation = new Conversation({
      title: initialTitle,
      titleManuallySet: isManual,
      folder: folderId,
      owner: req.session.user.id,
      messages: [],
      messageCount: 0
    });

    await conversation.save();

    return res.status(201).json(conversation.toJSON());
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/folders/:folderId/conversations
 * List all conversations for a folder owned by the authenticated user (excludes message bodies)
 */
router.get("/folders/:folderId/conversations", async (req, res, next) => {
  try {
    const { folderId } = req.params;

    if (!isValidObjectId(folderId)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    // Verify folder existence and ownership
    const folder = await Folder.findOne({ _id: folderId, owner: req.session.user.id });
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    const conversations = await Conversation.find(
      { folder: folderId, owner: req.session.user.id },
      { messages: 0 }
    ).sort({ updatedAt: -1 });

    return res.status(200).json({
      conversations: conversations.map((c) => c.toJSON())
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/conversations/:id
 * Retrieve a single conversation including all embedded messages
 */
router.get("/conversations/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID format." });
    }

    const conversation = await Conversation.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    return res.status(200).json(conversation.toJSON());
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/conversations/:id/messages
 * Append a user or assistant message to an existing conversation
 */
router.post("/conversations/:id/messages", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID format." });
    }

    const conversation = await Conversation.findOne({
      _id: id,
      owner: req.session.user.id
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const { role, content, isSimulated } = req.body || {};

    // Validate role: strictly 'user' or 'assistant'
    if (role !== "user" && role !== "assistant") {
      return res.status(400).json({ message: "Message role must be either 'user' or 'assistant'." });
    }

    // Validate content
    if (typeof content !== "string" || content.trim().length === 0) {
      return res.status(400).json({ message: "Message content cannot be empty." });
    }

    const trimmedContent = content.trim();
    if (trimmedContent.length > 20000) {
      return res.status(400).json({ message: "Message content cannot exceed 20,000 characters." });
    }

    const messageId = new mongoose.Types.ObjectId();
    const timestamp = new Date();

    const newMessage = {
      _id: messageId,
      role,
      content: trimmedContent,
      timestamp,
      isSimulated: Boolean(isSimulated)
    };

    // Auto-update conversation title from first user prompt if title was not manually set
    const hasExistingUserMessage = conversation.messages.some((m) => m.role === "user");
    const shouldAutoTitle = role === "user" && !hasExistingUserMessage && !conversation.titleManuallySet;

    const updateDoc = {
      $push: { messages: newMessage },
      $inc: { messageCount: 1 },
      $set: { updatedAt: timestamp }
    };

    if (shouldAutoTitle) {
      const truncated = trimmedContent.slice(0, 32);
      const generatedTitle = truncated + (trimmedContent.length > 32 ? "..." : "");
      updateDoc.$set.title = generatedTitle;
    }

    const updated = await Conversation.findOneAndUpdate(
      { _id: id, owner: req.session.user.id },
      updateDoc,
      { returnDocument: "after", runValidators: true }
    );

    const serializedMessage = {
      id: messageId.toString(),
      role,
      content: trimmedContent,
      timestamp: timestamp.toISOString(),
      isSimulated: Boolean(isSimulated)
    };

    return res.status(201).json({
      message: serializedMessage,
      conversationTitle: updated.title,
      conversation: updated.toJSON()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/conversations/:id
 * Rename an existing conversation
 */
router.patch("/conversations/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID format." });
    }

    const { title } = req.body || {};
    const validation = validateTitle(title);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.error });
    }

    const conversation = await Conversation.findOneAndUpdate(
      { _id: id, owner: req.session.user.id },
      {
        title: validation.title,
        titleManuallySet: true,
        updatedAt: new Date()
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    return res.status(200).json(conversation.toJSON());
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/conversations/:id
 * Delete an existing conversation and all its embedded messages
 */
router.delete("/conversations/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID format." });
    }

    const conversation = await Conversation.findOneAndDelete({
      _id: id,
      owner: req.session.user.id
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    return res.status(200).json({ message: "Conversation deleted successfully." });
  } catch (error) {
    next(error);
  }
});

// Export helper for tests
router.isValidObjectId = isValidObjectId;
router.validateTitle = validateTitle;

module.exports = router;
