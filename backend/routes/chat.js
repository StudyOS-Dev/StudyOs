const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const Conversation = require("../models/Conversation");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const { requireApiAuth } = require("../middleware/auth");
const { aiPerMinuteLimiter, aiPerDayLimiter } = require("../middleware/aiRateLimit");
const { aiConfig, isAiConfigured, isAiDebugEnabled } = require("../config/ai");
const { CHAT_SYSTEM_PROMPT } = require("../services/ai/prompts");
const { buildContext } = require("../services/ai/contextBuilder");
const { extractCitations, stripUnknownMarkers } = require("../services/ai/citations");
const { generate, generateStream, AiServiceError } = require("../services/ai/gemini");
const { initSse, sendSseEvent, startHeartbeat } = require("../utils/sse");

const router = express.Router();
const respondingLocks = new Set();

const respondBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message content cannot be empty.")
    .max(8000, "Message content cannot exceed 8,000 characters."),
  stream: z.boolean().optional().default(true)
});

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
 * Validate and sanitize attachment items for a conversation.
 * Verifies that resources exist, belong to the folder, and are owned by the user.
 */
async function validateAttachments(attachments, folderId, userId) {
  if (!Array.isArray(attachments)) {
    return { valid: false, error: "Attachments must be an array." };
  }

  const validated = [];
  const seenKeys = new Set();

  for (let i = 0; i < attachments.length; i++) {
    const item = attachments[i];
    if (!item || typeof item !== "object") {
      return { valid: false, error: `Attachment at index ${i} is invalid.` };
    }

    const { type, itemId, name, mimeType } = item;
    if (type !== "note" && type !== "resource") {
      return { valid: false, error: `Attachment at index ${i} has invalid type '${type}'. Must be 'note' or 'resource'.` };
    }

    if (typeof itemId !== "string" || itemId.trim().length === 0) {
      return { valid: false, error: `Attachment at index ${i} has invalid itemId.` };
    }

    if (typeof name !== "string" || name.trim().length === 0) {
      return { valid: false, error: `Attachment at index ${i} has invalid name.` };
    }

    if (name.trim().length > 200) {
      return { valid: false, error: `Attachment name at index ${i} cannot exceed 200 characters.` };
    }

    const trimmedItemId = itemId.trim();
    const dedupKey = `${type}:${trimmedItemId}`;
    if (seenKeys.has(dedupKey)) {
      continue; // Skip duplicate attachments gracefully
    }
    seenKeys.add(dedupKey);

    if (type === "resource") {
      if (!isValidObjectId(trimmedItemId)) {
        return { valid: false, error: `Resource ID '${trimmedItemId}' at index ${i} is not a valid ObjectId.` };
      }

      if (mongoose.connection.readyState === 1) {
        const resourceDoc = await Resource.findOne({
          _id: trimmedItemId,
          folder: folderId,
          owner: userId
        });

        if (!resourceDoc) {
          return {
            valid: false,
            error: `Resource '${trimmedItemId}' does not exist, is not owned by you, or does not belong to this folder.`
          };
        }

        validated.push({
          type: "resource",
          itemId: resourceDoc._id.toString(),
          name: resourceDoc.name,
          mimeType: resourceDoc.mimeType || ""
        });
      } else {
        // Disconnected test fallback
        validated.push({
          type: "resource",
          itemId: trimmedItemId,
          name: name.trim(),
          mimeType: typeof mimeType === "string" ? mimeType.trim() : ""
        });
      }
    } else {
      // Note attachment — verified against MongoDB Note collection
      if (mongoose.connection.readyState === 1) {
        const noteDoc = await Note.findOne({
          _id: trimmedItemId,
          folder: folderId,
          owner: userId
        });

        if (!noteDoc) {
          return {
            valid: false,
            error: `Note '${trimmedItemId}' does not exist, is not owned by you, or does not belong to this folder.`
          };
        }

        validated.push({
          type: "note",
          itemId: noteDoc._id.toString(),
          name: noteDoc.title || name.trim() || "Untitled Note",
          mimeType: "text/html"
        });
      } else {
        // Disconnected test fallback
        validated.push({
          type: "note",
          itemId: trimmedItemId,
          name: name.trim(),
          mimeType: typeof mimeType === "string" ? mimeType.trim() : "text/html"
        });
      }
    }
  }

  return { valid: true, attachments: validated };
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

    let initialAttachments = [];
    if (req.body && req.body.attachments !== undefined) {
      const attValidation = await validateAttachments(req.body.attachments, folderId, req.session.user.id);
      if (!attValidation.valid) {
        return res.status(400).json({ message: attValidation.error });
      }
      initialAttachments = attValidation.attachments;
    }

    const conversation = new Conversation({
      title: initialTitle,
      titleManuallySet: isManual,
      folder: folderId,
      owner: req.session.user.id,
      attachments: initialAttachments,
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
 * Rename an existing conversation or update its attachments
 */
router.patch("/conversations/:id", async (req, res, next) => {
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

    const { title, attachments } = req.body || {};
    let hasUpdates = false;

    if (title !== undefined) {
      const validation = validateTitle(title);
      if (!validation.valid) {
        return res.status(400).json({ message: validation.error });
      }
      conversation.title = validation.title;
      conversation.titleManuallySet = true;
      hasUpdates = true;
    }

    if (attachments !== undefined) {
      const attValidation = await validateAttachments(attachments, conversation.folder, req.session.user.id);
      if (!attValidation.valid) {
        return res.status(400).json({ message: attValidation.error });
      }
      conversation.attachments = attValidation.attachments;
      hasUpdates = true;
    }

    if (!hasUpdates) {
      return res.status(400).json({ message: "Provide 'title' or 'attachments' to update." });
    }

    conversation.updatedAt = new Date();
    await conversation.save();

    return res.status(200).json(conversation.toJSON());
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/conversations/:id/attachments
 * Update context attachments for a conversation
 */
router.put("/conversations/:id/attachments", async (req, res, next) => {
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

    const { attachments } = req.body || {};
    const validation = await validateAttachments(attachments, conversation.folder, req.session.user.id);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.error });
    }

    conversation.attachments = validation.attachments;
    conversation.updatedAt = new Date();
    await conversation.save();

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

/**
 * POST /api/conversations/:id/respond
 * Streams or returns a Gemini response grounded in server-side conversation attachments
 * and persists the user + assistant turns atomically.
 */
router.post(
  "/conversations/:id/respond",
  aiPerMinuteLimiter,
  aiPerDayLimiter,
  async (req, res, next) => {
    const startMs = Date.now();
    const { id } = req.params;
    const owner = req.session.user.id;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid conversation ID format." });
    }

    const parsedBody = respondBodySchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      const firstIssue = parsedBody.error.issues[0];
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Invalid request payload."
      });
    }

    const { message, stream } = parsedBody.data;
    const wantsSse =
      stream === true &&
      String(req.headers.accept || "").toLowerCase().includes("text/event-stream");

    let lockAcquired = false;
    let heartbeat = null;
    const abortController = new AbortController();
    let clientAborted = false;

    const onClose = () => {
      if (!res.writableEnded) {
        clientAborted = true;
        abortController.abort();
      }
    };

    try {
      // 1. Load owned conversation
      const conversation = await Conversation.findOne({ _id: id, owner });
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found." });
      }

      // 2. Per-conversation concurrency lock
      if (respondingLocks.has(id)) {
        return res.status(409).json({
          code: "RESPONSE_IN_PROGRESS",
          message: "A response is already being generated for this conversation."
        });
      }
      respondingLocks.add(id);
      lockAcquired = true;

      // 3. Fail cleanly if Gemini is not configured before starting SSE
      if (!isAiConfigured()) {
        return res.status(503).json({
          code: "AI_NOT_CONFIGURED",
          message: "AI features are not configured on this server."
        });
      }

      // 4. Build history excluding legacy simulated mock messages
      const rawMessages = Array.isArray(conversation.messages) ? conversation.messages : [];
      const historyTurns = rawMessages
        .filter((m) => m && !m.isSimulated && (m.role === "user" || m.role === "assistant"))
        .slice(-aiConfig.historyMessages)
        .map((m) => ({
          role: m.role,
          content: String(m.content || "").slice(0, 6000)
        }));

      res.on("close", onClose);

      if (wantsSse) {
        initSse(res);
        heartbeat = startHeartbeat(res, 15000);
        sendSseEvent(res, "status", { stage: "reading_sources" });
      }

      // 5. Assemble server-side context from attachments
      const {
        sourcesText,
        inlineParts,
        citationIndex,
        notices
      } = await buildContext({
        owner,
        conversation,
        question: message
      });

      if (clientAborted) {
        return;
      }

      if (wantsSse) {
        sendSseEvent(res, "meta", { notices });
        sendSseEvent(res, "status", { stage: "thinking" });
      }

      // 6. Compose Gemini contents with fresh <sources> + inline parts on latest turn
      const finalUserText = sourcesText
        ? `${sourcesText}\n\nQuestion:\n${message}`
        : message;
      const finalUserParts = [{ text: finalUserText }, ...inlineParts];
      const contents = [
        ...historyTurns,
        { role: "user", parts: finalUserParts }
      ];

      let rawText = "";
      let usage;
      let isIncomplete = false;
      let modelUsed = aiConfig.geminiModel;
      let generationError = null;

      try {
        if (wantsSse) {
          for await (const part of generateStream({
            contents,
            systemInstruction: CHAT_SYSTEM_PROMPT,
            maxOutputTokens: aiConfig.maxOutputTokens,
            signal: abortController.signal
          })) {
            if (part.text) {
              rawText += part.text;
              sendSseEvent(res, "delta", { text: part.text });
            } else {
              if (part.usage) usage = part.usage;
              if (part.isIncomplete) isIncomplete = true;
              if (part.modelUsed) modelUsed = part.modelUsed;
            }
          }
        } else {
          const result = await generate({
            contents,
            systemInstruction: CHAT_SYSTEM_PROMPT,
            maxOutputTokens: aiConfig.maxOutputTokens,
            signal: abortController.signal
          });
          rawText = result.text || "";
          usage = result.usage;
          isIncomplete = Boolean(result.isIncomplete);
          if (result.modelUsed) modelUsed = result.modelUsed;
        }
      } catch (err) {
        generationError = err;
        if (err && err.modelUsed) modelUsed = err.modelUsed;
      }

      const cleanedText = stripUnknownMarkers(rawText, citationIndex).slice(0, 20000);
      const hasUsableOutput = cleanedText.length > 0;

      // Zero-output failure: persist nothing so user can retry cleanly
      if (!hasUsableOutput) {
        if (clientAborted) {
          console.log(
            JSON.stringify({
              event: "ai_chat_respond",
              conversationId: id,
              userId: String(owner),
              model: aiConfig.geminiModel,
              promptTokens: usage?.promptTokens ?? 0,
              outputTokens: usage?.outputTokens ?? 0,
              latencyMs: Date.now() - startMs,
              sourcesCount: citationIndex.size,
              trimmed: notices.some((n) => n.code === "TRIMMED"),
              status: "aborted_empty"
            })
          );
          if (wantsSse && !res.writableEnded) res.end();
          return;
        }

        const mapped =
          generationError instanceof AiServiceError
            ? generationError
            : new AiServiceError(
                502,
                "AI_FAILED",
                "The AI service failed to generate a response. Please try again."
              );

        console.log(
          JSON.stringify({
            event: "ai_chat_respond",
            conversationId: id,
            userId: String(owner),
            model: mapped.modelUsed || modelUsed,
            upstreamStatus: mapped.upstreamStatus ?? null,
            promptTokens: usage?.promptTokens ?? 0,
            outputTokens: usage?.outputTokens ?? 0,
            latencyMs: Date.now() - startMs,
            sourcesCount: citationIndex.size,
            trimmed: notices.some((n) => n.code === "TRIMMED"),
            status: mapped.code
          })
        );

        const errorPayload = {
          code: mapped.code,
          message: mapped.message
        };
        if (isAiDebugEnabled() && mapped.providerDebug) {
          errorPayload.debug = mapped.providerDebug;
        }

        if (wantsSse) {
          sendSseEvent(res, "error", errorPayload);
          if (!res.writableEnded) res.end();
          return;
        }

        return res.status(mapped.status).json(errorPayload);
      }

      // 7. Persist user + assistant messages in ONE atomic update
      const finalIsIncomplete = Boolean(isIncomplete || clientAborted || generationError);
      const citations = extractCitations(cleanedText, citationIndex);
      const userTimestamp = new Date();
      const assistantTimestamp = new Date(userTimestamp.getTime() + 1);
      const userMsgId = new mongoose.Types.ObjectId();
      const assistantMsgId = new mongoose.Types.ObjectId();

      const userMsgDoc = {
        _id: userMsgId,
        role: "user",
        content: message,
        timestamp: userTimestamp,
        isSimulated: false
      };

      const assistantMsgDoc = {
        _id: assistantMsgId,
        role: "assistant",
        content: cleanedText,
        timestamp: assistantTimestamp,
        isSimulated: false,
        citations: citations.length > 0 ? citations : undefined,
        notices: notices.length > 0 ? notices : undefined,
        isIncomplete: finalIsIncomplete ? true : undefined,
        model: modelUsed,
        usage
      };

      const isFirstMessage =
        (conversation.messageCount || 0) === 0 && rawMessages.length === 0;
      const shouldAutoTitle = isFirstMessage && !conversation.titleManuallySet;

      const updateOps = {
        $push: { messages: { $each: [userMsgDoc, assistantMsgDoc] } },
        $inc: { messageCount: 2 },
        $set: { updatedAt: assistantTimestamp }
      };

      if (shouldAutoTitle) {
        updateOps.$set.title = message.slice(0, 50);
      }

      const updatedConversation = await Conversation.findOneAndUpdate(
        { _id: id, owner },
        updateOps,
        { returnDocument: "after", runValidators: true }
      );

      const serializedUserMsg = {
        id: userMsgId.toString(),
        role: "user",
        content: message,
        timestamp: userTimestamp.toISOString(),
        isSimulated: false
      };

      const serializedAssistantMsg = {
        id: assistantMsgId.toString(),
        role: "assistant",
        content: cleanedText,
        timestamp: assistantTimestamp.toISOString(),
        isSimulated: false,
        citations,
        notices,
        isIncomplete: finalIsIncomplete,
        model: modelUsed,
        usage
      };

      const responsePayload = {
        userMessage: serializedUserMsg,
        message: serializedAssistantMsg,
        conversation: {
          id: updatedConversation._id.toString(),
          title: updatedConversation.title,
          messageCount: updatedConversation.messageCount
        },
        usage,
        notices
      };

      console.log(
        JSON.stringify({
          event: "ai_chat_respond",
          conversationId: id,
          userId: String(owner),
          model: modelUsed,
          promptTokens: usage?.promptTokens ?? 0,
          outputTokens: usage?.outputTokens ?? 0,
          latencyMs: Date.now() - startMs,
          sourcesCount: citationIndex.size,
          trimmed: notices.some((n) => n.code === "TRIMMED"),
          status: finalIsIncomplete ? "incomplete" : "ok"
        })
      );

      if (wantsSse) {
        if (!res.writableEnded) {
          sendSseEvent(res, "done", responsePayload);
          res.end();
        }
        return;
      }

      return res.status(200).json(responsePayload);
    } catch (error) {
      if (wantsSse && res.headersSent) {
        console.error("[AI Chat Respond] Stream error:", error?.message || error);
        sendSseEvent(res, "error", {
          code: "AI_FAILED",
          message: "An unexpected error occurred while generating the response."
        });
        if (!res.writableEnded) res.end();
        return;
      }
      next(error);
    } finally {
      if (heartbeat) heartbeat.stop();
      res.removeListener("close", onClose);
      if (lockAcquired) respondingLocks.delete(id);
    }
  }
);

// Export helper for tests
router.isValidObjectId = isValidObjectId;
router.validateTitle = validateTitle;
router.validateAttachments = validateAttachments;
router.respondingLocks = respondingLocks;

module.exports = router;
