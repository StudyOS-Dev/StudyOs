const mongoose = require("mongoose");

const VALID_CARD_STATUSES = ["unreviewed", "known", "needs-practice"];
const VALID_COLOR_THEMES = ["cobalt", "coral", "emerald", "violet", "amber", "rose"];

const flashcardItemSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, "Flashcard question is required."],
      trim: true,
      maxlength: [2000, "Question cannot exceed 2,000 characters."]
    },
    answer: {
      type: String,
      required: [true, "Flashcard answer is required."],
      trim: true,
      maxlength: [4000, "Answer cannot exceed 4,000 characters."]
    },
    status: {
      type: String,
      enum: {
        values: VALID_CARD_STATUSES,
        message: "Card status must be 'unreviewed', 'known', or 'needs-practice'."
      },
      default: "unreviewed"
    },
    lastReviewedAt: {
      type: Date,
      default: null
    }
  },
  {
    _id: true,
    timestamps: false
  }
);

flashcardItemSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    ret.lastReviewedAt = ret.lastReviewedAt || null;
    delete ret._id;
    return ret;
  }
});

const flashcardDeckSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required."],
      index: true
    },
    title: {
      type: String,
      required: [true, "Deck title is required."],
      trim: true,
      maxlength: [160, "Deck title cannot exceed 160 characters."]
    },
    subject: {
      type: String,
      trim: true,
      default: "General",
      maxlength: [80, "Subject cannot exceed 80 characters."]
    },
    colorTheme: {
      type: String,
      enum: {
        values: VALID_COLOR_THEMES,
        message: "Invalid deck color theme."
      },
      default: "cobalt"
    },
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Folder",
      default: null,
      index: true
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
      index: true
    },
    conversationTitle: {
      type: String,
      trim: true,
      default: "",
      maxlength: [160, "Conversation title snapshot cannot exceed 160 characters."]
    },
    isSimulated: {
      type: Boolean,
      default: false
    },
    cards: {
      type: [flashcardItemSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

flashcardDeckSchema.index({ userId: 1, createdAt: -1 });
flashcardDeckSchema.index({ userId: 1, folderId: 1, createdAt: -1 });
flashcardDeckSchema.index({ userId: 1, conversationId: 1 });

flashcardDeckSchema.set("toJSON", {
  transform: (doc, ret) => {
    ret.id = ret._id ? ret._id.toString() : undefined;
    ret.folderId = ret.folderId ? ret.folderId.toString() : null;
    ret.conversationId = ret.conversationId ? ret.conversationId.toString() : null;
    ret.conversationTitle = ret.conversationTitle || "";
    ret.subject = ret.subject || "General";
    ret.colorTheme = ret.colorTheme || "cobalt";
    ret.isSimulated = Boolean(ret.isSimulated);

    const cards = Array.isArray(ret.cards)
      ? ret.cards.map((c) => {
          if (c && typeof c.toJSON === "function") {
            return c.toJSON();
          }
          if (c && c._id) {
            const clean = {
              id: c._id.toString(),
              question: c.question,
              answer: c.answer,
              status: c.status || "unreviewed",
              lastReviewedAt: c.lastReviewedAt || null
            };
            return clean;
          }
          return c;
        })
      : [];

    ret.cards = cards;

    let knownCount = 0;
    let needsPracticeCount = 0;
    let unreviewedCount = 0;
    for (const card of cards) {
      if (card.status === "known") knownCount++;
      else if (card.status === "needs-practice") needsPracticeCount++;
      else unreviewedCount++;
    }

    ret.cardCount = cards.length;
    ret.knownCount = knownCount;
    ret.needsPracticeCount = needsPracticeCount;
    ret.unreviewedCount = unreviewedCount;
    ret.progressPercent =
      cards.length > 0 ? Math.round((knownCount / cards.length) * 100) : 0;

    delete ret._id;
    delete ret.__v;
    delete ret.userId;
    return ret;
  }
});

const FlashcardDeck = mongoose.model("FlashcardDeck", flashcardDeckSchema);

module.exports = FlashcardDeck;
module.exports.VALID_CARD_STATUSES = VALID_CARD_STATUSES;
module.exports.VALID_COLOR_THEMES = VALID_COLOR_THEMES;
