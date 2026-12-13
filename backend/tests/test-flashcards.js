/**
 * StudyOS - Flashcards Backend Test Suite
 *
 * Verifies:
 * 1. Authentication guards across all Flashcard endpoints (HTTP 401 when unauthenticated).
 * 2. Malformed ObjectId handling (HTTP 400).
 * 3. Validation helpers (title, subject, cards array, review status).
 * 4. FlashcardDeck schema & clean toJSON serialization + computed progress metrics.
 * 5. Flashcard generator service (topic/count parsing, chat context synthesis).
 * 6. Live DB Integration & Cross-User Isolation (when MONGODB_TEST_URI is configured).
 */

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";
const mongoose = require("mongoose");
const FlashcardDeck = require("../models/FlashcardDeck");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const flashcardRoutes = require("../routes/flashcards");
const { generateFlashcardDeckPayload, extractRequestedCount } = require("../services/flashcardGenerator");

function dispatch(router, { method = "GET", url = "/", body = {}, params = {}, query = {}, session = undefined, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url,
      path: url.split("?")[0],
      body,
      params,
      query,
      session,
      headers: { ...headers },
      get: (header) => headers[header.toLowerCase()]
    };

    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.body = JSON.parse(JSON.stringify(data));
        resolve({ status: this.statusCode, body: this.body, headers: this.headers });
        return this;
      },
      send(data) {
        this.body = data;
        resolve({ status: this.statusCode, body: this.body, headers: this.headers });
        return this;
      },
      setHeader(k, v) {
        this.headers[k.toLowerCase()] = v;
      },
      on() {
        return this;
      },
      off() {
        return this;
      },
      removeListener() {
        return this;
      }
    };

    const next = (err) => {
      if (err) return reject(err);
      resolve({ status: res.statusCode, body: res.body, headers: res.headers });
    };

    try {
      router(req, res, next);
    } catch (err) {
      reject(err);
    }
  });
}

