const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const FlashcardDeck = require("../models/FlashcardDeck");
const { VALID_CARD_STATUSES, VALID_COLOR_THEMES } = require("../models/FlashcardDeck");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const { requireApiAuth } = require("../middleware/auth");
const { aiPerMinuteLimiter, aiPerDayLimiter } = require("../middleware/aiRateLimit");
const { aiConfig, isAiConfigured, isAiDebugEnabled } = require("../config/ai");
const { buildContext } = require("../services/ai/contextBuilder");
const { AiServiceError } = require("../services/ai/gemini");
const { generateFlashcardDeckPayload } = require("../services/flashcardGenerator");

const router = express.Router();

const generateDeckBodySchema = z.object({
  conversationId: z.string().trim().nullable().optional(),
  folderId: z.string().trim().nullable().optional(),
  prompt: z.string().max(8000).optional(),
  topic: z.string().max(200).optional(),
  subject: z.string().max(80).optional(),
  materialText: z.string().max(50000).optional(),
  count: z.coerce.number().int().min(3).max(30).optional()
});

router.use(requireApiAuth);

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

function validateDeckTitle(title) {
  if (typeof title !== "string") {
    return { valid: false, error: "Deck title must be a string." };
  }
  const trimmed = title.trim();
  if (!trimmed) {
    return { valid: false, error: "Deck title cannot be empty." };
  }
  if (trimmed.length > 160) {
    return { valid: false, error: "Deck title cannot exceed 160 characters." };
  }
  return { valid: true, title: trimmed };
}

function validateSubject(subject) {
  if (subject === undefined || subject === null || subject === "") {
    return { valid: true, subject: "General" };
  }
  if (typeof subject !== "string") {
    return { valid: false, error: "Subject must be a string." };
  }
  const trimmed = subject.trim();
  if (trimmed.length > 80) {
    return { valid: false, error: "Subject cannot exceed 80 characters." };
  }
  return { valid: true, subject: trimmed || "General" };
}

function validateCardsArray(cards, { minCards = 1 } = {}) {
  if (!Array.isArray(cards)) {
    return { valid: false, error: "Cards must be an array." };
  }
  if (cards.length < minCards) {
    return { valid: false, error: `At least ${minCards} flashcard${minCards === 1 ? "" : "s"} required.` };
  }
  if (cards.length > 200) {
    return { valid: false, error: "A deck cannot exceed 200 flashcards." };
  }

  const sanitized = [];
  for (let i = 0; i < cards.length; i++) {
    const raw = cards[i];
    if (!raw || typeof raw !== "object") {
      return { valid: false, error: `Flashcard at index ${i} is invalid.` };
    }
    if (typeof raw.question !== "string" || !raw.question.trim()) {
      return { valid: false, error: `Question for card ${i + 1} cannot be empty.` };
    }
    if (typeof raw.answer !== "string" || !raw.answer.trim()) {
      return { valid: false, error: `Answer for card ${i + 1} cannot be empty.` };
    }
    const question = raw.question.trim();
    const answer = raw.answer.trim();
    if (question.length > 2000) {
      return { valid: false, error: `Question for card ${i + 1} exceeds 2,000 characters.` };
    }
    if (answer.length > 4000) {
      return { valid: false, error: `Answer for card ${i + 1} exceeds 4,000 characters.` };
    }

    const status = VALID_CARD_STATUSES.includes(raw.status) ? raw.status : "unreviewed";
    const cardObj = {
      question,
      answer,
      status,
      lastReviewedAt: raw.lastReviewedAt ? new Date(raw.lastReviewedAt) : null
    };
    if (raw.id && isValidObjectId(String(raw.id))) {
      cardObj._id = new mongoose.Types.ObjectId(String(raw.id));
    }
    sanitized.push(cardObj);
  }

  return { valid: true, cards: sanitized };
}

