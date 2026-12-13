const express = require("express");
const mongoose = require("mongoose");
const Note = require("../models/Note");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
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

function toCountMap(rows) {
  const map = new Map();
  for (const row of rows) {
    if (row._id) map.set(row._id.toString(), row.count || 0);
  }
  return map;
}

/**
 * GET /api/dashboard
 * Returns real user statistics, recently viewed folders, recent flashcards, recent notes,
 * recent AI study conversations, and lightweight search items for the knowledge base bar.
 */
router.get("/", async (req, res, next) => {
  try {
    const userId = req.session.user.id;
    const ownerObjectId = new mongoose.Types.ObjectId(userId);

    const [
      allFolders,
      noteCountsAgg,
      resourceCountsAgg,
      chatCountsAgg,
      decks,
      recentConvs,
      recentNotesDocs
    ] = await Promise.all([
      Folder.find({ owner: userId }).sort({ lastAccessedAt: -1, updatedAt: -1 }).lean(),
      Note.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ]),
      Resource.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ]),
      Conversation.aggregate([
        { $match: { owner: ownerObjectId, folder: { $ne: null } } },
        { $group: { _id: "$folder", count: { $sum: 1 } } }
      ]),
      FlashcardDeck.find({ userId })
        .sort({ updatedAt: -1, createdAt: -1 })
        .select("title subject colorTheme folderId cards.status cards.lastReviewedAt updatedAt createdAt")
        .lean(),
      Conversation.find({ owner: userId })
        .sort({ updatedAt: -1 })
        .limit(20)
        .populate("folder", "name")
        .select("title folder messageCount updatedAt messages")
        .lean(),
      Note.find({ owner: userId })
        .sort({ updatedAt: -1 })
        .limit(30)
        .select("_id title folder preview wordCount updatedAt")
        .lean()
    ]);

    const noteCountMap = toCountMap(noteCountsAgg);
    const resourceCountMap = toCountMap(resourceCountsAgg);
    const chatCountMap = toCountMap(chatCountsAgg);
    const folderNameMap = new Map(allFolders.map((f) => [f._id.toString(), f.name]));

    const notesCount = await Note.countDocuments({ owner: userId });

    const enrichedFolders = allFolders.map((f) => {
      const id = f._id.toString();
      const noteCount = noteCountMap.get(id) || 0;
      const resourceCount = resourceCountMap.get(id) || 0;
      const chatCount = chatCountMap.get(id) || 0;
      return {
        id,
        name: f.name,
        lastAccessedAt: f.lastAccessedAt || f.updatedAt || f.createdAt,
        updatedAt: f.updatedAt,
        createdAt: f.createdAt,
        noteCount,
        resourceCount,
        chatCount,
        itemCount: noteCount + resourceCount + chatCount
      };
    });

    const recentFolders = enrichedFolders.slice(0, 4);

    let flashcardsTotal = 0;
    let flashcardsReviewed = 0;
    let flashcardsKnown = 0;
    let flashcardsNeedsPractice = 0;
    const activityTimestamps = [];

    const serializedDecks = decks.map((deck) => {
      const cards = Array.isArray(deck.cards) ? deck.cards : [];
      let deckKnown = 0;
      let deckNeedsPractice = 0;

      for (const card of cards) {
        if (card.status === "known") {
          deckKnown++;
          flashcardsKnown++;
          flashcardsReviewed++;
        } else if (card.status === "needs-practice") {
          deckNeedsPractice++;
          flashcardsNeedsPractice++;
          flashcardsReviewed++;
        }
        if (card.lastReviewedAt) {
          activityTimestamps.push(card.lastReviewedAt);
        }
      }

      flashcardsTotal += cards.length;
      if (deck.updatedAt) activityTimestamps.push(deck.updatedAt);

      const folderIdStr = deck.folderId ? deck.folderId.toString() : null;
      return {
        id: deck._id.toString(),
        title: deck.title,
        subject: deck.subject || "General",
        colorTheme: deck.colorTheme || "cobalt",
        folderId: folderIdStr,
        folderName: folderIdStr ? folderNameMap.get(folderIdStr) || null : null,
        cardCount: cards.length,
        knownCount: deckKnown,
        needsPracticeCount: deckNeedsPractice,
        progressPercent: cards.length > 0 ? Math.round((deckKnown / cards.length) * 100) : 0,
        updatedAt: deck.updatedAt || deck.createdAt,
        createdAt: deck.createdAt
      };
    });

    for (const n of recentNotesDocs) {
      if (n.updatedAt) activityTimestamps.push(n.updatedAt);
    }
    for (const c of recentConvs) {
      if (c.updatedAt) activityTimestamps.push(c.updatedAt);
    }

    const mappedChats = recentConvs.map((conv) => ({
      id: conv._id.toString(),
      folderId:
        conv.folder && conv.folder._id
          ? conv.folder._id.toString()
          : conv.folder?.toString() || null,
      folderName: conv.folder && conv.folder.name ? conv.folder.name : "Study Folder",
      title: conv.title || "Untitled Chat",
      preview: buildChatPreview(conv.messages),
      messageCount:
        typeof conv.messageCount === "number" ? conv.messageCount : conv.messages?.length || 0,
      updatedAt: conv.updatedAt
    }));

    const mappedNotes = recentNotesDocs.map((n) => {
      const fId = n.folder ? n.folder.toString() : null;
      return {
        id: n._id.toString(),
        title: n.title || "Untitled Note",
        preview: typeof n.preview === "string" ? n.preview : "",
        wordCount: typeof n.wordCount === "number" ? n.wordCount : 0,
        folderId: fId,
        folderName: fId ? folderNameMap.get(fId) || null : null,
        updatedAt: n.updatedAt
      };
    });

    return res.json({
      stats: {
        notesCount,
        foldersCount: allFolders.length,
        decksCount: decks.length,
        flashcardsTotal,
        flashcardsReviewed,
        flashcardsKnown,
        flashcardsNeedsPractice,
        streakDays: computeStudyStreakDays(activityTimestamps)
      },
      recentFolders,
      recentFlashcards: serializedDecks.slice(0, 4),
      recentNotes: mappedNotes.slice(0, 3),
      recentChats: mappedChats.slice(0, 4),
      searchCatalog: {
        folders: enrichedFolders.slice(0, 40),
        flashcards: serializedDecks.slice(0, 40),
        notes: mappedNotes.slice(0, 40),
        chats: mappedChats.slice(0, 20)
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
