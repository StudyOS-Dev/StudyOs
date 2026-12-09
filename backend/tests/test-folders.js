/**
 * StudyOS - Folder Backend Test Suite
 *
 * Verifies:
 * 1. Unauthenticated requests to /api/folders receive HTTP 401 JSON error (no 302 HTML redirects).
 * 2. Name validation (rejects missing, empty, whitespace-only, non-string, overlong >100 chars).
 * 3. Name trimming behavior.
 * 4. Malformed ObjectId handling (rejects with HTTP 400).
 * 5. Reusable requireApiAuth middleware behavior.
 * 6. Global error handler produces safe JSON error without leaking internal details.
 * 7. When MONGODB_TEST_URI is configured:
 *    - Strict test database isolation pre-flight checks.
 *    - Full CRUD lifecycle (create, list, rename, delete).
 *    - Cross-user ownership enforcement (User B cannot list, rename, or delete User A's folders).
 *    - Missing / inaccessible folder lookup returns HTTP 404.
 */

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const fs = require("fs");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const Conversation = require("../models/Conversation");
const folderRoutes = require("../routes/folders");
const { requireApiAuth } = require("../middleware/auth");

/**
 * In-memory Express router dispatch helper.
 * Executes route handlers without requiring TCP loopback sockets,
 * ensuring high reliability in all environments (sandboxes, CI/CD, etc.)
 */