function computeLibraryStats(decks) {
  let totalCards = 0;
  let learnedCards = 0;
  let needsPracticeCards = 0;
  let unreviewedCards = 0;

  for (const deck of decks) {
    const cards = Array.isArray(deck.cards) ? deck.cards : [];
    totalCards += cards.length;
    for (const card of cards) {
      if (card.status === "known") learnedCards++;
      else if (card.status === "needs-practice") needsPracticeCards++;
      else unreviewedCards++;
    }
  }

  return {
    totalDecks: decks.length,
    totalCards,
    learnedCards,
    needsPracticeCards,
    unreviewedCards
  };
}

/**
 * GET /api/flashcards
 * Fetch all flashcard decks belonging to the authenticated user, plus aggregate statistics.
 */
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { folderId, subject, search, sort } = req.query || {};

    if (folderId && folderId !== "all" && folderId !== "unfiled" && !isValidObjectId(folderId)) {
      return res.status(400).json({ message: "Invalid folder ID format." });
    }

    // Fetch all user decks to compute accurate global stats
    const allUserDecks = await FlashcardDeck.find({ userId }).sort({ createdAt: -1 });
    const stats = computeLibraryStats(allUserDecks);

    // Fetch user's folders once to enrich folderName cleanly
    const userFolders = await Folder.find({ owner: userId }).select("name");
    const folderNameMap = new Map(userFolders.map((f) => [f._id.toString(), f.name]));

    let serialized = allUserDecks.map((d) => {
      const json = d.toJSON();
      json.folderName = json.folderId ? folderNameMap.get(json.folderId) || null : null;
      return json;
    });

    if (folderId && folderId !== "all") {
      if (folderId === "unfiled") {
        serialized = serialized.filter((d) => !d.folderId);
      } else {
        serialized = serialized.filter((d) => d.folderId === folderId);
      }
    }

    if (subject && subject !== "all") {
      const targetSubj = String(subject).trim().toLowerCase();
      serialized = serialized.filter((d) => (d.subject || "").toLowerCase() === targetSubj);
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      serialized = serialized.filter(
        (d) =>
          (d.title || "").toLowerCase().includes(q) ||
          (d.subject || "").toLowerCase().includes(q) ||
          (d.folderName || "").toLowerCase().includes(q)
      );
    }

    if (sort === "oldest") {
      serialized.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else if (sort === "title") {
      serialized.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    } else if (sort === "progress") {
      serialized.sort((a, b) => b.progressPercent - a.progressPercent);
    } else if (sort === "updated") {
      serialized.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    }
    // default 'newest' is already sorted by createdAt: -1

    return res.status(200).json({
      decks: serialized,
      stats
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/flashcards
 * Create a new flashcard deck manually.
 */
router.post("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { title, subject, colorTheme, folderId, conversationId, cards } = req.body || {};

    const titleVal = validateDeckTitle(title);
    if (!titleVal.valid) {
      return res.status(400).json({ message: titleVal.error });
    }

    const subjectVal = validateSubject(subject);
    if (!subjectVal.valid) {
      return res.status(400).json({ message: subjectVal.error });
    }

    const cardsVal = validateCardsArray(cards, { minCards: 1 });
    if (!cardsVal.valid) {
      return res.status(400).json({ message: cardsVal.error });
    }

    let resolvedFolderId = null;
    let resolvedFolderName = null;
    if (folderId) {
      if (!isValidObjectId(String(folderId))) {
        return res.status(400).json({ message: "Invalid folder ID format." });
      }
      const folder = await Folder.findOne({ _id: folderId, owner: userId });
      if (!folder) {
        return res.status(404).json({ message: "Folder not found." });
      }
      resolvedFolderId = folder._id;
      resolvedFolderName = folder.name;
    }

    let resolvedConversationId = null;
    let resolvedConversationTitle = "";
    if (conversationId) {
      if (!isValidObjectId(String(conversationId))) {
        return res.status(400).json({ message: "Invalid conversation ID format." });
      }
      const conv = await Conversation.findOne({ _id: conversationId, owner: userId }).select("title");
      if (!conv) {
        return res.status(404).json({ message: "Conversation not found." });
      }
      resolvedConversationId = conv._id;
      resolvedConversationTitle = conv.title || "";
    }

    const safeColor = VALID_COLOR_THEMES.includes(colorTheme) ? colorTheme : "cobalt";

    const deck = new FlashcardDeck({
      userId,
      title: titleVal.title,
      subject: subjectVal.subject,
      colorTheme: safeColor,
      folderId: resolvedFolderId,
      conversationId: resolvedConversationId,
      conversationTitle: resolvedConversationTitle,
      isSimulated: false,
      cards: cardsVal.cards
    });

    await deck.save();

    const deckJson = deck.toJSON();
    deckJson.folderName = resolvedFolderName;

    return res.status(201).json({
      ...deckJson,
      deck: deckJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/flashcards/generate
 * Generate a flashcard deck from an existing AI conversation (using Phase 1 extractions)
 * or from a topic / study material via services/ai/gemini.js.
 */
router.post("/generate", aiPerMinuteLimiter, aiPerDayLimiter, async (req, res, next) => {
  const startMs = Date.now();
  const userId = req.session.user.id;
  const abortController = new AbortController();

  const onClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on("close", onClose);

  try {
    const parsedBody = generateDeckBodySchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      const firstIssue = parsedBody.error.issues[0];
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Invalid request payload."
      });
    }

    const { conversationId, folderId, prompt, topic, subject, materialText, count } = parsedBody.data;

    const hasPrompt = typeof prompt === "string" && prompt.trim().length > 0;
    const hasTopic = typeof topic === "string" && topic.trim().length > 0;
    const hasMaterial = typeof materialText === "string" && materialText.trim().length > 0;

    if (!conversationId && !hasPrompt && !hasTopic && !hasMaterial) {
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: "Provide a conversationId, topic, prompt, or study material to generate flashcards."
      });
    }

    if (!isAiConfigured()) {
      return res.status(503).json({
        code: "AI_NOT_CONFIGURED",
        message: "AI features are not configured on this server."
      });
    }

    let resolvedFolderId = null;
    let resolvedFolderName = "";
    let resolvedConversationId = null;
    let resolvedConversationTitle = "";
    let conversationMessages = [];
    let sourcesText = "";
    let inlineParts = [];

    if (conversationId) {
      if (!isValidObjectId(String(conversationId))) {
        return res.status(400).json({ message: "Invalid conversation ID format." });
      }
      const conversation = await Conversation.findOne({ _id: conversationId, owner: userId });
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found." });
      }
      resolvedConversationId = conversation._id;
      resolvedConversationTitle = conversation.title || "Conversation";
      resolvedFolderId = conversation.folder || null;
      conversationMessages = Array.isArray(conversation.messages) ? conversation.messages : [];

      if (resolvedFolderId) {
        const folder = await Folder.findOne({ _id: resolvedFolderId, owner: userId }).select("name");
        if (folder) {
          resolvedFolderName = folder.name;
        }
      }

      // Ground flashcards in Phase 1 extracted chunks (PDF, PPTX/PPSX, TXT, MD, Notes) + inline images/low-text PDFs
      const contextResult = await buildContext({
        owner: userId,
        conversation,
        question: prompt || topic || "Generate study flashcards"
      });
      sourcesText = contextResult.sourcesText;
      inlineParts = contextResult.inlineParts;
    } else if (folderId) {
      if (!isValidObjectId(String(folderId))) {
        return res.status(400).json({ message: "Invalid folder ID format." });
      }
      const folder = await Folder.findOne({ _id: folderId, owner: userId }).select("name");
      if (!folder) {
        return res.status(404).json({ message: "Folder not found." });
      }
      resolvedFolderId = folder._id;
      resolvedFolderName = folder.name;
    }

    const generated = await generateFlashcardDeckPayload({
      prompt: typeof prompt === "string" ? prompt.trim() : "",
      topic: typeof topic === "string" ? topic.trim() : "",
      subject: typeof subject === "string" ? subject.trim() : "",
      materialText: typeof materialText === "string" ? materialText.trim() : "",
      count,
      folderName: resolvedFolderName,
      conversationTitle: resolvedConversationTitle,
      conversationMessages,
      sourcesText,
      inlineParts,
      throwOnUnconfigured: true,
      signal: abortController.signal
    });

    const deck = new FlashcardDeck({
      userId,
      title: generated.title,
      subject: generated.subject,
      colorTheme: generated.colorTheme,
      folderId: resolvedFolderId,
      conversationId: resolvedConversationId,
      conversationTitle: resolvedConversationTitle,
      isSimulated: generated.isSimulated,
      cards: generated.cards
    });

    await deck.save();

    console.log(
      JSON.stringify({
        event: "ai_flashcards_generate",
        userId: String(userId),
        deckId: deck._id.toString(),
        model: generated.modelUsed || aiConfig.geminiModel,
        cardCount: deck.cards.length,
        promptTokens: generated.usage?.promptTokens ?? 0,
        outputTokens: generated.usage?.outputTokens ?? 0,
        latencyMs: Date.now() - startMs,
        status: "ok"
      })
    );

    const deckJson = deck.toJSON();
    deckJson.folderName = resolvedFolderName || null;

    return res.status(201).json({
      ...deckJson,
      deck: deckJson
    });
  } catch (error) {
    if (error instanceof AiServiceError) {
      console.log(
        JSON.stringify({
          event: "ai_flashcards_generate",
          userId: String(userId),
          model: error.modelUsed || aiConfig.geminiModel,
          upstreamStatus: error.upstreamStatus ?? null,
          latencyMs: Date.now() - startMs,
          status: error.code
        })
      );
      const errorBody = {
        code: error.code,
        message: error.message
      };
      if (isAiDebugEnabled() && error.providerDebug) {
        errorBody.debug = error.providerDebug;
      }
      return res.status(error.status).json(errorBody);
    }
    next(error);
  } finally {
    res.removeListener("close", onClose);
  }
});

