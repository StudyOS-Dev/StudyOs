/**
 * StudyOS - Notes Backend Test Suite
 *
 * Verifies:
 * 1. Authentication guards across all Notes endpoints (HTTP 401 on unauthenticated requests).
 * 2. Malformed ID and payload validation (HTTP 400 on invalid formats, lengths, and non-array migration).
 * 3. Model schema, validation, compound indexes, and clean toJSON serialization.
 * 4. Live Database Integration & Cross-User Ownership Isolation (when MONGODB_TEST_URI is available):
 *    - Unfiled and filed note creation
 *    - Custom and stable note ID preservation
 *    - Duplicate ID conflict prevention
 *    - Listing notes (all, folder-filtered, unfiled-filtered)
 *    - Single note retrieval by string ID
 *    - Rich HTML and Base64 image preservation
 *    - Note updates (title, content, folder moving)
 *    - Cross-user ownership isolation (User B cannot read, update, or delete User A's notes)
 *    - Cross-folder authorization (cannot create or move notes to another user's folders)
 *    - Note deletion
 *    - Idempotent migration from localStorage structure:
 *      * Preserves note IDs, titles, content, and timestamps
 *      * Falls back to unfiled if folder is missing or invalid (zero data loss)
 *      * Duplicate prevention: re-running migration imports 0 duplicates
 *    - Chat attachment compatibility verification
 *    - Complete test document cleanup
 */

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";

const mongoose = require("mongoose");
const Note = require("../models/Note");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const noteRoutes = require("../routes/notes");

/**
 * In-memory router dispatch helper for testing routes without external sockets.
 */
