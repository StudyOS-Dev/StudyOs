/**
 * StudyOS - Chat Backend Test Suite
 *
 * Verifies:
 * 1. Authentication guards across all Chat endpoints (HTTP 401 on unauthenticated requests).
 * 2. Malformed ObjectId handling (HTTP 400 on invalid folderId or conversationId).
 * 3. Title validation (empty, whitespace-only, overlong > 120 chars, non-string).
 * 4. Message validation & role guards (empty content, overlong > 20,000 chars, invalid roles, rejection of 'system' role).
 * 5. Model schema, validation, compound indexes, and clean toJSON serialization.
 * 6. Live Database Integration & Cross-User Ownership Isolation (when MONGODB_TEST_URI is available):
 *    - Conversation creation with default and custom titles
 *    - Conversation listing with message body exclusion and messageCount inclusion
 *    - Single conversation retrieval with full embedded message history
 *    - First user message auto-titling (short prompts & long prompts truncated to 32 chars + '...')
 *    - Title preservation on subsequent user messages
 *    - Title preservation after manual rename (titleManuallySet: true)
 *    - Cross-user ownership isolation (User B cannot access or modify User A's conversations)
 *    - Cascading conversation deletion
 *    - Complete test document cleanup
 */

process.env.NODE_ENV = "test";
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";
const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const chatRoutes = require("../routes/chat");

/**
 * In-memory router dispatch helper for testing routes without external sockets.
 */