/**
 * GET /api/flashcards/:id
 * Fetch a specific flashcard deck owned by the authenticated user.
 */
router.get("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid flashcard deck ID format." });
    }

    const deck = await FlashcardDeck.findOne({ _id: id, userId });
    if (!deck) {
      return res.status(404).json({ message: "Flashcard deck not found." });
    }

    const deckJson = deck.toJSON();
    if (deckJson.folderId) {
      const folder = await Folder.findOne({ _id: deckJson.folderId, owner: userId }).select("name");
      deckJson.folderName = folder ? folder.name : null;
    } else {
      deckJson.folderName = null;
    }

    return res.status(200).json({
      ...deckJson,
      deck: deckJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/flashcards/:id
 * Update deck metadata (title, subject, colorTheme, folderId) and/or cards.
 */
router.put("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid flashcard deck ID format." });
    }

    const deck = await FlashcardDeck.findOne({ _id: id, userId });
    if (!deck) {
      return res.status(404).json({ message: "Flashcard deck not found." });
    }

    const { title, subject, colorTheme, folderId, cards } = req.body || {};
    let hasUpdates = false;

    if (title !== undefined) {
      const titleVal = validateDeckTitle(title);
      if (!titleVal.valid) {
        return res.status(400).json({ message: titleVal.error });
      }
      deck.title = titleVal.title;
      hasUpdates = true;
    }

    if (subject !== undefined) {
      const subjectVal = validateSubject(subject);
      if (!subjectVal.valid) {
        return res.status(400).json({ message: subjectVal.error });
      }
      deck.subject = subjectVal.subject;
      hasUpdates = true;
    }

    if (colorTheme !== undefined) {
      if (!VALID_COLOR_THEMES.includes(colorTheme)) {
        return res.status(400).json({ message: "Invalid deck color theme." });
      }
      deck.colorTheme = colorTheme;
      hasUpdates = true;
    }

    if (folderId !== undefined) {
      if (folderId === null || folderId === "") {
        deck.folderId = null;
      } else {
        if (!isValidObjectId(String(folderId))) {
          return res.status(400).json({ message: "Invalid folder ID format." });
        }
        const folder = await Folder.findOne({ _id: folderId, owner: userId });
        if (!folder) {
          return res.status(404).json({ message: "Folder not found." });
        }
        deck.folderId = folder._id;
      }
      hasUpdates = true;
    }

    if (cards !== undefined) {
      const cardsVal = validateCardsArray(cards, { minCards: 0 });
      if (!cardsVal.valid) {
        return res.status(400).json({ message: cardsVal.error });
      }
      // Preserve existing review timestamps/statuses for matching card IDs if omitted
      const existingMap = new Map(deck.cards.map((c) => [c._id.toString(), c]));
      deck.cards = cardsVal.cards.map((c) => {
        if (c._id && existingMap.has(c._id.toString())) {
          const prev = existingMap.get(c._id.toString());
          return {
            _id: prev._id,
            question: c.question,
            answer: c.answer,
            status: VALID_CARD_STATUSES.includes(c.status) ? c.status : prev.status,
            lastReviewedAt: c.lastReviewedAt || prev.lastReviewedAt || null
          };
        }
        return c;
      });
      hasUpdates = true;
    }

    if (!hasUpdates) {
      return res.status(400).json({ message: "Provide at least one field to update." });
    }

    await deck.save();

    const deckJson = deck.toJSON();
    if (deckJson.folderId) {
      const folder = await Folder.findOne({ _id: deckJson.folderId, owner: userId }).select("name");
      deckJson.folderName = folder ? folder.name : null;
    } else {
      deckJson.folderName = null;
    }

    return res.status(200).json({
      ...deckJson,
      deck: deckJson
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/flashcards/:id
 * Delete a flashcard deck owned by the authenticated user.
 */
router.delete("/:id", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid flashcard deck ID format." });
    }

    const deleted = await FlashcardDeck.findOneAndDelete({ _id: id, userId });
    if (!deleted) {
      return res.status(404).json({ message: "Flashcard deck not found." });
    }

    return res.status(200).json({ message: "Flashcard deck deleted successfully." });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/flashcards/:id/cards/:cardId/review
 * Update a single card's learning status ('known', 'needs-practice', 'unreviewed').
 */
router.patch("/:id/cards/:cardId/review", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const { id, cardId } = req.params;
    const { status } = req.body || {};

    if (!isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid flashcard deck ID format." });
    }
    if (!isValidObjectId(cardId)) {
      return res.status(400).json({ message: "Invalid flashcard ID format." });
    }
    if (!VALID_CARD_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Status must be 'known', 'needs-practice', or 'unreviewed'."
      });
    }

    const reviewedAt = status === "unreviewed" ? null : new Date();

    const updated = await FlashcardDeck.findOneAndUpdate(
      { _id: id, userId, "cards._id": cardId },
      {
        $set: {
          "cards.$.status": status,
          "cards.$.lastReviewedAt": reviewedAt
        }
      },
      { returnDocument: "after", runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Flashcard or deck not found." });
    }

    const deckJson = updated.toJSON();
    if (deckJson.folderId) {
      const folder = await Folder.findOne({ _id: deckJson.folderId, owner: userId }).select("name");
      deckJson.folderName = folder ? folder.name : null;
    } else {
      deckJson.folderName = null;
    }

    const updatedCard = deckJson.cards.find((c) => c.id === cardId) || null;

    return res.status(200).json({
      deck: deckJson,
      card: updatedCard
    });
  } catch (error) {
    next(error);
  }
});

router.isValidObjectId = isValidObjectId;
router.validateDeckTitle = validateDeckTitle;
router.validateSubject = validateSubject;
router.validateCardsArray = validateCardsArray;
router.computeLibraryStats = computeLibraryStats;

module.exports = router;