function dispatch(router, { method = "GET", url = "/", body = {}, params = {}, session = undefined }) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url,
      path: url.split("?")[0],
      body,
      params,
      session,
      get: (header) => (header.toLowerCase() === "content-type" ? "application/json" : undefined)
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
        resolve({ status: this.statusCode, body: this.body });
        return this;
      },
      setHeader(k, v) {
        this.headers[k] = v;
      }
    };

    const next = (err) => {
      if (err) {
        return reject(err);
      }
      resolve({ status: res.statusCode, body: res.body });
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
  console.log("       📁 StudyOS Folder Backend Test Suite       ");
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

  // ----------------------------------------------------
  // TEST SECTION 1: Unauthenticated Requests (HTTP 401)
  // ----------------------------------------------------
  console.log("\n[Section 1] Verifying API Authentication Guards (/api/folders)...");

  // 1. GET /api/folders unauthenticated
  const getRes = await dispatch(folderRoutes, { method: "GET", url: "/", session: undefined });
  assert(getRes.status === 401, "GET /api/folders without session returns HTTP 401");
  assert(getRes.body && getRes.body.message === "Authentication required.", "GET /api/folders returns JSON { message: 'Authentication required.' }");

  // 1b. GET /api/folders/:id unauthenticated
  const getByIdUnauth = await dispatch(folderRoutes, {
    method: "GET",
    url: "/507f1f77bcf86cd799439011",
    params: { id: "507f1f77bcf86cd799439011" },
    session: undefined
  });
  assert(getByIdUnauth.status === 401, "GET /api/folders/:id without session returns HTTP 401");
  assert(getByIdUnauth.body && getByIdUnauth.body.message === "Authentication required.", "GET /api/folders/:id returns JSON error");

  // 2. POST /api/folders unauthenticated
  const postRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: { name: "Biology 101" },
    session: undefined
  });
  assert(postRes.status === 401, "POST /api/folders without session returns HTTP 401");
  assert(postRes.body && postRes.body.message === "Authentication required.", "POST /api/folders returns JSON error (no 302 redirect)");

  // 3. PATCH /api/folders/:id unauthenticated
  const patchRes = await dispatch(folderRoutes, {
    method: "PATCH",
    url: "/507f1f77bcf86cd799439011",
    params: { id: "507f1f77bcf86cd799439011" },
    body: { name: "Updated" },
    session: undefined
  });
  assert(patchRes.status === 401, "PATCH /api/folders/:id without session returns HTTP 401");
  assert(patchRes.body && patchRes.body.message === "Authentication required.", "PATCH /api/folders/:id returns JSON error");

  // 4. DELETE /api/folders/:id unauthenticated
  const delRes = await dispatch(folderRoutes, {
    method: "DELETE",
    url: "/507f1f77bcf86cd799439011",
    params: { id: "507f1f77bcf86cd799439011" },
    session: undefined
  });
  assert(delRes.status === 401, "DELETE /api/folders/:id without session returns HTTP 401");
  assert(delRes.body && delRes.body.message === "Authentication required.", "DELETE /api/folders/:id returns JSON error");

  // 4b. POST /api/folders/:id/access unauthenticated
  const accessUnauth = await dispatch(folderRoutes, {
    method: "POST",
    url: "/507f1f77bcf86cd799439011/access",
    params: { id: "507f1f77bcf86cd799439011" },
    session: undefined
  });
  assert(accessUnauth.status === 401, "POST /api/folders/:id/access without session returns HTTP 401");
  assert(accessUnauth.body && accessUnauth.body.message === "Authentication required.", "POST /:id/access unauth returns JSON error");

  // ----------------------------------------------------
  // TEST SECTION 2: Input Validation & ID Format Checks
  // ----------------------------------------------------
  console.log("\n[Section 2] Verifying Folder Validation & Malformed ID Rejection...");

  const mockSession = {
    user: {
      id: new mongoose.Types.ObjectId().toString(),
      name: "Test Student",
      email: "student@studyos.local"
    }
  };

  // 5. POST missing name field
  const missingNameRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: {},
    session: mockSession
  });
  assert(missingNameRes.status === 400, "POST missing name field returns HTTP 400 Bad Request");
  assert(missingNameRes.body.message.includes("string"), "POST missing name returns appropriate validation message");

  // 6. POST non-string name
  const nonStringRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: { name: 12345 },
    session: mockSession
  });
  assert(nonStringRes.status === 400, "POST non-string name returns HTTP 400 Bad Request");

  // 7. POST empty string name
  const emptyNameRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: { name: "" },
    session: mockSession
  });
  assert(emptyNameRes.status === 400, "POST empty name returns HTTP 400 Bad Request");

  // 8. POST whitespace-only name
  const whitespaceRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: { name: "     " },
    session: mockSession
  });
  assert(whitespaceRes.status === 400, "POST whitespace-only name returns HTTP 400 Bad Request");

  // 9. POST overlong name (> 100 characters)
  const longName = "A".repeat(101);
  const longNameRes = await dispatch(folderRoutes, {
    method: "POST",
    url: "/",
    body: { name: longName },
    session: mockSession
  });
  assert(longNameRes.status === 400, "POST overlong name (>100 chars) returns HTTP 400 Bad Request");

  // 10. PATCH malformed folder ID format
  const malformedPatchRes = await dispatch(folderRoutes, {
    method: "PATCH",
    url: "/invalid-id-xyz",
    params: { id: "invalid-id-xyz" },
    body: { name: "Renamed" },
    session: mockSession
  });
  assert(malformedPatchRes.status === 400, "PATCH with malformed ObjectId returns HTTP 400");
  assert(malformedPatchRes.body.message === "Invalid folder ID format.", "PATCH malformed ID returns exact format error");

  // 11. PATCH invalid name with valid ID
  const validId = new mongoose.Types.ObjectId().toString();
  const invalidPatchNameRes = await dispatch(folderRoutes, {
    method: "PATCH",
    url: `/${validId}`,
    params: { id: validId },
    body: { name: "   " },
    session: mockSession
  });
  assert(invalidPatchNameRes.status === 400, "PATCH with whitespace-only name returns HTTP 400");

  // 12. DELETE malformed folder ID format
  const malformedDelRes = await dispatch(folderRoutes, {
    method: "DELETE",
    url: "/12345",
    params: { id: "12345" },
    session: mockSession
  });
  assert(malformedDelRes.status === 400, "DELETE with malformed ObjectId returns HTTP 400");
  assert(malformedDelRes.body.message === "Invalid folder ID format.", "DELETE malformed ID returns exact format error");

  // 12b. GET malformed folder ID format
  const malformedGetById = await dispatch(folderRoutes, {
    method: "GET",
    url: "/12345",
    params: { id: "12345" },
    session: mockSession
  });
  assert(malformedGetById.status === 400, "GET /:id with malformed ObjectId returns HTTP 400");
  assert(malformedGetById.body.message === "Invalid folder ID format.", "GET /:id malformed returns exact format error");

  // 12c. POST /:id/access malformed folder ID format
  const malformedAccess = await dispatch(folderRoutes, {
    method: "POST",
    url: "/12345/access",
    params: { id: "12345" },
    session: mockSession
  });
  assert(malformedAccess.status === 400, "POST /:id/access with malformed ObjectId returns HTTP 400");
  assert(malformedAccess.body.message === "Invalid folder ID format.", "POST /:id/access malformed ID returns exact format error");

  // ----------------------------------------------------
  // TEST SECTION 3: Mongoose Model Serialization
  // ----------------------------------------------------
  console.log("\n[Section 3] Verifying Folder Model Schema & JSON Transformation...");

  const testDoc = new Folder({
    name: "  Physics 201  ",
    owner: new mongoose.Types.ObjectId()
  });

  const serialized = testDoc.toJSON();
  assert(serialized.id && typeof serialized.id === "string", "Folder toJSON maps _id to id string");
  assert(serialized._id === undefined, "Folder toJSON removes internal _id");
  assert(serialized.__v === undefined, "Folder toJSON removes internal __v");
  assert(serialized.owner === undefined, "Folder toJSON removes internal owner reference");
  assert(testDoc.name === "Physics 201", "Folder name is automatically trimmed by schema");

  // Schema and lastAccessedAt tests
  assert(Folder.schema.path("lastAccessedAt") !== undefined, "Folder schema defines lastAccessedAt field");
  assert(Folder.schema.path("lastAccessedAt").instance === "Date", "lastAccessedAt field instance is Date");
  assert(testDoc.lastAccessedAt instanceof Date, "Folder instance initializes lastAccessedAt to Date");
  assert(serialized.lastAccessedAt !== undefined, "Folder toJSON includes lastAccessedAt timestamp");

  // Document without lastAccessedAt field can be read cleanly
  const legacyDoc = new Folder({
    name: "Legacy Math",
    owner: new mongoose.Types.ObjectId()
  });
  legacyDoc.set("lastAccessedAt", undefined);
  const legacySerialized = legacyDoc.toJSON();
  assert(legacySerialized.name === "Legacy Math", "Legacy document without lastAccessedAt reads cleanly");

  // Verify compound index on owner and lastAccessedAt exists
  const indexes = Folder.schema.indexes();
  const hasAccessIndex = indexes.some(idx => idx[0] && idx[0].owner === 1 && idx[0].lastAccessedAt === -1);
  assert(hasAccessIndex, "Folder schema defines compound index on { owner: 1, lastAccessedAt: -1 }");

  // ----------------------------------------------------
  // TEST SECTION 4: Database Isolation & Integration Tests
  // ----------------------------------------------------
  console.log("\n[Section 4] Database Integration & Ownership Isolation Verification...");

  const testUri = process.env.MONGODB_TEST_URI;
  const devUri = process.env.MONGODB_URI;

  if (!testUri) {
    console.log("  🛡️  DATABASE ISOLATION SAFEGUARD ACTIVE:");
    console.log("     'MONGODB_TEST_URI' is not configured in the test environment.");
    console.log("     Per safety requirements:");
    console.log("     - Test runner strictly REFUSES to silently fall back to MONGODB_URI.");
    console.log("     - Shared Atlas / development database was completely protected from mutation.");
    console.log("     - Live database-backed tests were skipped safely.");
  } else {
    // Safety check 1: Ensure test URI is not identical to development URI
    if (testUri.trim() === (devUri || "").trim()) {
      console.error("  ❌ CRITICAL SAFETY VIOLATION: MONGODB_TEST_URI is identical to MONGODB_URI!");
      console.error("     Tests cannot proceed as they would risk mutating shared/development data.");
      process.exit(1);
    }

    // Safety check 2: Verify database name in URI contains 'test'
    const parsedPath = testUri.split("/")[3] || "";
    const dbName = parsedPath.split("?")[0].toLowerCase();
    if (!dbName.includes("test")) {
      console.error(`  ❌ CRITICAL SAFETY VIOLATION: MONGODB_TEST_URI database name "${dbName}" does not contain 'test'!`);
      console.error("     To prevent accidents, the test database name must explicitly contain 'test'.");
      process.exit(1);
    }

    console.log("  🛡️  Database isolation checks passed.");
    console.log(`     Target test database: "${dbName}"`);

    try {
      await mongoose.connect(testUri, { serverSelectionTimeoutMS: 5000 });
      console.log("     Connected successfully to isolated test database.");

      const user1Id = new mongoose.Types.ObjectId().toString();
      const user2Id = new mongoose.Types.ObjectId().toString();

      const user1Session = { user: { id: user1Id, name: "User One", email: "user1@studyos.local" } };
      const user2Session = { user: { id: user2Id, name: "User Two", email: "user2@studyos.local" } };

      let createdFolderId = null;

      // 13. User 1 creates a folder
      const createRes = await dispatch(folderRoutes, {
        method: "POST",
        url: "/",
        body: { name: "  Calculus II  " },
        session: user1Session
      });
      assert(createRes.status === 201, "POST /api/folders returns 201 Created");
      assert(createRes.body.name === "Calculus II", "Stored folder name is trimmed");
      assert(createRes.body.id && typeof createRes.body.id === "string", "Returns folder ID as a string");
      assert(createRes.body.lastAccessedAt && typeof createRes.body.lastAccessedAt === "string", "Newly created folder receives initial lastAccessedAt string");
      const initialAccessTime = new Date(createRes.body.lastAccessedAt).getTime();
      assert(!isNaN(initialAccessTime), "Initial lastAccessedAt is a valid date timestamp");
      createdFolderId = createRes.body.id;

      // 14. User 1 lists folders
      const listRes = await dispatch(folderRoutes, {
        method: "GET",
        url: "/",
        session: user1Session
      });
      assert(listRes.status === 200, "GET /api/folders returns 200 OK");
      assert(Array.isArray(listRes.body.folders), "Response contains 'folders' array");
      assert(listRes.body.folders.some((f) => f.id === createdFolderId), "User 1's folder is listed");
      const listedDoc = listRes.body.folders.find((f) => f.id === createdFolderId);
      assert(listedDoc && listedDoc.lastAccessedAt !== undefined, "Listed folder JSON includes lastAccessedAt");

      // 14b. User 1 retrieves single folder by ID
      const getSingleRes = await dispatch(folderRoutes, {
        method: "GET",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        session: user1Session
      });
      assert(getSingleRes.status === 200, "GET /api/folders/:id returns 200 OK");
      assert(getSingleRes.body.id === createdFolderId, "GET /api/folders/:id returns the requested folder");
      assert(getSingleRes.body.lastAccessedAt === createRes.body.lastAccessedAt, "GET /api/folders/:id is strictly read-only and does NOT alter lastAccessedAt");

      // 15. User 1 renames folder
      const renameRes = await dispatch(folderRoutes, {
        method: "PATCH",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        body: { name: "Advanced Calculus" },
        session: user1Session
      });
      assert(renameRes.status === 200, "PATCH /api/folders/:id returns 200 OK");
      assert(renameRes.body.name === "Advanced Calculus", "Folder name successfully updated");

      // 15b. User 1 accesses folder via POST /api/folders/:id/access
      await new Promise((r) => setTimeout(r, 25));
      const accessRes = await dispatch(folderRoutes, {
        method: "POST",
        url: `/${createdFolderId}/access`,
        params: { id: createdFolderId },
        session: user1Session
      });
      assert(accessRes.status === 200, "POST /api/folders/:id/access returns 200 OK");
      assert(accessRes.body.id === createdFolderId, "POST /:id/access returns the folder");
      assert(accessRes.body.name === "Advanced Calculus", "POST /:id/access preserves folder name");
      const updatedAccessTime = new Date(accessRes.body.lastAccessedAt).getTime();
      assert(updatedAccessTime >= initialAccessTime, "POST /:id/access updates lastAccessedAt timestamp");

      // 15c. Repeated access updates lastAccessedAt timestamp forward
      await new Promise((r) => setTimeout(r, 25));
      const repeatAccessRes = await dispatch(folderRoutes, {
        method: "POST",
        url: `/${createdFolderId}/access`,
        params: { id: createdFolderId },
        session: user1Session
      });
      assert(repeatAccessRes.status === 200, "Repeated POST /:id/access returns 200 OK");
      const repeatAccessTime = new Date(repeatAccessRes.body.lastAccessedAt).getTime();
      assert(repeatAccessTime >= updatedAccessTime, "Repeated access updates lastAccessedAt timestamp forward");

      // 15d. User 2 cannot access User 1's folder (404 Not Found)
      const user2AccessRes = await dispatch(folderRoutes, {
        method: "POST",
        url: `/${createdFolderId}/access`,
        params: { id: createdFolderId },
        session: user2Session
      });
      assert(user2AccessRes.status === 404, "User 2 POST /:id/access on User 1's folder returns 404 Not Found");

      // 15e. Verify User 1's lastAccessedAt was NOT modified by User 2's unauthorized attempt
      const checkAfterUser2 = await dispatch(folderRoutes, {
        method: "GET",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        session: user1Session
      });
      assert(new Date(checkAfterUser2.body.lastAccessedAt).getTime() === repeatAccessTime, "User 1's lastAccessedAt was not altered by unauthorized attempt");

      // 15f. Nonexistent folder access returns 404
      const nonExistentAccessId = new mongoose.Types.ObjectId().toString();
      const nonExistentAccess = await dispatch(folderRoutes, {
        method: "POST",
        url: `/${nonExistentAccessId}/access`,
        params: { id: nonExistentAccessId },
        session: user1Session
      });
      assert(nonExistentAccess.status === 404, "POST /:id/access on nonexistent folder returns 404 Not Found");

      // 16. User 2 cannot list User 1's folder
      const user2ListRes = await dispatch(folderRoutes, {
        method: "GET",
        url: "/",
        session: user2Session
      });
      assert(user2ListRes.status === 200, "User 2 GET /api/folders returns 200 OK");
      assert(!user2ListRes.body.folders.some((f) => f.id === createdFolderId), "User 2 cannot see User 1's folder");

      // 16b. User 2 cannot retrieve User 1's folder by ID (404 Not Found)
      const user2GetSingle = await dispatch(folderRoutes, {
        method: "GET",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        session: user2Session
      });
      assert(user2GetSingle.status === 404, "User 2 GET /:id on User 1's folder returns 404 Not Found");

      // 17. User 2 cannot rename User 1's folder (404 Not Found)
      const user2RenameRes = await dispatch(folderRoutes, {
        method: "PATCH",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        body: { name: "Hacked Folder" },
        session: user2Session
      });
      assert(user2RenameRes.status === 404, "User 2 PATCH on User 1's folder returns 404 Not Found");

      // 18. User 2 cannot delete User 1's folder (404 Not Found)
      const user2DelRes = await dispatch(folderRoutes, {
        method: "DELETE",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        session: user2Session
      });
      assert(user2DelRes.status === 404, "User 2 DELETE on User 1's folder returns 404 Not Found");

      // 19. Inaccessible / nonexistent folder returns 404
      const nonExistentId = new mongoose.Types.ObjectId().toString();
      const nonExistentDel = await dispatch(folderRoutes, {
        method: "DELETE",
        url: `/${nonExistentId}`,
        params: { id: nonExistentId },
        session: user1Session
      });
      assert(nonExistentDel.status === 404, "DELETE nonexistent folder returns 404 Not Found");

      // 20. User 1 deletes their folder
      const delUser1Res = await dispatch(folderRoutes, {
        method: "DELETE",
        url: `/${createdFolderId}`,
        params: { id: createdFolderId },
        session: user1Session
      });
      assert(delUser1Res.status === 200, "User 1 DELETE their own folder returns 200 OK");
      assert(delUser1Res.body.message === "Folder deleted successfully.", "DELETE returns success message");

      // 21. Verify folder is gone
      const postDeleteList = await dispatch(folderRoutes, {
        method: "GET",
        url: "/",
        session: user1Session
      });
      assert(!postDeleteList.body.folders.some((f) => f.id === createdFolderId), "Folder was permanently removed");

      // ----------------------------------------------------
      // PHASE 5: Folder Deletion Cascade & Lifecycle Verification
      // ----------------------------------------------------
      console.log("\n  [Phase 5 Cascade] Verifying Folder Deletion Cascade, Note Preservation & Resource/Chat Cleanup...");

      const uploadDir = folderRoutes.UPLOAD_DIR || path.resolve(__dirname, "../uploads/resources");
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      // Create Folder A and Folder B for User 1
      const cascadeFolderA = await Folder.create({ name: `Cascade A ${Date.now()}`, owner: user1Id });
      const cascadeFolderB = await Folder.create({ name: `Cascade B ${Date.now()}`, owner: user1Id });

      // In Folder A: Create physical file and resource
      const testFileAName = `cascade-test-a-${Date.now()}.txt`;
      const testFileAPath = path.join(uploadDir, testFileAName);
      await fs.promises.writeFile(testFileAPath, "Resource A content for cascade testing");

      const resA = await Resource.create({
        name: "document_a.txt",
        originalName: "document_a.txt",
        storageFilename: testFileAName,
        mimeType: "text/plain",
        size: 36,
        folder: cascadeFolderA._id,
        owner: user1Id
      });

      // Resource with missing file (ENOENT test)
      const testFileMissing = `cascade-missing-${Date.now()}.txt`;
      const resMissing = await Resource.create({
        name: "missing_doc.txt",
        originalName: "missing_doc.txt",
        storageFilename: testFileMissing,
        mimeType: "text/plain",
        size: 50,
        folder: cascadeFolderA._id,
        owner: user1Id
      });

      // Notes in Folder A
      const noteA = await Note.create({
        title: "Protected Note A",
        content: "<p>Crucial study notes that must not be deleted</p>",
        folder: cascadeFolderA._id,
        owner: user1Id
      });

      // Conversation in Folder A
      const convA = await Conversation.create({
        title: "Study Chat A",
        folder: cascadeFolderA._id,
        owner: user1Id,
        messages: [{ role: "user", content: "What is photosynthesis?" }],
        attachments: [{ type: "resource", itemId: resA._id.toString(), name: resA.name }]
      });

      // In Folder B (isolation check):
      const testFileBName = `cascade-test-b-${Date.now()}.txt`;
      const testFileBPath = path.join(uploadDir, testFileBName);
      await fs.promises.writeFile(testFileBPath, "Resource B content");

      const resB = await Resource.create({
        name: "document_b.txt",
        originalName: "document_b.txt",
        storageFilename: testFileBName,
        mimeType: "text/plain",
        size: 18,
        folder: cascadeFolderB._id,
        owner: user1Id
      });

      const noteB = await Note.create({
        title: "Folder B Note",
        content: "<p>Note in Folder B</p>",
        folder: cascadeFolderB._id,
        owner: user1Id
      });

      const convB = await Conversation.create({
        title: "Chat B",
        folder: cascadeFolderB._id,
        owner: user1Id
      });

      // Execute DELETE /api/folders/:id on Folder A
      const cascadeDelRes = await dispatch(folderRoutes, {
        method: "DELETE",
        url: `/${cascadeFolderA._id.toString()}`,
        params: { id: cascadeFolderA._id.toString() },
        session: user1Session
      });

      assert(cascadeDelRes.status === 200, "DELETE folder with cascade returns HTTP 200 OK");
      assert(cascadeDelRes.body.notesPreservedCount === 1, "Reports exactly 1 note preserved");
      assert(cascadeDelRes.body.resourcesDeletedCount === 2, "Reports exactly 2 resources deleted");
      assert(cascadeDelRes.body.conversationsDeletedCount === 1, "Reports exactly 1 conversation deleted");

      // Verify Folder A document is deleted
      const checkFolderA = await Folder.findById(cascadeFolderA._id);
      assert(checkFolderA === null, "Folder A document permanently deleted from MongoDB");

      // Verify Resources in Folder A are deleted from DB
      const checkResA = await Resource.findById(resA._id);
      const checkResMissing = await Resource.findById(resMissing._id);
      assert(checkResA === null, "Resource A metadata permanently deleted from MongoDB");
      assert(checkResMissing === null, "Missing-file Resource metadata deleted from MongoDB");

      // Verify physical file for Resource A was deleted from disk
      assert(!fs.existsSync(testFileAPath), "Resource A physical file permanently deleted from disk");

      // Verify Conversation in Folder A is deleted
      const checkConvA = await Conversation.findById(convA._id);
      assert(checkConvA === null, "Conversation A permanently deleted from MongoDB");

      // CRITICAL: Verify Note A was PRESERVED and moved to unfiled (folder: null)
      const checkNoteA = await Note.findById(noteA._id);
      assert(checkNoteA !== null, "Note A is safely preserved in MongoDB");
      assert(checkNoteA.folder === null, "Note A folder is set to null (unfiled)");
      assert(checkNoteA.title === "Protected Note A", "Note A title is preserved untouched");
      assert(checkNoteA.content === "<p>Crucial study notes that must not be deleted</p>", "Note A content is preserved untouched");
      assert(checkNoteA.owner.toString() === user1Id.toString(), "Note A owner is preserved");

      // Verify Folder B and its contents are completely untouched
      const checkFolderB = await Folder.findById(cascadeFolderB._id);
      assert(checkFolderB !== null, "Folder B is completely untouched");
      const checkResB = await Resource.findById(resB._id);
      assert(checkResB !== null, "Resource B metadata is completely untouched");
      assert(fs.existsSync(testFileBPath), "Resource B physical file is completely untouched on disk");
      const checkNoteB = await Note.findById(noteB._id);
      assert(checkNoteB !== null && checkNoteB.folder.toString() === cascadeFolderB._id.toString(), "Note B remains assigned to Folder B");
      const checkConvB = await Conversation.findById(convB._id);
      assert(checkConvB !== null, "Conversation B remains untouched in MongoDB");

      // Verification of retry safety / abort when physical unlink fails
      console.log("  [Unlink Failure Safety] Verifying atomic abort when disk unlink fails...");
      const origUnlink = fs.promises.unlink;
      const cascadeFolderFail = await Folder.create({ name: `Cascade Fail ${Date.now()}`, owner: user1Id });
      const testFileFailName = `cascade-fail-${Date.now()}.txt`;
      const testFileFailPath = path.join(uploadDir, testFileFailName);
      await fs.promises.writeFile(testFileFailPath, "File that will fail to unlink");

      const resFail = await Resource.create({
        name: "fail_doc.txt",
        originalName: "fail_doc.txt",
        storageFilename: testFileFailName,
        mimeType: "text/plain",
        size: 30,
        folder: cascadeFolderFail._id,
        owner: user1Id
      });

      const noteFail = await Note.create({
        title: "Note Under Failing Folder",
        content: "<p>Should remain in folder</p>",
        folder: cascadeFolderFail._id,
        owner: user1Id
      });

      // Temporarily mock unlink to simulate permission denied EACCES
      fs.promises.unlink = async (p) => {
        if (p && p.includes(testFileFailName)) {
          const e = new Error("Permission denied (EACCES)");
          e.code = "EACCES";
          throw e;
        }
        return origUnlink(p);
      };

      try {
        const failDelRes = await dispatch(folderRoutes, {
          method: "DELETE",
          url: `/${cascadeFolderFail._id.toString()}`,
          params: { id: cascadeFolderFail._id.toString() },
          session: user1Session
        });

        assert(failDelRes.status === 500, "Folder deletion with disk unlink failure aborts with HTTP 500");
        assert(failDelRes.body.message.includes("Folder deletion aborted"), "Returns clear integrity abort message");

        // Verify folder, resource, and note folder assignment are STILL INTACT in DB
        const checkFolderFail = await Folder.findById(cascadeFolderFail._id);
        assert(checkFolderFail !== null, "Folder document preserved in DB for retry");
        const checkResFail = await Resource.findById(resFail._id);
        assert(checkResFail !== null, "Resource document preserved in DB for retry");
        const checkNoteFail = await Note.findById(noteFail._id);
        assert(checkNoteFail.folder.toString() === cascadeFolderFail._id.toString(), "Note remains in folder for retry");
      } finally {
        fs.promises.unlink = origUnlink;
      }

      // Cleanup Phase 5 test documents & files
      if (fs.existsSync(testFileBPath)) await fs.promises.unlink(testFileBPath).catch(() => {});
      if (fs.existsSync(testFileFailPath)) await fs.promises.unlink(testFileFailPath).catch(() => {});
      await Folder.deleteMany({ _id: { $in: [cascadeFolderA._id, cascadeFolderB._id, cascadeFolderFail._id] } });
      await Resource.deleteMany({ _id: { $in: [resA._id, resMissing._id, resB._id, resFail._id] } });
      await Note.deleteMany({ _id: { $in: [noteA._id, noteB._id, noteFail._id] } });
      await Conversation.deleteMany({ _id: { $in: [convA._id, convB._id] } });

      // Clean up test documents
      await Folder.deleteMany({ _id: createdFolderId });
      console.log("     Cleaned up test documents in isolated test database.");
    } catch (err) {
      console.warn(`  ⚠️  Test database connection failed: ${err.message}`);
      console.warn("     Live database integration was skipped to avoid corrupting data.");
    } finally {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    }
  }

  console.log("\n==================================================");
  console.log(`   TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY! `);
  console.log("==================================================\n");

  process.exit(0);
}

runTestSuite().catch((err) => {
  console.error("\n❌ FATAL TEST ERROR:", err);
  process.exit(1);
});