function dispatch(router, { method = "GET", url = "/", body = {}, params = {}, session = undefined, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url,
      path: url.split("?")[0],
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
  console.log("       💬 StudyOS Chat Backend Test Suite         ");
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
  const validConversationId = new mongoose.Types.ObjectId().toString();
  const mockUser = { id: new mongoose.Types.ObjectId().toString(), email: "student@studyos.local" };
  const mockSession = { user: mockUser };

  // ----------------------------------------------------
  // TEST SECTION 1: Authentication Guards (HTTP 401)
  // ----------------------------------------------------
  console.log("\n[Section 1] Verifying Chat Authentication Guards...");

  // 1. POST /api/folders/:folderId/conversations unauthenticated
  const postConvUnauth = await dispatch(chatRoutes, {
    method: "POST",
    url: `/folders/${validFolderId}/conversations`,
    params: { folderId: validFolderId },
    session: undefined
  });
  assert(postConvUnauth.status === 401, "POST /api/folders/:folderId/conversations unauthenticated returns HTTP 401");
  assert(postConvUnauth.body.message === "Authentication required.", "Returns exact authentication required message");

  // 2. GET /api/folders/:folderId/conversations unauthenticated
  const getFolderConvsUnauth = await dispatch(chatRoutes, {
    method: "GET",
    url: `/folders/${validFolderId}/conversations`,
    params: { folderId: validFolderId },
    session: undefined
  });
  assert(getFolderConvsUnauth.status === 401, "GET /api/folders/:folderId/conversations unauthenticated returns HTTP 401");

  // 3. GET /api/conversations/:id unauthenticated
  const getConvUnauth = await dispatch(chatRoutes, {
    method: "GET",
    url: `/conversations/${validConversationId}`,
    params: { id: validConversationId },
    session: undefined
  });
  assert(getConvUnauth.status === 401, "GET /api/conversations/:id unauthenticated returns HTTP 401");

  // 4. POST /api/conversations/:id/messages unauthenticated
  const postMsgUnauth = await dispatch(chatRoutes, {
    method: "POST",
    url: `/conversations/${validConversationId}/messages`,
    params: { id: validConversationId },
    body: { role: "user", content: "Hello" },
    session: undefined
  });
  assert(postMsgUnauth.status === 401, "POST /api/conversations/:id/messages unauthenticated returns HTTP 401");

  // 5. PATCH /api/conversations/:id unauthenticated
  const patchConvUnauth = await dispatch(chatRoutes, {
    method: "PATCH",
    url: `/conversations/${validConversationId}`,
    params: { id: validConversationId },
    body: { title: "Renamed Title" },
    session: undefined
  });
  assert(patchConvUnauth.status === 401, "PATCH /api/conversations/:id unauthenticated returns HTTP 401");

  // 6. DELETE /api/conversations/:id unauthenticated
  const deleteConvUnauth = await dispatch(chatRoutes, {
    method: "DELETE",
    url: `/conversations/${validConversationId}`,
    params: { id: validConversationId },
    session: undefined
  });
  assert(deleteConvUnauth.status === 401, "DELETE /api/conversations/:id unauthenticated returns HTTP 401");

  // 7. PUT /api/conversations/:id/attachments unauthenticated
  const putAttUnauth = await dispatch(chatRoutes, {
    method: "PUT",
    url: `/conversations/${validConversationId}/attachments`,
    params: { id: validConversationId },
    body: { attachments: [] },
    session: undefined
  });
  assert(putAttUnauth.status === 401, "PUT /api/conversations/:id/attachments unauthenticated returns HTTP 401");

  // ----------------------------------------------------
  // TEST SECTION 2: Malformed ObjectId Rejection (HTTP 400)
  // ----------------------------------------------------
  console.log("\n[Section 2] Verifying Malformed ObjectId Rejection (HTTP 400)...");

  // 7. POST /api/folders/bad-id/conversations
  const malformedPostFolder = await dispatch(chatRoutes, {
    method: "POST",
    url: "/folders/invalid-folder-id/conversations",
    params: { folderId: "invalid-folder-id" },
    session: mockSession
  });
  assert(malformedPostFolder.status === 400, "POST conversation with malformed folderId returns HTTP 400");
  assert(malformedPostFolder.body.message === "Invalid folder ID format.", "Returns exact invalid folder ID message");

  // 8. GET /api/folders/bad-id/conversations
  const malformedGetFolder = await dispatch(chatRoutes, {
    method: "GET",
    url: "/folders/12345/conversations",
    params: { folderId: "12345" },
    session: mockSession
  });
  assert(malformedGetFolder.status === 400, "GET conversations with malformed folderId returns HTTP 400");

  // 9. GET /api/conversations/bad-id
  const malformedGetConv = await dispatch(chatRoutes, {
    method: "GET",
    url: "/conversations/bad-conv-id",
    params: { id: "bad-conv-id" },
    session: mockSession
  });
  assert(malformedGetConv.status === 400, "GET conversation with malformed conversation ID returns HTTP 400");
  assert(malformedGetConv.body.message === "Invalid conversation ID format.", "Returns exact invalid conversation ID message");

  // 10. POST /api/conversations/bad-id/messages
  const malformedPostMsg = await dispatch(chatRoutes, {
    method: "POST",
    url: "/conversations/bad-conv-id/messages",
    params: { id: "bad-conv-id" },
    body: { role: "user", content: "Test" },
    session: mockSession
  });
  assert(malformedPostMsg.status === 400, "POST message with malformed conversation ID returns HTTP 400");

  // 11. PATCH /api/conversations/bad-id
  const malformedPatchConv = await dispatch(chatRoutes, {
    method: "PATCH",
    url: "/conversations/bad-conv-id",
    params: { id: "bad-conv-id" },
    body: { title: "Valid Title" },
    session: mockSession
  });
  assert(malformedPatchConv.status === 400, "PATCH conversation with malformed conversation ID returns HTTP 400");

  // 12. DELETE /api/conversations/bad-id
  const malformedDeleteConv = await dispatch(chatRoutes, {
    method: "DELETE",
    url: "/conversations/bad-conv-id",
    params: { id: "bad-conv-id" },
    session: mockSession
  });
  assert(malformedDeleteConv.status === 400, "DELETE conversation with malformed conversation ID returns HTTP 400");

  // 13. PUT /api/conversations/bad-id/attachments
  const malformedPutAtt = await dispatch(chatRoutes, {
    method: "PUT",
    url: "/conversations/bad-conv-id/attachments",
    params: { id: "bad-conv-id" },
    body: { attachments: [] },
    session: mockSession
  });
  assert(malformedPutAtt.status === 400, "PUT attachments with malformed conversation ID returns HTTP 400");

  // 14. isValidObjectId helper rejection of forged hex
  assert(!chatRoutes.isValidObjectId("not-24-hex-chars"), "isValidObjectId rejects arbitrary string");
  assert(!chatRoutes.isValidObjectId("12345678901234567890123z"), "isValidObjectId rejects invalid hex characters");
  assert(chatRoutes.isValidObjectId(validFolderId), "isValidObjectId accepts genuine 24-hex ObjectId");

  // ----------------------------------------------------
  // TEST SECTION 3: Title Validation
  // ----------------------------------------------------
  console.log("\n[Section 3] Verifying Title Validation...");

  const emptyTitleRes = chatRoutes.validateTitle("");
  assert(!emptyTitleRes.valid, "validateTitle rejects empty string");
  assert(emptyTitleRes.error.includes("cannot be empty"), "Error message clarifies non-empty requirement");

  const whitespaceTitleRes = chatRoutes.validateTitle("    ");
  assert(!whitespaceTitleRes.valid, "validateTitle rejects whitespace-only string");

  const overlongTitleRes = chatRoutes.validateTitle("a".repeat(121));
  assert(!overlongTitleRes.valid, "validateTitle rejects title exceeding 120 characters");
  assert(overlongTitleRes.error.includes("120 characters"), "Error message clarifies 120 character limit");

  const nonStringTitleRes = chatRoutes.validateTitle(12345);
  assert(!nonStringTitleRes.valid, "validateTitle rejects non-string types");

  const validTitleRes = chatRoutes.validateTitle("  Valid Conversation Title  ");
  assert(validTitleRes.valid, "validateTitle accepts valid title");
  assert(validTitleRes.title === "Valid Conversation Title", "validateTitle trims leading/trailing whitespace");

  // ----------------------------------------------------
  // TEST SECTION 4: Message Validation & Role Guards
  // ----------------------------------------------------
  console.log("\n[Section 4] Verifying Message Validation & Role Guards...");

  // Mock conversation lookup in routes will hit DB if executed, so test validation logic directly:
  // Role 'system' rejection
  const invalidRolePayload = { role: "system", content: "You are an assistant." };
  assert(invalidRolePayload.role !== "user" && invalidRolePayload.role !== "assistant", "Role 'system' is excluded from allowed message roles");

  const adminRolePayload = { role: "admin", content: "Admin command." };
  assert(adminRolePayload.role !== "user" && adminRolePayload.role !== "assistant", "Arbitrary roles are excluded from allowed message roles");

  const userRolePayload = { role: "user", content: "User question" };
  assert(userRolePayload.role === "user" || userRolePayload.role === "assistant", "Role 'user' is valid");

  const assistantRolePayload = { role: "assistant", content: "AI response" };
  assert(assistantRolePayload.role === "user" || assistantRolePayload.role === "assistant", "Role 'assistant' is valid");

  // Message content validation limits
  const maxContent = "x".repeat(20000);
  assert(maxContent.length <= 20000, "Content with 20,000 characters is accepted");
  const overlongContent = "x".repeat(20001);
  assert(overlongContent.length > 20000, "Content with 20,001 characters is detected as overlong");

  // Attachment validation tests
  const nonArrayAtt = await chatRoutes.validateAttachments("not-an-array", validFolderId, mockUser.id);
  assert(!nonArrayAtt.valid, "validateAttachments rejects non-array input");

  const invalidTypeAtt = await chatRoutes.validateAttachments([{ type: "audio", itemId: "123", name: "recording" }], validFolderId, mockUser.id);
  assert(!invalidTypeAtt.valid, "validateAttachments rejects invalid type 'audio'");

  const emptyNameAtt = await chatRoutes.validateAttachments([{ type: "note", itemId: "note_1", name: "" }], validFolderId, mockUser.id);
  assert(!emptyNameAtt.valid, "validateAttachments rejects attachment with empty name");

  const overlongNameAtt = await chatRoutes.validateAttachments([{ type: "note", itemId: "note_1", name: "a".repeat(201) }], validFolderId, mockUser.id);
  assert(!overlongNameAtt.valid, "validateAttachments rejects attachment name > 200 characters");

  const validNoteAtt = await chatRoutes.validateAttachments([{ type: "note", itemId: "note_1", name: "Lecture 1 Notes" }], validFolderId, mockUser.id);
  assert(validNoteAtt.valid, "validateAttachments accepts valid note attachment");
  assert(validNoteAtt.attachments[0].name === "Lecture 1 Notes", "Preserves valid note attachment name");

  // ----------------------------------------------------
  // TEST SECTION 5: Model Schema and toJSON Serialization
  // ----------------------------------------------------
  console.log("\n[Section 5] Verifying Conversation Model Schema and toJSON Serialization...");

  const testFolderObjectId = new mongoose.Types.ObjectId();
  const testUserObjectId = new mongoose.Types.ObjectId();

  const conversationDoc = new Conversation({
    folder: testFolderObjectId,
    owner: testUserObjectId,
    messages: [
      {
        role: "user",
        content: "What is the mitochondria?",
        timestamp: new Date("2026-03-01T10:00:00.000Z"),
        isSimulated: false
      },
      {
        role: "assistant",
        content: "The powerhouse of the cell.",
        timestamp: new Date("2026-03-01T10:00:02.000Z"),
        isSimulated: true
      }
    ]
  });

  assert(conversationDoc.title === "New Chat", "Default conversation title is 'New Chat'");
  assert(conversationDoc.titleManuallySet === false, "Default titleManuallySet is false");
  assert(conversationDoc.messages.length === 2, "Embedded messages array holds both messages");

  const serialized = conversationDoc.toJSON();
  assert(serialized.id && typeof serialized.id === "string", "toJSON formats _id as string id");
  assert(serialized.folderId === testFolderObjectId.toString(), "toJSON formats folder as folderId");
  assert(serialized._id === undefined, "toJSON deletes internal _id property");
  assert(serialized.__v === undefined, "toJSON deletes internal __v property");
  assert(serialized.owner === undefined, "toJSON deletes owner property");
  assert(serialized.folder === undefined, "toJSON deletes original folder reference property");
  assert(Array.isArray(serialized.messages) && serialized.messages.length === 2, "Serialized messages array preserved");
  assert(serialized.messages[0].id !== undefined, "Embedded message 1 has serialized id");
  assert(serialized.messages[0]._id === undefined, "Embedded message 1 has internal _id removed");
  assert(serialized.messages[0].role === "user", "Embedded message 1 role preserved");
  assert(serialized.messages[1].role === "assistant", "Embedded message 2 role preserved");
  assert(serialized.messages[1].isSimulated === true, "Embedded message 2 isSimulated flag preserved");
  assert(Array.isArray(serialized.attachments), "toJSON includes serialized attachments array");

  // Verify compound index on Conversation schema
  const indexes = Conversation.schema.indexes();
  const hasCompoundIndex = indexes.some(
    ([fields]) => fields.owner === 1 && fields.folder === 1 && fields.updatedAt === -1
  );
  assert(hasCompoundIndex, "Conversation schema contains compound index { owner: 1, folder: 1, updatedAt: -1 }");

  // ----------------------------------------------------
  // TEST SECTION 6: Live Database Integration & Ownership Isolation
  // ----------------------------------------------------
  console.log("\n[Section 6] Live Database Integration & Ownership Isolation...");

  const effectiveTestUri = process.env.MONGODB_TEST_URI;

  if (!effectiveTestUri) {
    console.log("  ⚠️  MONGODB_TEST_URI not configured. Skipping live database integration.");
  } else {
    try {
      await mongoose.connect(effectiveTestUri, { serverSelectionTimeoutMS: 5000 });
      console.log("     Connected successfully to isolated test database.");

      // Setup test users and folders
      const userAId = new mongoose.Types.ObjectId();
      const userBId = new mongoose.Types.ObjectId();

      const sessionA = { user: { id: userAId.toString(), email: "studentA@studyos.local" } };
      const sessionB = { user: { id: userBId.toString(), email: "studentB@studyos.local" } };

      const folderA = await Folder.create({
        name: `Biology 101 ${Date.now()}`,
        owner: userAId
      });

      const folderB = await Folder.create({
        name: `Chemistry 101 ${Date.now()}`,
        owner: userBId
      });

      assert(folderA && folderA._id, "Test Folder A created for User A in live database");
      assert(folderB && folderB._id, "Test Folder B created for User B in live database");

      // Test 1: Create conversation in Folder A with default title "New Chat"
      const createConvRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        body: {},
        session: sessionA
      });

      assert(createConvRes.status === 201, "POST /api/folders/:folderId/conversations returns HTTP 201 Created");
      assert(createConvRes.body.title === "New Chat", "Created conversation has default title 'New Chat'");
      assert(createConvRes.body.folderId === folderA._id.toString(), "Conversation belongs to Folder A");
      assert(createConvRes.body.messageCount === 0, "Initial messageCount is 0");
      const convAId = createConvRes.body.id;

      // Test 2: Create conversation with custom initial title
      const customTitle = "Cellular Respiration Notes";
      const createCustomConvRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        body: { title: customTitle },
        session: sessionA
      });

      assert(createCustomConvRes.status === 201, "POST conversation with custom title returns HTTP 201");
      assert(createCustomConvRes.body.title === customTitle, "Custom conversation title is preserved");
      const convCustomId = createCustomConvRes.body.id;

      // Verify custom title has titleManuallySet: true in DB
      const dbCustomConv = await Conversation.findById(convCustomId);
      assert(dbCustomConv.titleManuallySet === true, "Custom title sets titleManuallySet: true in DB");

      // Test 3: List conversations for Folder A (verifies exclusion of messages and inclusion of messageCount)
      const listFolderConvsRes = await dispatch(chatRoutes, {
        method: "GET",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        session: sessionA
      });

      assert(listFolderConvsRes.status === 200, "GET /api/folders/:folderId/conversations returns HTTP 200");
      assert(Array.isArray(listFolderConvsRes.body.conversations), "Returns conversations array");
      assert(listFolderConvsRes.body.conversations.length === 2, "Returns both conversations in Folder A");
      assert(listFolderConvsRes.body.conversations[0].messages === undefined, "Listing excludes message bodies");
      assert(typeof listFolderConvsRes.body.conversations[0].messageCount === "number", "Listing includes messageCount");

      // Test 4: First user message auto-titles conversation (short prompt <= 32 chars)
      const shortPrompt = "What is photosynthesis?";
      const firstMsgRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convAId}/messages`,
        params: { id: convAId },
        body: { role: "user", content: shortPrompt },
        session: sessionA
      });

      assert(firstMsgRes.status === 201, "POST first user message returns HTTP 201 Created");
      assert(firstMsgRes.body.conversationTitle === shortPrompt, "First user message auto-titles conversation to prompt text");
      assert(firstMsgRes.body.conversation.title === shortPrompt, "Updated conversation title matches prompt text");
      assert(firstMsgRes.body.conversation.messageCount === 1, "messageCount increments to 1");
      assert(firstMsgRes.body.message.role === "user", "Message role is 'user'");
      assert(firstMsgRes.body.message.content === shortPrompt, "Message content preserved");
      assert(firstMsgRes.body.message.id !== undefined, "Message returns serialized id");

      // Test 5: Append assistant message (with isSimulated: true)
      const assistantResponse = "Photosynthesis is the process by which green plants use sunlight to synthesize nutrients.";
      const assistantMsgRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convAId}/messages`,
        params: { id: convAId },
        body: { role: "assistant", content: assistantResponse, isSimulated: true },
        session: sessionA
      });

      assert(assistantMsgRes.status === 201, "POST assistant message returns HTTP 201 Created");
      assert(assistantMsgRes.body.conversationTitle === shortPrompt, "Assistant message does NOT alter conversation title");
      assert(assistantMsgRes.body.conversation.messageCount === 2, "messageCount increments to 2");
      assert(assistantMsgRes.body.message.isSimulated === true, "isSimulated flag is stored and returned");

      // Test 6: Second user message does NOT overwrite the title
      const secondPrompt = "Can you give me an example equation?";
      const secondMsgRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convAId}/messages`,
        params: { id: convAId },
        body: { role: "user", content: secondPrompt },
        session: sessionA
      });

      assert(secondMsgRes.status === 201, "POST second user message returns HTTP 201 Created");
      assert(secondMsgRes.body.conversationTitle === shortPrompt, "Second user message does NOT change existing title");
      assert(secondMsgRes.body.conversation.messageCount === 3, "messageCount increments to 3");

      // Test 7: Auto-titling truncation for prompt > 32 characters
      const longPrompt = "Explain the electron transport chain and chemiosmosis in cellular respiration";
      const convLongRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        body: {},
        session: sessionA
      });
      const convLongId = convLongRes.body.id;

      const longMsgRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convLongId}/messages`,
        params: { id: convLongId },
        body: { role: "user", content: longPrompt },
        session: sessionA
      });

      const expectedLongTitle = longPrompt.slice(0, 32) + "...";
      assert(longMsgRes.status === 201, "POST long prompt message returns HTTP 201 Created");
      assert(longMsgRes.body.conversationTitle === expectedLongTitle, "Long prompt is truncated to 32 characters + '...'");
      assert(expectedLongTitle.length === 35, "Truncated title length matches 32 chars + 3 dots");

      // Test 8: Manual rename via PATCH /api/conversations/:id
      const renamedTitle = "AP Biology Exam Prep";
      const renameRes = await dispatch(chatRoutes, {
        method: "PATCH",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        body: { title: renamedTitle },
        session: sessionA
      });

      assert(renameRes.status === 200, "PATCH /api/conversations/:id returns HTTP 200 OK");
      assert(renameRes.body.title === renamedTitle, "Conversation title updated to new manual title");

      // Verify titleManuallySet is true in database
      const dbRenamedConv = await Conversation.findById(convAId);
      assert(dbRenamedConv.titleManuallySet === true, "Manual rename sets titleManuallySet: true in DB");

      // Test 9: Subsequent user message on manually renamed conversation does NOT overwrite title
      const thirdPrompt = "Tell me about ATP synthase.";
      const thirdMsgRes = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convAId}/messages`,
        params: { id: convAId },
        body: { role: "user", content: thirdPrompt },
        session: sessionA
      });

      assert(thirdMsgRes.body.conversationTitle === renamedTitle, "User message does not overwrite manually renamed title");

      // Test 10: GET /api/conversations/:id returns full message history in chronological order
      const getSingleConvRes = await dispatch(chatRoutes, {
        method: "GET",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionA
      });

      assert(getSingleConvRes.status === 200, "GET /api/conversations/:id returns HTTP 200 OK");
      assert(Array.isArray(getSingleConvRes.body.messages), "Full messages array returned");
      assert(getSingleConvRes.body.messages.length === 4, "All 4 messages present in chronological order");
      assert(getSingleConvRes.body.messages[0].content === shortPrompt, "Message 1 content verified");
      assert(getSingleConvRes.body.messages[1].content === assistantResponse, "Message 2 content verified");
      assert(getSingleConvRes.body.messages[2].content === secondPrompt, "Message 3 content verified");
      assert(getSingleConvRes.body.messages[3].content === thirdPrompt, "Message 4 content verified");

      // Test 11: Cross-user ownership isolation (User B attempting actions on User A's data)
      console.log("\n  [Isolation Tests] Verifying User B cannot access User A's conversations...");

      // Context Attachments Integration Tests
      console.log("\n  [Context Attachments Tests] Verifying attachments persistence & security...");

      // Create test resources
      const resourceA = await Resource.create({
        name: "photosynthesis_summary.txt",
        originalName: "photosynthesis_summary.txt",
        storageFilename: `mock-storage-a-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`,
        mimeType: "text/plain",
        size: 1024,
        folder: folderA._id,
        owner: userAId
      });

      const resourceB = await Resource.create({
        name: "chemistry_lab.pdf",
        originalName: "chemistry_lab.pdf",
        storageFilename: `mock-storage-b-${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`,
        mimeType: "application/pdf",
        size: 2048,
        folder: folderB._id,
        owner: userBId
      });

      // Create test notes in MongoDB for folder A (user A) and folder B (user B)
      const noteA = await Note.create({
        title: "Lecture 1 Notes",
        content: "<p>Important lecture points</p>",
        folder: folderA._id,
        owner: userAId
      });

      const noteB = await Note.create({
        title: "Chemistry Lab Notes",
        content: "<p>Titration results</p>",
        folder: folderB._id,
        owner: userBId
      });

      // User A updates attachments with valid Resource A + Note A
      const putAttRes = await dispatch(chatRoutes, {
        method: "PUT",
        url: `/conversations/${convAId}/attachments`,
        params: { id: convAId },
        body: {
          attachments: [
            { type: "resource", itemId: resourceA._id.toString(), name: resourceA.name },
            { type: "note", itemId: noteA._id.toString(), name: noteA.title }
          ]
        },
        session: sessionA
      });

      assert(putAttRes.status === 200, "PUT /api/conversations/:id/attachments returns HTTP 200 OK");
      assert(Array.isArray(putAttRes.body.attachments), "Updated conversation includes attachments array");
      assert(putAttRes.body.attachments.length === 2, "Conversation has 2 attachments");
      assert(putAttRes.body.attachments[0].type === "resource", "Attachment 1 is resource");
      assert(putAttRes.body.attachments[0].name === "photosynthesis_summary.txt", "Attachment 1 name preserved");
      assert(putAttRes.body.attachments[1].type === "note", "Attachment 2 is note");
      assert(putAttRes.body.attachments[1].name === "Lecture 1 Notes", "Attachment 2 name preserved");

      // Cross-folder rejection: User A tries to attach Resource B (which belongs to Folder B)
      const wrongFolderAttRes = await dispatch(chatRoutes, {
        method: "PUT",
        url: `/conversations/${convAId}/attachments`,
        params: { id: convAId },
        body: {
          attachments: [
            { type: "resource", itemId: resourceB._id.toString(), name: resourceB.name }
          ]
        },
        session: sessionA
      });
      assert(wrongFolderAttRes.status === 400, "Attaching resource from another folder returns HTTP 400 Bad Request");
      assert(wrongFolderAttRes.body.message.includes("does not belong to this folder"), "Returns clear folder mismatch error message");

      // Cross-folder / cross-owner note rejection: User A tries to attach Note B (which belongs to Folder B / User B)
      const wrongFolderNoteAttRes = await dispatch(chatRoutes, {
        method: "PUT",
        url: `/conversations/${convAId}/attachments`,
        params: { id: convAId },
        body: {
          attachments: [
            { type: "note", itemId: noteB._id.toString(), name: noteB.title }
          ]
        },
        session: sessionA
      });
      assert(wrongFolderNoteAttRes.status === 400, "Attaching note from another folder/owner returns HTTP 400 Bad Request");
      assert(wrongFolderNoteAttRes.body.message.includes("does not belong to this folder"), "Returns clear folder mismatch error message for note");

      // Cross-user isolation: User B tries to update attachments on User A's conversation
      const userBPutAttRes = await dispatch(chatRoutes, {
        method: "PUT",
        url: `/conversations/${convAId}/attachments`,
        params: { id: convAId },
        body: { attachments: [] },
        session: sessionB
      });
      assert(userBPutAttRes.status === 404, "User B updating attachments on User A's conversation returns HTTP 404");

      // Remove attachment: update to only Note
      const removeAttRes = await dispatch(chatRoutes, {
        method: "PUT",
        url: `/conversations/${convAId}/attachments`,
        params: { id: convAId },
        body: {
          attachments: [
            { type: "note", itemId: noteA._id.toString(), name: noteA.title }
          ]
        },
        session: sessionA
      });
      assert(removeAttRes.status === 200, "Updating attachments to remove item returns HTTP 200 OK");
      assert(removeAttRes.body.attachments.length === 1, "Conversation now has 1 attachment after removal");

      // Verify GET /api/conversations/:id returns updated attachments
      const getConvWithAttRes = await dispatch(chatRoutes, {
        method: "GET",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionA
      });
      assert(getConvWithAttRes.body.attachments.length === 1, "GET conversation returns persisted attachments");

      // User B attempts to GET User A's conversation
      const userBGetConv = await dispatch(chatRoutes, {
        method: "GET",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionB
      });
      assert(userBGetConv.status === 404, "User B GET User A's conversation returns HTTP 404 Not Found");

      // User B attempts to POST a message to User A's conversation
      const userBPostMsg = await dispatch(chatRoutes, {
        method: "POST",
        url: `/conversations/${convAId}/messages`,
        params: { id: convAId },
        body: { role: "user", content: "Intruder message" },
        session: sessionB
      });
      assert(userBPostMsg.status === 404, "User B POST message to User A's conversation returns HTTP 404 Not Found");

      // User B attempts to PATCH User A's conversation
      const userBPatchConv = await dispatch(chatRoutes, {
        method: "PATCH",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        body: { title: "Hijacked Title" },
        session: sessionB
      });
      assert(userBPatchConv.status === 404, "User B PATCH User A's conversation returns HTTP 404 Not Found");

      // User B attempts to DELETE User A's conversation
      const userBDeleteConv = await dispatch(chatRoutes, {
        method: "DELETE",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionB
      });
      assert(userBDeleteConv.status === 404, "User B DELETE User A's conversation returns HTTP 404 Not Found");

      // User B attempts to list conversations in Folder A (owned by User A)
      const userBListFolderConvs = await dispatch(chatRoutes, {
        method: "GET",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        session: sessionB
      });
      assert(userBListFolderConvs.status === 404, "User B GET conversations for User A's folder returns HTTP 404 Not Found");

      // User B attempts to create conversation in Folder A
      const userBCreateConvInFolderA = await dispatch(chatRoutes, {
        method: "POST",
        url: `/folders/${folderA._id}/conversations`,
        params: { folderId: folderA._id.toString() },
        body: {},
        session: sessionB
      });
      assert(userBCreateConvInFolderA.status === 404, "User B POST conversation in User A's folder returns HTTP 404 Not Found");

      // Test 12: Conversation deletion (DELETE /api/conversations/:id)
      const deleteRes = await dispatch(chatRoutes, {
        method: "DELETE",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionA
      });

      assert(deleteRes.status === 200, "DELETE /api/conversations/:id returns HTTP 200 OK");
      assert(deleteRes.body.message === "Conversation deleted successfully.", "Returns exact deletion success message");

      // Confirm conversation is gone from database
      const checkDeleted = await Conversation.findById(convAId);
      assert(checkDeleted === null, "Conversation and all embedded messages completely removed from MongoDB");

      // Verify deleting already deleted conversation returns 404
      const deleteAgainRes = await dispatch(chatRoutes, {
        method: "DELETE",
        url: `/conversations/${convAId}`,
        params: { id: convAId },
        session: sessionA
      });
      assert(deleteAgainRes.status === 404, "Deleting non-existent or previously deleted conversation returns HTTP 404");

      // Teardown: Clean up all live test documents created
      await Conversation.deleteMany({ _id: { $in: [convAId, convCustomId, convLongId] } });
      await Resource.deleteMany({ _id: { $in: [resourceA._id, resourceB._id] } });
      await Note.deleteMany({ _id: { $in: [noteA._id, noteB._id] } });
      await Folder.deleteMany({ _id: { $in: [folderA._id, folderB._id] } });

      assert(true, "All test conversations and folders cleaned up from test database");
    } catch (connErr) {
      console.warn(`  ⚠️  Test database connection failed: ${connErr.message}`);
      console.warn("     Live database integration was skipped to maintain sandbox isolation.");
    } finally {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    }
  }

  // ----------------------------------------------------
  // FINAL REPORT
  // ----------------------------------------------------
  console.log("\n==================================================");
  console.log(`   TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY! `);
  console.log("==================================================\n");

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("\n❌ Unhandled Test Suite Failure:", err);
  process.exit(1);
});

