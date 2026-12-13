const express = require("express");
const Note = require("../models/Note");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const FlashcardDeck = require("../models/FlashcardDeck");
const { requireApiAuth } = require("../middleware/auth");

const router = express.Router();

router.use(requireApiAuth);

/**
 * Strips StudyOS citation markers and lightweight markdown syntax from message previews.
 */
function buildChatPreview(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return "Open workspace to continue this study conversation.";
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    const raw = messages[i]?.content;
    if (typeof raw !== "string" || !raw.trim()) continue;
    const cleaned = raw
      .replace(/\[S\d+(?:,\s*S\d+)*\]/g, "")
      .replace(/\[\[cite:[^\]]+\]\]/g, "")
      .replace(/[#*_`>~]+/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) continue;
    return cleaned.length > 120 ? `${cleaned.slice(0, 120).trimEnd()}…` : cleaned;
  }

  return "Open workspace to continue this study conversation.";
}

/**
 * Computes consecutive UTC calendar days with study activity ending today or yesterday.
 */
function computeStudyStreakDays(timestamps) {
  if (!timestamps.length) return 0;

  const activeDays = new Set();
  for (const ts of timestamps) {
    const date = new Date(ts);
    if (!Number.isNaN(date.getTime())) {
      activeDays.add(date.toISOString().slice(0, 10));
    }
  }
  if (activeDays.size === 0) return 0;

  const oneDayMs = 24 * 60 * 60 * 1000;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const todayStr = new Date(todayUtc).toISOString().slice(0, 10);
  const yesterdayStr = new Date(todayUtc - oneDayMs).toISOString().slice(0, 10);

  let cursorMs = activeDays.has(todayStr)
    ? todayUtc
    : activeDays.has(yesterdayStr)
      ? todayUtc - oneDayMs
      : null;

  if (cursorMs === null) return 0;

  let streak = 0;
  while (activeDays.has(new Date(cursorMs).toISOString().slice(0, 10))) {
    streak++;
    cursorMs -= oneDayMs;
  }
  return streak;
}

/**
 * GET /api/dashboard
 * Returns real user statistics (notes created, flashcards reviewed, streak, folders, decks)
 * and the 5 most recent AI study conversations.
 */
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;

    const [notesCount, foldersCount, decks, recentConvs, recentNotes, convDates] =
      await Promise.all([
        Note.countDocuments({ owner: userId }),
        Folder.countDocuments({ owner: userId }),
        FlashcardDeck.find({ userId })
          .select("cards.status cards.lastReviewedAt updatedAt")
          .lean(),
        Conversation.find({ owner: userId })
          .sort({ updatedAt: -1 })
          .limit(5)
          .populate("folder", "name")
          .select("title folder messageCount updatedAt messages")
          .lean(),
        Note.find({ owner: userId })
          .sort({ updatedAt: -1 })
          .limit(60)
          .select("updatedAt")
          .lean(),
        Conversation.find({ owner: userId })
          .sort({ updatedAt: -1 })
          .limit(60)
          .select("updatedAt")
          .lean()
      ]);

    let flashcardsTotal = 0;
    let flashcardsReviewed = 0;
    let flashcardsKnown = 0;
    const activityTimestamps = [];

    for (const deck of decks) {
      const cards = Array.isArray(deck.cards) ? deck.cards : [];
      flashcardsTotal += cards.length;
      for (const card of cards) {
        if (card.status === "known") {
          flashcardsReviewed++;
          flashcardsKnown++;
        } else if (card.status === "needs-practice") {
          flashcardsReviewed++;
        }
        if (card.lastReviewedAt) {
          activityTimestamps.push(card.lastReviewedAt);
        }
      }
      if (deck.updatedAt) activityTimestamps.push(deck.updatedAt);
    }

    for (const n of recentNotes) {
      if (n.updatedAt) activityTimestamps.push(n.updatedAt);
    }
    for (const c of convDates) {
      if (c.updatedAt) activityTimestamps.push(c.updatedAt);
    }

    const recentChats = recentConvs.map((conv) => ({
      id: conv._id.toString(),
      folderId: conv.folder && conv.folder._id ? conv.folder._id.toString() : conv.folder?.toString() || null,
      folderName: conv.folder && conv.folder.name ? conv.folder.name : "Study Folder",
      title: conv.title || "Untitled Chat",
      preview: buildChatPreview(conv.messages),
      messageCount: typeof conv.messageCount === "number" ? conv.messageCount : (conv.messages?.length || 0),
      updatedAt: conv.updatedAt
    }));

    return res.json({
      stats: {
        notesCount,
        foldersCount,
        decksCount: decks.length,
        flashcardsTotal,
        flashcardsReviewed,
        flashcardsKnown,
        streakDays: computeStudyStreakDays(activityTimestamps)
      },
      recentChats
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