async function runTestSuite() {
  console.log("==================================================");
  console.log("     🗂️  StudyOS Flashcards Backend Test Suite     ");
  console.log("==================================================");

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, message) {
    totalTests++;
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passedTests++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  const validDeckId = new mongoose.Types.ObjectId().toString();
  const validCardId = new mongoose.Types.ObjectId().toString();
  const userA = { id: new mongoose.Types.ObjectId().toString(), email: "a@studyos.local" };
  const userB = { id: new mongoose.Types.ObjectId().toString(), email: "b@studyos.local" };
  const sessionA = { user: userA };
  const sessionB = { user: userB };

  // ----------------------------------------------------
  // SECTION 1: Authentication Guards (HTTP 401)
  // ----------------------------------------------------
  console.log("\n[Section 1] Verifying Flashcard Authentication Guards...");

  const unauthGetAll = await dispatch(flashcardRoutes, { method: "GET", url: "/", session: undefined });
  assert(unauthGetAll.status === 401, "GET /api/flashcards unauthenticated returns HTTP 401");

  const unauthCreate = await dispatch(flashcardRoutes, { method: "POST", url: "/", body: {}, session: undefined });
  assert(unauthCreate.status === 401, "POST /api/flashcards unauthenticated returns HTTP 401");

  const unauthGen = await dispatch(flashcardRoutes, { method: "POST", url: "/generate", body: {}, session: undefined });
  assert(unauthGen.status === 401, "POST /api/flashcards/generate unauthenticated returns HTTP 401");

  const unauthGetOne = await dispatch(flashcardRoutes, { method: "GET", url: `/${validDeckId}`, params: { id: validDeckId }, session: undefined });
  assert(unauthGetOne.status === 401, "GET /api/flashcards/:id unauthenticated returns HTTP 401");

  const unauthPut = await dispatch(flashcardRoutes, { method: "PUT", url: `/${validDeckId}`, params: { id: validDeckId }, session: undefined });
  assert(unauthPut.status === 401, "PUT /api/flashcards/:id unauthenticated returns HTTP 401");

  const unauthDelete = await dispatch(flashcardRoutes, { method: "DELETE", url: `/${validDeckId}`, params: { id: validDeckId }, session: undefined });
  assert(unauthDelete.status === 401, "DELETE /api/flashcards/:id unauthenticated returns HTTP 401");

  const unauthReview = await dispatch(flashcardRoutes, {
    method: "PATCH",
    url: `/${validDeckId}/cards/${validCardId}/review`,
    params: { id: validDeckId, cardId: validCardId },
    session: undefined
  });
  assert(unauthReview.status === 401, "PATCH /api/flashcards/:id/cards/:cardId/review unauthenticated returns HTTP 401");

  // ----------------------------------------------------
  // SECTION 2: Malformed ObjectId & Input Validation (HTTP 400)
  // ----------------------------------------------------
  console.log("\n[Section 2] Verifying Validation & Malformed IDs...");

  const badGet = await dispatch(flashcardRoutes, { method: "GET", url: "/bad-id", params: { id: "bad-id" }, session: sessionA });
  assert(badGet.status === 400, "GET /api/flashcards/bad-id returns HTTP 400");

  const badPut = await dispatch(flashcardRoutes, { method: "PUT", url: "/bad-id", params: { id: "bad-id" }, session: sessionA });
  assert(badPut.status === 400, "PUT /api/flashcards/bad-id returns HTTP 400");

  const badDel = await dispatch(flashcardRoutes, { method: "DELETE", url: "/bad-id", params: { id: "bad-id" }, session: sessionA });
  assert(badDel.status === 400, "DELETE /api/flashcards/bad-id returns HTTP 400");

  const badReviewStatus = await dispatch(flashcardRoutes, {
    method: "PATCH",
    url: `/${validDeckId}/cards/${validCardId}/review`,
    params: { id: validDeckId, cardId: validCardId },
    body: { status: "mastered" },
    session: sessionA
  });
  assert(badReviewStatus.status === 400, "PATCH review with invalid status returns HTTP 400");

  const emptyPost = await dispatch(flashcardRoutes, {
    method: "POST",
    url: "/",
    body: { title: "   ", cards: [] },
    session: sessionA
  });
  assert(emptyPost.status === 400, "POST /api/flashcards with empty title returns HTTP 400");

  const emptyCardsPost = await dispatch(flashcardRoutes, {
    method: "POST",
    url: "/",
    body: { title: "Valid Deck", cards: [] },
    session: sessionA
  });
  assert(emptyCardsPost.status === 400, "POST /api/flashcards with 0 cards returns HTTP 400");

  const emptyGenerate = await dispatch(flashcardRoutes, {
    method: "POST",
    url: "/generate",
    body: {},
    session: sessionA
  });
  assert(emptyGenerate.status === 400, "POST /api/flashcards/generate without inputs returns HTTP 400");

  // ----------------------------------------------------
  // SECTION 3: Schema Serialization & Generator Service
  // ----------------------------------------------------
  console.log("\n[Section 3] Verifying Schema & Flashcard Generator Service...");

  const sampleDoc = new FlashcardDeck({
    userId: userA.id,
    title: "Binary Trees",
    subject: "DSA",
    colorTheme: "cobalt",
    cards: [
      { question: "Q1", answer: "A1", status: "known", lastReviewedAt: new Date() },
      { question: "Q2", answer: "A2", status: "needs-practice", lastReviewedAt: new Date() },
      { question: "Q3", answer: "A3", status: "unreviewed" },
      { question: "Q4", answer: "A4", status: "known", lastReviewedAt: new Date() }
    ]
  });
  const json = sampleDoc.toJSON();
  assert(typeof json.id === "string" && json.id.length === 24, "Serialized deck has string id");
  assert(json.userId === undefined, "Serialized deck omits internal userId");
  assert(json.cardCount === 4, "Computed cardCount is 4");
  assert(json.knownCount === 2, "Computed knownCount is 2");
  assert(json.needsPracticeCount === 1, "Computed needsPracticeCount is 1");
  assert(json.progressPercent === 50, "Computed progressPercent is 50%");

  assert(extractRequestedCount("Create 20 flashcards from Binary Trees") === 20, "Parses count 20 from prompt");
  assert(extractRequestedCount("Make 500 flashcards") === 30, "Clamps requested count to max 30");

  const generatedBinary = await generateFlashcardDeckPayload({
    prompt: "Create 20 flashcards from everything we discussed about Binary Trees.",
    folderName: "DSA",
    conversationMessages: [
      { role: "user", content: "Explain Binary Trees and BST traversals." },
      { role: "assistant", content: "**BST Property:** Left subtree keys are smaller and right subtree keys are larger." }
    ]
  });
  assert(generatedBinary.cards.length === 20, "Generator produces 20 cards for Binary Trees prompt");
  assert(generatedBinary.subject === "DSA", "Generator infers DSA subject");

  // ----------------------------------------------------
  // SECTION 4: Live DB Integration (when MONGODB_TEST_URI is set)
  // ----------------------------------------------------
  const testMongoUri = process.env.MONGODB_TEST_URI;
  if (!testMongoUri) {
    console.log("\n[Section 4] Skipping live DB tests (MONGODB_TEST_URI not configured).");
  } else {
    console.log("\n[Section 4] Running Live DB & Ownership Isolation Tests...");
    await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 5000 });
    try {
      const folderA = await Folder.create({ name: "DSA", owner: userA.id });
      const convA = await Conversation.create({
        title: "Binary Trees Chat",
        folder: folderA._id,
        owner: userA.id,
        messages: [
          { role: "user", content: "Let's study Binary Trees." },
          { role: "assistant", content: "**Inorder Traversal:** Visits Left, Root, Right." }
        ],
        messageCount: 2
      });

      // User A creates a manual deck
      const createRes = await dispatch(flashcardRoutes, {
        method: "POST",
        url: "/",
        body: {
          title: "DBMS Normalization",
          subject: "DBMS",
          colorTheme: "emerald",
          cards: [
            { question: "What is 1NF?", answer: "Atomic values only." },
            { question: "What is 3NF?", answer: "No transitive dependencies." }
          ]
        },
        session: sessionA
      });
      assert(createRes.status === 201, "User A manual deck creation returns 201");
      const manualDeckId = createRes.body.id;

      // User A generates a deck from conversation
      const genRes = await dispatch(flashcardRoutes, {
        method: "POST",
        url: "/generate",
        body: {
          conversationId: convA._id.toString(),
          prompt: "Create 12 flashcards about Binary Trees"
        },
        session: sessionA
      });
      assert(genRes.status === 201, "Chat flashcard generation returns 201");
      assert(genRes.body.conversationId === convA._id.toString(), "Generated deck retains source conversationId");
      assert(genRes.body.cards.length === 12, "Generated deck contains 12 cards");
      const genDeckId = genRes.body.id;

      // User A reviews a card
      const firstCardId = genRes.body.cards[0].id;
      const revRes = await dispatch(flashcardRoutes, {
        method: "PATCH",
        url: `/${genDeckId}/cards/${firstCardId}/review`,
        params: { id: genDeckId, cardId: firstCardId },
        body: { status: "known" },
        session: sessionA
      });
      assert(revRes.status === 200, "Card review update returns 200");
      assert(revRes.body.deck.knownCount === 1, "Updated deck knownCount is 1");

      // Cross-user isolation: User B cannot read, update, review, or delete User A's deck
      const bGet = await dispatch(flashcardRoutes, {
        method: "GET",
        url: `/${manualDeckId}`,
        params: { id: manualDeckId },
        session: sessionB
      });
      assert(bGet.status === 404, "User B cannot access User A's deck (404)");

      const bDel = await dispatch(flashcardRoutes, {
        method: "DELETE",
        url: `/${manualDeckId}`,
        params: { id: manualDeckId },
        session: sessionB
      });
      assert(bDel.status === 404, "User B cannot delete User A's deck (404)");

      const bList = await dispatch(flashcardRoutes, { method: "GET", url: "/", session: sessionB });
      assert(bList.status === 200 && bList.body.decks.length === 0, "User B library does not show User A's decks");

      // Delete deck does not delete conversation or folder
      const aDel = await dispatch(flashcardRoutes, {
        method: "DELETE",
        url: `/${genDeckId}`,
        params: { id: genDeckId },
        session: sessionA
      });
      assert(aDel.status === 200, "User A can delete own deck");
      const convStillExists = await Conversation.findById(convA._id);
      assert(convStillExists !== null, "Deleting generated deck preserves source conversation");

      // Cleanup
      await FlashcardDeck.deleteMany({ _id: { $in: [manualDeckId, genDeckId] } });
      await Conversation.deleteOne({ _id: convA._id });
      await Folder.deleteOne({ _id: folderA._id });
    } finally {
      await mongoose.disconnect();
    }
  }

  console.log("\n==================================================");
  console.log(`   TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY! `);
  console.log("==================================================\n");
}

runTestSuite().catch((err) => {
  console.error("\n❌ Unhandled Test Suite Failure:", err);
  process.exit(1);
});