function dispatch(router, { method = "GET", url = "/", body = {}, params = {}, session = undefined, headers = {} }) {
  return new Promise((resolve, reject) => {
    let normalizedUrl = url;
    if (normalizedUrl.startsWith("/api/notes")) {
      normalizedUrl = normalizedUrl.slice("/api/notes".length) || "/";
    }

    const [pathOnly, queryString] = normalizedUrl.split("?");
    const query = {};
    if (queryString) {
      const searchParams = new URLSearchParams(queryString);
      for (const [k, v] of searchParams.entries()) {
        query[k] = v;
      }
    }

    const req = {
      method: method.toUpperCase(),
      url: normalizedUrl,
      originalUrl: url,
      path: pathOnly,
      query,
      body,
      params,
      session,
      headers: { ...headers },
      get: (header) => {
        const lower = header.toLowerCase();
        if (lower === "content-type") return headers["content-type"] || "application/json";
        return headers[lower];
      }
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
      set(k, v) {
        if (typeof k === "object") {
          for (const key of Object.keys(k)) {
            this.headers[key.toLowerCase()] = k[key];
          }
        } else {
          this.headers[k.toLowerCase()] = v;
        }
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
  console.log("       ✍️ StudyOS Notes Backend Test Suite        ");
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

  const validFolderId = new mongoose.Types.ObjectId().toString();
  const validNoteId = "note_test_" + Date.now();
  const mockUser = { id: new mongoose.Types.ObjectId().toString(), email: "student@studyos.local" };
  const mockSession = { user: mockUser };

  console.log("\n--- PART 1: Authentication Guard Tests (HTTP 401) ---");

  // 1. GET /api/notes unauthenticated
  const getNotesUnauth = await dispatch(noteRoutes, {
    method: "GET",
    url: "/",
    session: undefined
  });
  assert(getNotesUnauth.status === 401, "GET /api/notes unauthenticated returns HTTP 401");
  assert(getNotesUnauth.body.message === "Authentication required.", "Returns exact authentication required message");

  // 2. GET /api/notes/:id unauthenticated
  const getNoteUnauth = await dispatch(noteRoutes, {
    method: "GET",
    url: `/${validNoteId}`,
    params: { id: validNoteId },
    session: undefined
  });
  assert(getNoteUnauth.status === 401, "GET /api/notes/:id unauthenticated returns HTTP 401");

  // 3. POST /api/notes unauthenticated
  const postNoteUnauth = await dispatch(noteRoutes, {
    method: "POST",
    url: "/",
    body: { title: "Test Note" },
    session: undefined
  });
  assert(postNoteUnauth.status === 401, "POST /api/notes unauthenticated returns HTTP 401");

  // 4. PATCH /api/notes/:id unauthenticated
  const patchNoteUnauth = await dispatch(noteRoutes, {
    method: "PATCH",
    url: `/${validNoteId}`,
    params: { id: validNoteId },
    body: { title: "Updated Note" },
    session: undefined
  });
  assert(patchNoteUnauth.status === 401, "PATCH /api/notes/:id unauthenticated returns HTTP 401");

  // 5. DELETE /api/notes/:id unauthenticated
  const deleteNoteUnauth = await dispatch(noteRoutes, {
    method: "DELETE",
    url: `/${validNoteId}`,
    params: { id: validNoteId },
    session: undefined
  });
  assert(deleteNoteUnauth.status === 401, "DELETE /api/notes/:id unauthenticated returns HTTP 401");

  // 6. POST /api/notes/migrate unauthenticated
  const migrateUnauth = await dispatch(noteRoutes, {
    method: "POST",
    url: "/migrate",
    body: { notes: [] },
    session: undefined
  });
  assert(migrateUnauth.status === 401, "POST /api/notes/migrate unauthenticated returns HTTP 401");

  console.log("\n--- PART 2: Input Validation & Error Handling (HTTP 400) ---");

  // 7. Malformed Note ID in GET /api/notes/:id
  const malformedGetNote = await dispatch(noteRoutes, {
    method: "GET",
    url: "/invalid$$id!!",
    params: { id: "invalid$$id!!" },
    session: mockSession
  });
  assert(malformedGetNote.status === 400, "Malformed note string ID in GET returns HTTP 400");
  assert(malformedGetNote.body.message === "Invalid note ID format.", "Reports invalid note ID format");

  // 8. Malformed Note ID in PATCH /api/notes/:id
  const malformedPatchNote = await dispatch(noteRoutes, {
    method: "PATCH",
    url: "/invalid$$id!!",
    params: { id: "invalid$$id!!" },
    body: { title: "New Title" },
    session: mockSession
  });
  assert(malformedPatchNote.status === 400, "Malformed note string ID in PATCH returns HTTP 400");

  // 9. Malformed Note ID in DELETE /api/notes/:id
  const malformedDeleteNote = await dispatch(noteRoutes, {
    method: "DELETE",
    url: "/invalid$$id!!",
    params: { id: "invalid$$id!!" },
    session: mockSession
  });
  assert(malformedDeleteNote.status === 400, "Malformed note string ID in DELETE returns HTTP 400");

  // 10. Title overlong (> 200 characters) in POST /api/notes
  const overlongTitlePost = await dispatch(noteRoutes, {
    method: "POST",
    url: "/",
    body: { title: "A".repeat(201) },
    session: mockSession
  });
  assert(overlongTitlePost.status === 400, "Overlong title (> 200 chars) returns HTTP 400");
  assert(overlongTitlePost.body.message.includes("cannot exceed 200 characters"), "Specifies 200-char maximum title limit");

  // 11. Non-string title in POST /api/notes
  const nonStringTitlePost = await dispatch(noteRoutes, {
    method: "POST",
    url: "/",
    body: { title: 12345 },
    session: mockSession
  });
  assert(nonStringTitlePost.status === 400, "Non-string title returns HTTP 400");

  // 12. Non-string content in POST /api/notes
  const nonStringContentPost = await dispatch(noteRoutes, {
    method: "POST",
    url: "/",
    body: { title: "Valid Title", content: { complex: "object" } },
    session: mockSession
  });
  assert(nonStringContentPost.status === 400, "Non-string content returns HTTP 400");

  // 13. Invalid folderId format in POST /api/notes
  const invalidFolderIdPost = await dispatch(noteRoutes, {
    method: "POST",
    url: "/",
    body: { title: "Valid Title", folderId: "not-a-valid-object-id" },
    session: mockSession
  });
  assert(invalidFolderIdPost.status === 400, "Invalid folder ID format in POST returns HTTP 400");

  // 14. Invalid folderId format in GET /api/notes?folderId=...
  const invalidFolderIdGet = await dispatch(noteRoutes, {
    method: "GET",
    url: "/?folderId=not-a-valid-object-id",
    session: mockSession
  });
  assert(invalidFolderIdGet.status === 400, "Invalid folder ID format in query string returns HTTP 400");

  // 15. Non-array payload in POST /api/notes/migrate
  const nonArrayMigrate = await dispatch(noteRoutes, {
    method: "POST",
    url: "/migrate",
    body: { notes: "not-an-array" },
    session: mockSession
  });
  assert(nonArrayMigrate.status === 400, "Non-array notes in migration payload returns HTTP 400");

  console.log("\n--- PART 3: Model Schema, Indexes & Clean Serialization ---");

  // 16. Verify Note model structure & compound indexes
  const schemaIndexes = Note.schema.indexes();
  const hasOwnerFolderIndex = schemaIndexes.some(
    ([idx]) => idx.owner === 1 && idx.folder === 1 && idx.updatedAt === -1
  );
  const hasOwnerUpdatedIndex = schemaIndexes.some(
    ([idx]) => idx.owner === 1 && idx.updatedAt === -1
  );
  assert(hasOwnerFolderIndex, "Note model has compound index { owner: 1, folder: 1, updatedAt: -1 }");
  assert(hasOwnerUpdatedIndex, "Note model has compound index { owner: 1, updatedAt: -1 }");

  // 17. Verify clean toJSON serialization
  const sampleOwnerId = new mongoose.Types.ObjectId();
  const sampleFolderId = new mongoose.Types.ObjectId();
  const testDoc = new Note({
    _id: "note_sample_123",
    title: "Serialization Sample",
    content: "<p>Sample content</p>",
    folder: sampleFolderId,
    owner: sampleOwnerId
  });

  const serialized = testDoc.toJSON();
  assert(serialized.id === "note_sample_123", "Serialized Note has id matching string _id");
  assert(serialized.folderId === sampleFolderId.toString(), "Serialized Note maps folder to folderId string");
  assert(serialized._id === undefined, "Serialized Note omits internal _id");
  assert(serialized.__v === undefined, "Serialized Note omits internal __v");
  assert(serialized.owner === undefined, "Serialized Note omits internal owner");
  assert(serialized.folder === undefined, "Serialized Note omits internal folder object");

  // Check unfiled serialization
  const unfiledDoc = new Note({
    _id: "note_unfiled_123",
    title: "Unfiled Note",
    content: "<p>Unfiled</p>",
    folder: null,
    owner: sampleOwnerId
  });
  const unfiledSerialized = unfiledDoc.toJSON();
  assert(unfiledSerialized.folderId === null, "Unfiled serialized note has folderId: null");

  console.log("\n--- PART 4: Live MongoDB Integration & Security Isolation ---");

  const testDbUri = process.env.MONGODB_TEST_URI;
  if (!testDbUri) {
    console.warn("⚠️  Skipping live database integration tests: MONGODB_TEST_URI not set.");
  } else {
    console.log("Connecting to isolated test database...");
    await mongoose.connect(testDbUri, { serverSelectionTimeoutMS: 5000 });
    console.log("Connected to test database successfully.");

    // Create two test users
    const userA = { id: new mongoose.Types.ObjectId().toString(), email: "user_a@studyos.local" };
    const userB = { id: new mongoose.Types.ObjectId().toString(), email: "user_b@studyos.local" };
    const sessionA = { user: userA };
    const sessionB = { user: userB };

    // Create folders for User A and User B
    const folderA = await Folder.create({ name: "User A Folder", owner: userA.id });
    const folderB = await Folder.create({ name: "User B Folder", owner: userB.id });
    assert(folderA._id && folderB._id, "Test folders created for User A and User B");

    let createdNoteA1Id = null;
    let createdNoteA2Id = null;
    let customNoteId = "note_custom_" + Date.now();

    try {
      // 18. Create unfiled note for User A
      const createUnfiledRes = await dispatch(noteRoutes, {
        method: "POST",
        url: "/",
        body: { title: "Unfiled Note A", content: "<p>Hello world</p>" },
        session: sessionA
      });
      assert(createUnfiledRes.status === 201, "User A creates unfiled note (HTTP 201)");
      assert(createUnfiledRes.body.id && createUnfiledRes.body.id.startsWith("note_"), "Auto-generated note ID starts with 'note_'");
      assert(createUnfiledRes.body.title === "Unfiled Note A", "Note title saved correctly");
      assert(createUnfiledRes.body.folderId === null, "Unfiled note has folderId: null");
      createdNoteA1Id = createUnfiledRes.body.id;

      // 19. Create filed note inside User A's folder
      const createFiledRes = await dispatch(noteRoutes, {
        method: "POST",
        url: "/",
        body: {
          title: "Biology Lecture Notes",
          content: "<h2>Photosynthesis</h2><p>Light-dependent reactions...</p>",
          folderId: folderA._id.toString()
        },
        session: sessionA
      });
      assert(createFiledRes.status === 201, "User A creates note in their folder (HTTP 201)");
      assert(createFiledRes.body.folderId === folderA._id.toString(), "Note folderId matches folder A");
      createdNoteA2Id = createFiledRes.body.id;

      // 20. Security guard: User A attempts to create a note in User B's folder
      const crossFolderCreateRes = await dispatch(noteRoutes, {
        method: "POST",
        url: "/",
        body: { title: "Hacked Note", folderId: folderB._id.toString() },
        session: sessionA
      });
      assert(crossFolderCreateRes.status === 404, "User A cannot create note inside User B's folder (HTTP 404)");

      // 21. Create note with custom stable ID
      const createCustomRes = await dispatch(noteRoutes, {
        method: "POST",
        url: "/",
        body: { id: customNoteId, title: "Custom ID Note", content: "<p>Custom content</p>" },
        session: sessionA
      });
      assert(createCustomRes.status === 201, "Create note with custom ID returns HTTP 201");
      assert(createCustomRes.body.id === customNoteId, "Preserved exact custom string ID");

      // 22. Prevent duplicate ID conflict
      const duplicateCustomRes = await dispatch(noteRoutes, {
        method: "POST",
        url: "/",
        body: { id: customNoteId, title: "Duplicate Attempt" },
        session: sessionA
      });
      assert(duplicateCustomRes.status === 409, "Creating note with already existing ID returns HTTP 409 Conflict");

      // 23. List all notes for User A
      const listAllRes = await dispatch(noteRoutes, {
        method: "GET",
        url: "/",
        session: sessionA
      });
      assert(listAllRes.status === 200, "User A lists all notes (HTTP 200)");
      assert(Array.isArray(listAllRes.body.notes), "Response contains notes array");
      assert(listAllRes.body.notes.length >= 3, "Contains at least the 3 created notes");

      // 24. List notes filtered by folder
      const listFolderRes = await dispatch(noteRoutes, {
        method: "GET",
        url: `/?folderId=${folderA._id.toString()}`,
        session: sessionA
      });
      assert(listFolderRes.status === 200, "List notes filtered by folderId returns HTTP 200");
      assert(listFolderRes.body.notes.length === 1, "Only returns notes belonging to folder A");
      assert(listFolderRes.body.notes[0].id === createdNoteA2Id, "Returned note matches folder note ID");

      // 25. List unfiled notes
      const listUnfiledRes = await dispatch(noteRoutes, {
        method: "GET",
        url: "/?folderId=unfiled",
        session: sessionA
      });
      assert(listUnfiledRes.status === 200, "List notes filtered by folderId=unfiled returns HTTP 200");
      assert(listUnfiledRes.body.notes.every((n) => n.folderId === null), "All returned notes have folderId === null");

      // 26. Multi-tenant isolation: User B lists notes
      const listUserBRes = await dispatch(noteRoutes, {
        method: "GET",
        url: "/",
        session: sessionB
      });
      assert(listUserBRes.status === 200, "User B lists notes (HTTP 200)");
      assert(listUserBRes.body.notes.length === 0, "User B cannot see any of User A's notes (isolated)");

      // 27. Single note retrieval by ID
      const getSingleRes = await dispatch(noteRoutes, {
        method: "GET",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        session: sessionA
      });
      assert(getSingleRes.status === 200, "User A retrieves note by ID (HTTP 200)");
      assert(getSingleRes.body.id === createdNoteA1Id, "Retrieved note ID matches requested note");

      // 28. Single note isolation: User B cannot retrieve User A's note
      const getSingleCrossRes = await dispatch(noteRoutes, {
        method: "GET",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        session: sessionB
      });
      assert(getSingleCrossRes.status === 404, "User B cannot retrieve User A's note (HTTP 404)");

      // 29. Update note content with Rich HTML and Base64 pasted image
      const base64SampleImage = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      const richContentWithImage = `<h3>Rich Heading</h3><p>Paragraph text</p><img class="styled-note-img" src="${base64SampleImage}" alt="diagram" />`;

      const patchRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: {
          title: "Updated Note with Image",
          content: richContentWithImage
        },
        session: sessionA
      });
      assert(patchRes.status === 200, "User A updates note with rich HTML and Base64 image (HTTP 200)");
      assert(patchRes.body.title === "Updated Note with Image", "Updated title matches");
      assert(patchRes.body.content.includes(base64SampleImage), "Embedded Base64 image preserved identically without corruption");

      // 29b. Rapid successive PATCH requests simulating continuous typing and debounced autosaves
      const typingUpdates = [
        { title: "Typing Note Step 1", content: "<p>User starts typing...</p>" },
        { title: "Typing Note Step 2", content: "<p>User continues typing second sentence...</p>" },
        { title: "Final Saved Note", content: "<h2>Study Guide</h2><p>Complete edited content with <strong>bold</strong> styling.</p>" }
      ];

      for (const update of typingUpdates) {
        const rapidPatchRes = await dispatch(noteRoutes, {
          method: "PATCH",
          url: `/${createdNoteA1Id}`,
          params: { id: createdNoteA1Id },
          body: update,
          session: sessionA
        });
        assert(rapidPatchRes.status === 200, `Rapid PATCH update "${update.title}" persists successfully (HTTP 200)`);
        assert(rapidPatchRes.body.title === update.title, `Returned title reflects "${update.title}"`);
        assert(rapidPatchRes.body.content === update.content, "Returned content reflects exact typed HTML");
      }

      // 29c. Fresh database query verifies content survival across browser refresh / re-fetch
      const freshVerificationRes = await dispatch(noteRoutes, {
        method: "GET",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        session: sessionA
      });
      assert(freshVerificationRes.status === 200, "Fresh GET query returns HTTP 200");
      assert(freshVerificationRes.body.title === "Final Saved Note", "Fresh query confirms latest title survived");
      assert(freshVerificationRes.body.content === "<h2>Study Guide</h2><p>Complete edited content with <strong>bold</strong> styling.</p>", "Fresh query confirms latest edited content survived in MongoDB");

      // 29d. Empty title defaults to 'Untitled Note'
      const emptyTitlePatchRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { title: "   " },
        session: sessionA
      });
      assert(emptyTitlePatchRes.status === 200, "Whitespace title patch succeeds (HTTP 200)");
      assert(emptyTitlePatchRes.body.title === "Untitled Note", "Whitespace title safely falls back to 'Untitled Note'");

      // Restore title for remaining tests
      await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { title: "Updated Note with Image" },
        session: sessionA
      });

      // 30. Move note between folders
      const moveNoteRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { folderId: folderA._id.toString() },
        session: sessionA
      });
      assert(moveNoteRes.status === 200, "Move note to folder returns HTTP 200");
      assert(moveNoteRes.body.folderId === folderA._id.toString(), "Note now belongs to folder A");

      // 31. Move note back to unfiled
      const unfileNoteRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { folderId: null },
        session: sessionA
      });
      assert(unfileNoteRes.status === 200, "Move note back to unfiled returns HTTP 200");
      assert(unfileNoteRes.body.folderId === null, "Note folderId is now null");

      // 32. Cross-user move guard: User A attempts to move note into User B's folder
      const crossMoveRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { folderId: folderB._id.toString() },
        session: sessionA
      });
      assert(crossMoveRes.status === 404, "User A cannot move note into User B's folder (HTTP 404)");

      // 33. Cross-user update guard: User B attempts to patch User A's note
      const crossPatchRes = await dispatch(noteRoutes, {
        method: "PATCH",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        body: { title: "Hijacked Title" },
        session: sessionB
      });
      assert(crossPatchRes.status === 404, "User B cannot patch User A's note (HTTP 404)");

      // 34. Cross-user delete guard: User B attempts to delete User A's note
      const crossDeleteRes = await dispatch(noteRoutes, {
        method: "DELETE",
        url: `/${createdNoteA1Id}`,
        params: { id: createdNoteA1Id },
        session: sessionB
      });
      assert(crossDeleteRes.status === 404, "User B cannot delete User A's note (HTTP 404)");

      // 35. Delete note by ID
      const deleteRes = await dispatch(noteRoutes, {
        method: "DELETE",
        url: `/${customNoteId}`,
        params: { id: customNoteId },
        session: sessionA
      });
      assert(deleteRes.status === 200, "User A deletes their note (HTTP 200)");
      assert(deleteRes.body.success === true, "Delete response contains success: true");

      // Confirm note is no longer retrievable
      const getDeletedRes = await dispatch(noteRoutes, {
        method: "GET",
        url: `/${customNoteId}`,
        params: { id: customNoteId },
        session: sessionA
      });
      assert(getDeletedRes.status === 404, "Deleted note returns HTTP 404 on subsequent retrieval");

      console.log("\n--- PART 5: Idempotent Migration Verification ---");

      // 36. Test migration with valid note, valid folder, and invalid/deleted folder
      const nonExistentFolderId = new mongoose.Types.ObjectId().toString();
      const migrationBatch = [
        {
          id: "note_migrated_starter",
          title: "Migrated Welcome Note ✍️",
          content: "<p>Original starter note with <strong>rich text</strong></p>",
          folderId: null,
          createdAt: new Date(Date.now() - 7200000).toISOString(),
          updatedAt: new Date(Date.now() - 3600000).toISOString()
        },
        {
          id: "note_migrated_filed",
          title: "Migrated In-Folder Note",
          content: "<p>Filed in folder A</p>",
          folderId: folderA._id.toString(),
          createdAt: new Date(Date.now() - 1800000).toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: "note_migrated_orphaned",
          title: "Migrated Note from Deleted Folder",
          content: "<p>This note referred to a folder that was deleted</p>",
          folderId: nonExistentFolderId,
          createdAt: new Date(Date.now() - 900000).toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];

      const migrationRes1 = await dispatch(noteRoutes, {
        method: "POST",
        url: "/migrate",
        body: { notes: migrationBatch },
        session: sessionA
      });
      assert(migrationRes1.status === 200, "First migration run succeeds with HTTP 200");
      assert(migrationRes1.body.imported === 3, "All 3 notes successfully imported");
      assert(migrationRes1.body.skipped === 0, "0 notes skipped on first run");

      // Verify imported note 1 preserved stable ID and content
      const verifyMigrated1 = await dispatch(noteRoutes, {
        method: "GET",
        url: "/note_migrated_starter",
        params: { id: "note_migrated_starter" },
        session: sessionA
      });
      assert(verifyMigrated1.status === 200, "Migrated starter note retrievable by original ID");
      assert(verifyMigrated1.body.title === "Migrated Welcome Note ✍️", "Title preserved");

      // Verify orphaned note safely fell back to folderId: null without losing content
      const verifyMigrated3 = await dispatch(noteRoutes, {
        method: "GET",
        url: "/note_migrated_orphaned",
        params: { id: "note_migrated_orphaned" },
        session: sessionA
      });
      assert(verifyMigrated3.status === 200, "Orphaned note safely imported and retrievable");
      assert(verifyMigrated3.body.folderId === null, "Orphaned note safely fell back to unfiled (folderId: null)");
      assert(verifyMigrated3.body.content.includes("This note referred to a folder"), "Full content retained with 0 data loss");

      // 37. Idempotency test: Re-run exact same migration batch
      const migrationRes2 = await dispatch(noteRoutes, {
        method: "POST",
        url: "/migrate",
        body: { notes: migrationBatch },
        session: sessionA
      });
      assert(migrationRes2.status === 200, "Second migration run returns HTTP 200");
      assert(migrationRes2.body.imported === 0, "0 notes imported on re-run (idempotent duplicate prevention)");
      assert(migrationRes2.body.skipped === 3, "All 3 existing notes detected and skipped without error");

      console.log("\n--- PART 6: Chat Attachment Integration Verification ---");

      // 38. Verify note retrieval pattern used by folder.js for chat context attachment
      // In folder.js:
      // const note = await window.NotesService.getNoteById(att.itemId);
      // if (note && note.folderId === folderId) { ... }
      const chatAttachmentNoteRes = await dispatch(noteRoutes, {
        method: "GET",
        url: "/note_migrated_filed",
        params: { id: "note_migrated_filed" },
        session: sessionA
      });
      assert(chatAttachmentNoteRes.status === 200, "Chat context note resolution succeeds");
      assert(chatAttachmentNoteRes.body.folderId === folderA._id.toString(), "Note folderId matches active folder for chat context");
      assert(chatAttachmentNoteRes.body.content.length > 0, "Note content accessible for AI context assembly");

      // 39. Phase 5: Prune conversation attachments when note is deleted
      const noteToPrune = await Note.create({
        title: "Note to be pruned",
        content: "<p>Content of note to prune</p>",
        folder: folderA._id,
        owner: userA.id
      });

      const convWithNoteAtt = await Conversation.create({
        title: "Chat referencing note",
        folder: folderA._id,
        owner: userA.id,
        attachments: [{
          type: "note",
          itemId: noteToPrune._id.toString(),
          name: noteToPrune.title
        }]
      });

      assert(convWithNoteAtt.attachments.length === 1, "Conversation created with 1 note attachment");

      // Delete the note via DELETE /api/notes/:id
      const delNoteRes = await dispatch(noteRoutes, {
        method: "DELETE",
        url: `/${noteToPrune._id.toString()}`,
        params: { id: noteToPrune._id.toString() },
        session: sessionA
      });
      assert(delNoteRes.status === 200, "DELETE /api/notes/:id returns HTTP 200 OK");

      // Verify conversation attachment was pruned
      const checkConvNotePruned = await Conversation.findById(convWithNoteAtt._id);
      assert(checkConvNotePruned.attachments.length === 0, "Conversation attachment was pruned automatically when note was deleted");

      // Clean up conversation
      await Conversation.deleteOne({ _id: convWithNoteAtt._id });

    } finally {
      // Complete test document cleanup
      console.log("\nCleaning up test documents from database...");
      await Note.deleteMany({ owner: { $in: [userA.id, userB.id] } });
      await Folder.deleteMany({ owner: { $in: [userA.id, userB.id] } });
      console.log("Cleanup complete.");
      await mongoose.disconnect();
    }
  }

  console.log("\n==================================================");
  console.log(`       🎉 Notes Test Suite Passed: ${passedTests}/${totalTests} tests`);
  console.log("==================================================");
}

runTestSuite().catch((err) => {
  console.error("\n❌ Test suite failed with error:", err);
  process.exit(1);
});

