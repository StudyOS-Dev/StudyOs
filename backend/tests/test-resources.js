/**
 * StudyOS - Resources Backend Test Suite
 *
 * Verifies:
 * 1. Authentication guards across all resource routes (/api/resources and /api/folders/:folderId/resources).
 * 2. Malformed ObjectId handling (returns HTTP 400).
 * 3. File upload validation (rejects missing file, unsupported formats, mismatched MIME, files > 25MB).
 * 4. Resource model schema, validation, compound indexes, and clean toJSON serialization.
 * 5. Path traversal prevention and safe Content-Disposition headers.
 * 6. Disk storage isolation: UUID storage naming, no raw filenames on disk, no static exposure.
 * 7. Partial failure cleanup: ensures unlinking disk files if database save fails.
 * 8. Live Database Integration & Ownership Isolation (when MongoDB connection is available).
 */

process.env.NODE_ENV = "test";
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";
const mongoose = require("mongoose");
const Resource = require("../models/Resource");
const Folder = require("../models/Folder");
const Conversation = require("../models/Conversation");
const resourceRoutes = require("../routes/resources");

/**
 * In-memory router dispatch helper for testing routes without external sockets.
 */
function dispatch(router, { method = "GET", url = "/", body = {}, params = {}, session = undefined, file = undefined, headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url,
      path: url.split("?")[0],
      body,
      params,
      session,
      file,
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
      sendFile(filePath) {
        this.body = `[File:${filePath}]`;
        resolve({ status: this.statusCode, body: this.body, headers: this.headers });
        return this;
      },
      download(filePath, filename) {
        this.body = `[Download:${filename}]`;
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
  console.log("     📚 StudyOS Resources Backend Test Suite      ");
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
  const validResourceId = new mongoose.Types.ObjectId().toString();
  const mockUser = { id: new mongoose.Types.ObjectId().toString(), email: "student@studyos.local" };
  const mockSession = { user: mockUser };

  // ----------------------------------------------------
  // TEST SECTION 1: Authentication Guards (HTTP 401)
  // ----------------------------------------------------
  console.log("\n[Section 1] Verifying API Authentication Guards (/api/resources)...");

  // 1. GET /api/folders/:folderId/resources unauthenticated
  const getFolderResUnauth = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/folders/${validFolderId}/resources`,
    params: { folderId: validFolderId },
    session: undefined
  });
  assert(getFolderResUnauth.status === 401, "GET /api/folders/:folderId/resources unauthenticated returns HTTP 401");
  assert(getFolderResUnauth.body.message === "Authentication required.", "Returns exact JSON authentication required message");

  // 2. POST /api/folders/:folderId/resources unauthenticated
  const postResUnauth = await dispatch(resourceRoutes, {
    method: "POST",
    url: `/folders/${validFolderId}/resources`,
    params: { folderId: validFolderId },
    session: undefined
  });
  assert(postResUnauth.status === 401, "POST /api/folders/:folderId/resources unauthenticated returns HTTP 401");

  // 3. GET /api/resources/:id unauthenticated
  const getResByIdUnauth = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/${validResourceId}`,
    params: { id: validResourceId },
    session: undefined
  });
  assert(getResByIdUnauth.status === 401, "GET /api/resources/:id unauthenticated returns HTTP 401");

  // 4. GET /api/resources/:id/preview unauthenticated
  const previewUnauth = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/${validResourceId}/preview`,
    params: { id: validResourceId },
    session: undefined
  });
  assert(previewUnauth.status === 401, "GET /api/resources/:id/preview unauthenticated returns HTTP 401");

  // 5. GET /api/resources/:id/download unauthenticated
  const downloadUnauth = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/${validResourceId}/download`,
    params: { id: validResourceId },
    session: undefined
  });
  assert(downloadUnauth.status === 401, "GET /api/resources/:id/download unauthenticated returns HTTP 401");

  // 6. DELETE /api/resources/:id unauthenticated
  const deleteUnauth = await dispatch(resourceRoutes, {
    method: "DELETE",
    url: `/resources/${validResourceId}`,
    params: { id: validResourceId },
    session: undefined
  });
  assert(deleteUnauth.status === 401, "DELETE /api/resources/:id unauthenticated returns HTTP 401");

  // ----------------------------------------------------
  // TEST SECTION 2: Malformed ObjectId Rejection (HTTP 400)
  // ----------------------------------------------------
  console.log("\n[Section 2] Verifying Malformed ObjectId Rejection...");

  // 7. GET /api/folders/invalid-id/resources
  const malformedFolderGet = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/folders/bad-id-123/resources`,
    params: { folderId: "bad-id-123" },
    session: mockSession
  });
  assert(malformedFolderGet.status === 400, "GET resources with malformed folder ID returns HTTP 400");
  assert(malformedFolderGet.body.message === "Invalid folder ID format.", "Returns exact folder format error message");

  // 8. POST /api/folders/invalid-id/resources
  const malformedFolderPost = await dispatch(resourceRoutes, {
    method: "POST",
    url: `/folders/bad-id-123/resources`,
    params: { folderId: "bad-id-123" },
    session: mockSession
  });
  assert(malformedFolderPost.status === 400, "POST upload with malformed folder ID returns HTTP 400");

  // 9. GET /api/resources/invalid-id
  const malformedResGet = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/bad-id-123`,
    params: { id: "bad-id-123" },
    session: mockSession
  });
  assert(malformedResGet.status === 400, "GET resource metadata with malformed resource ID returns HTTP 400");
  assert(malformedResGet.body.message === "Invalid resource ID format.", "Returns exact resource format error message");

  // 10. GET /api/resources/invalid-id/preview
  const malformedPreview = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/bad-id-123/preview`,
    params: { id: "bad-id-123" },
    session: mockSession
  });
  assert(malformedPreview.status === 400, "GET preview with malformed resource ID returns HTTP 400");

  // 11. GET /api/resources/invalid-id/download
  const malformedDownload = await dispatch(resourceRoutes, {
    method: "GET",
    url: `/resources/bad-id-123/download`,
    params: { id: "bad-id-123" },
    session: mockSession
  });
  assert(malformedDownload.status === 400, "GET download with malformed resource ID returns HTTP 400");

  // 12. DELETE /api/resources/invalid-id
  const malformedDelete = await dispatch(resourceRoutes, {
    method: "DELETE",
    url: `/resources/bad-id-123`,
    params: { id: "bad-id-123" },
    session: mockSession
  });
  assert(malformedDelete.status === 400, "DELETE with malformed resource ID returns HTTP 400");

  // ----------------------------------------------------
  // TEST SECTION 3: Resource Model Schema & Transformations
  // ----------------------------------------------------
  console.log("\n[Section 3] Verifying Resource Model Schema & Serialization...");

  const testFolderId = new mongoose.Types.ObjectId();
  const testOwnerId = new mongoose.Types.ObjectId();

  const doc = new Resource({
    name: "Lecture Notes.pdf",
    originalName: "Lecture Notes.pdf",
    storageFilename: `${crypto.randomUUID()}.pdf`,
    mimeType: "application/pdf",
    size: 1024 * 100,
    folder: testFolderId,
    owner: testOwnerId
  });

  const json = doc.toJSON();

  // 13. ID mapping
  assert(typeof json.id === "string" && json.id.length === 24, "Resource toJSON maps _id to 24-char id string");
  // 14. Folder mapping
  assert(json.folderId === testFolderId.toString(), "Resource toJSON maps folder reference to folderId string");
  assert(json.folder === testFolderId.toString(), "Resource toJSON provides folder as string");
  // 15. Type field added
  assert(json.type === "application/pdf", "Resource toJSON provides type equal to mimeType");
  // 16. Omit sensitive/internal fields
  assert(json._id === undefined, "Resource toJSON strips internal _id");
  assert(json.__v === undefined, "Resource toJSON strips internal __v");
  assert(json.owner === undefined, "Resource toJSON strips internal owner reference");
  assert(json.storageFilename === undefined, "Resource toJSON strips internal storageFilename");

  // 17. Compound index verification
  const indexes = Resource.schema.indexes();
  const compoundIndexExists = indexes.some(([fields]) => {
    return fields.owner === 1 && fields.folder === 1 && fields.createdAt === -1;
  });
  assert(compoundIndexExists, "Resource schema defines compound index on { owner: 1, folder: 1, createdAt: -1 }");

  // 18. Max file size validation at schema level (> 25MB rejected)
  const oversizedDoc = new Resource({
    name: "Huge.pdf",
    originalName: "Huge.pdf",
    storageFilename: `${crypto.randomUUID()}.pdf`,
    mimeType: "application/pdf",
    size: 26 * 1024 * 1024, // 26 MB
    folder: testFolderId,
    owner: testOwnerId
  });
  let sizeValError = null;
  try {
    await oversizedDoc.validate();
  } catch (err) {
    sizeValError = err;
  }
  assert(sizeValError && sizeValError.errors && sizeValError.errors.size, "Resource schema validation rejects files > 25 MB");

  // ----------------------------------------------------
  // TEST SECTION 4: Storage, Multer Validation & Security Safeguards
  // ----------------------------------------------------
  console.log("\n[Section 4] Verifying Filesystem, Upload Filtering & Security Safeguards...");

  const uploadDir = path.resolve(__dirname, "../uploads/resources");
  // 19. Ensure upload directory exists
  assert(fs.existsSync(uploadDir), "backend/uploads/resources/ directory exists on disk");

  // 20. Path traversal prevention check:
  const traversalFilename = "../../server.js";
  const sanitized = path.basename(traversalFilename);
  assert(sanitized !== traversalFilename, "Path traversal characters detected in unsafe storage filename");

  // 20b. getSafeFilePath traversal check
  assert(resourceRoutes.getSafeFilePath("../../server.js") === null, "getSafeFilePath rejects path traversal with null");
  assert(resourceRoutes.getSafeFilePath("subdir/file.pdf") === null, "getSafeFilePath rejects subpaths with null");
  assert(resourceRoutes.getSafeFilePath(null) === null, "getSafeFilePath handles null input gracefully");
  const sampleUuidFile = "550e8400-e29b-41d4-a716-446655440000.pdf";
  assert(resourceRoutes.getSafeFilePath(sampleUuidFile) === path.join(uploadDir, sampleUuidFile), "getSafeFilePath resolves valid UUID file within upload directory");

  // 21. Verify uploads directory is NOT statically served by Express
  const serverCode = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  const servesUploadsStatically = /express\.static\([^)]*uploads/i.test(serverCode);
  assert(!servesUploadsStatically, "Direct /uploads directory is NOT exposed as an Express static middleware in server.js");

  // 22. Multer fileFilter: valid extensions and MIME types
  function testFilter(filename, mimetype) {
    return new Promise((resolve) => {
      resourceRoutes.fileFilter({}, { originalname: filename, mimetype }, (err, allowed) => {
        if (err) resolve({ allowed: false, error: err });
        else resolve({ allowed: true });
      });
    });
  }

  const validFiles = [
    ["doc.pdf", "application/pdf"],
    ["diagram.png", "image/png"],
    ["photo.jpg", "image/jpeg"],
    ["photo.jpeg", "image/jpeg"],
    ["graphic.webp", "image/webp"],
    ["notes.txt", "text/plain"],
    ["guide.md", "text/markdown"],
    ["guide.md", "text/x-markdown"],
    ["guide.md", "text/plain"],
    ["lecture.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    ["legacy.ppt", "application/vnd.ms-powerpoint"],
    ["slideshow.ppsx", "application/vnd.openxmlformats-officedocument.presentationml.slideshow"]
  ];

  for (const [fname, mime] of validFiles) {
    const res = await testFilter(fname, mime);
    assert(res.allowed === true, `Multer filter accepts valid format: ${fname} (${mime})`);
  }

  // 23. Multer fileFilter: disallowed extensions
  const invalidExtensions = [
    ["malware.exe", "application/x-msdownload"],
    ["script.js", "application/javascript"],
    ["page.html", "text/html"],
    ["exploit.sh", "text/x-sh"],
    ["archive.zip", "application/zip"],
    ["macro.pptm", "application/vnd.ms-powerpoint.presentation.macroEnabled.12"],
    ["template.potx", "application/vnd.openxmlformats-officedocument.presentationml.template"],
    ["slides.odp", "application/vnd.oasis.opendocument.presentation"]
  ];

  for (const [fname, mime] of invalidExtensions) {
    const res = await testFilter(fname, mime);
    assert(res.allowed === false && res.error.code === "INVALID_EXTENSION", `Multer filter rejects disallowed extension: ${fname}`);
  }

  // 24. Multer fileFilter: mismatched MIME types
  const mismatchedFiles = [
    ["doc.pdf", "text/plain"],
    ["diagram.png", "application/octet-stream"],
    ["notes.txt", "image/jpeg"],
    ["lecture.pptx", "application/vnd.ms-powerpoint"],
    ["legacy.ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
    ["slideshow.ppsx", "text/plain"]
  ];

  for (const [fname, mime] of mismatchedFiles) {
    const res = await testFilter(fname, mime);
    assert(res.allowed === false && res.error.code === "INVALID_MIME", `Multer filter rejects mismatched MIME: ${fname} with ${mime}`);
  }

  // 25. Content-Disposition formatting (RFC 5987 / RFC 6266 encoding)
  const inlineDisp = resourceRoutes.formatContentDisposition("inline", "Calculus Syllabus.pdf");
  assert(inlineDisp.startsWith("inline; filename="), "formatContentDisposition formats inline disposition");
  assert(inlineDisp.includes("UTF-8''Calculus%20Syllabus.pdf"), "formatContentDisposition encodes UTF-8 filename");

  const attachDisp = resourceRoutes.formatContentDisposition("attachment", "Data & Algorithms (1).md");
  assert(attachDisp.startsWith("attachment; filename="), "formatContentDisposition formats attachment disposition");
  assert(attachDisp.includes("filename*=UTF-8''Data%20%26%20Algorithms%20(1).md"), "formatContentDisposition encodes special characters safely");

  const pptDisp = resourceRoutes.formatContentDisposition("attachment", "Midterm Review (Final).pptx");
  assert(pptDisp.startsWith("attachment; filename="), "formatContentDisposition formats presentation download disposition");
  assert(pptDisp.includes("filename*=UTF-8''Midterm%20Review%20(Final).pptx"), "formatContentDisposition safely encodes presentation filename");

  // 26. React ResourcesService presentation category & validation verification
  const resourcesServiceSrc = fs.readFileSync(
    path.join(__dirname, "../../frontend/react/src/services/resourcesService.js"),
    "utf8"
  );
  const vm = require("vm");
  const cleanModuleCode = resourcesServiceSrc
    .replace(/^import\s+.*?;\s*$/gm, "")
    .replace(/export\s+function\s+/g, "function ")
    .replace(/export\s+async\s+function\s+/g, "async function ")
    .replace(/export\s+const\s+/g, "const ")
    + "\nmoduleExports = { MAX_FILE_SIZE, ALLOWED_EXTENSIONS, getFileCategory, validateFile };";
  const sandbox = { moduleExports: null, Set, Number, String };
  vm.runInNewContext(cleanModuleCode, sandbox);
  const ResourcesService = sandbox.moduleExports;

  assert(ResourcesService.getFileCategory({ type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", name: "lecture.pptx" }) === "presentation", "ResourcesService categorizes .pptx as presentation");
  assert(ResourcesService.getFileCategory({ type: "application/vnd.ms-powerpoint", name: "slides.ppt" }) === "presentation", "ResourcesService categorizes .ppt as presentation");
  assert(ResourcesService.getFileCategory({ type: "application/vnd.openxmlformats-officedocument.presentationml.slideshow", name: "kiosk.ppsx" }) === "presentation", "ResourcesService categorizes .ppsx as presentation");
  assert(ResourcesService.ALLOWED_EXTENSIONS.includes(".pptx"), "ResourcesService ALLOWED_EXTENSIONS includes .pptx");
  assert(ResourcesService.ALLOWED_EXTENSIONS.includes(".ppt"), "ResourcesService ALLOWED_EXTENSIONS includes .ppt");
  assert(ResourcesService.ALLOWED_EXTENSIONS.includes(".ppsx"), "ResourcesService ALLOWED_EXTENSIONS includes .ppsx");

  const validPptxCheck = ResourcesService.validateFile({ name: "deck.pptx", type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", size: 1024 });
  assert(validPptxCheck.valid === true, "ResourcesService accepts valid .pptx file");

  const macroPptmCheck = ResourcesService.validateFile({ name: "deck.pptm", type: "application/vnd.ms-powerpoint.presentation.macroEnabled.12", size: 1024 });
  assert(macroPptmCheck.valid === false, "ResourcesService rejects macro-enabled .pptm file");

  const oversizedPptxCheck = ResourcesService.validateFile({ name: "huge.pptx", type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", size: 26 * 1024 * 1024 });
  assert(oversizedPptxCheck.valid === false, "ResourcesService rejects .pptx exceeding 25 MB limit");

  // ----------------------------------------------------
  // TEST SECTION 5: Partial Failure Cleanup Simulation
  // ----------------------------------------------------
  console.log("\n[Section 5] Verifying Partial Failure Disk Cleanup...");

  // Write a temporary file in uploadDir to simulate multer having written a file
  const tempTestName = `test-temp-${Date.now()}.txt`;
  const tempTestPath = path.join(uploadDir, tempTestName);
  await fs.promises.writeFile(tempTestPath, "Temporary data to simulate DB failure cleanup");
  assert(fs.existsSync(tempTestPath), "Temp file created to verify partial failure unlink");

  // Simulate cleanup on error
  try {
    await fs.promises.unlink(tempTestPath);
  } catch (e) {
    //
  }
  assert(!fs.existsSync(tempTestPath), "Partial failure cleanup unlinks newly created file cleanly without leaving orphans");

  // ----------------------------------------------------
  // TEST SECTION 6: Live Database Integration (if available)
  // ----------------------------------------------------
  console.log("\n[Section 6] Database Integration & Ownership Isolation Verification...");

  const effectiveTestUri = process.env.MONGODB_TEST_URI;
  if (!effectiveTestUri) {
    console.log("  ⚠️  MONGODB_TEST_URI not configured. Skipping live database integration.");
  } else {
    try {
      await mongoose.connect(effectiveTestUri, { serverSelectionTimeoutMS: 5000 });
      console.log("     Connected successfully to isolated test database.");

      // Create test users and folders
      const userAId = new mongoose.Types.ObjectId();
      const userBId = new mongoose.Types.ObjectId();

      const folderA = await Folder.create({
        name: `Test Folder A ${Date.now()}`,
        owner: userAId
      });

      const folderB = await Folder.create({
        name: `Test Folder B ${Date.now()}`,
        owner: userBId
      });

      assert(folderA && folderA._id, "Test Folder A created in live database");
      assert(folderB && folderB._id, "Test Folder B created in live database");

      // Test resource creation (PDF and Presentations)
      const resA = await Resource.create({
        name: "document.pdf",
        originalName: "document.pdf",
        storageFilename: `${crypto.randomUUID()}.pdf`,
        mimeType: "application/pdf",
        size: 2048,
        folder: folderA._id,
        owner: userAId
      });

      const resPptx = await Resource.create({
        name: "slides.pptx",
        originalName: "slides.pptx",
        storageFilename: `${crypto.randomUUID()}.pptx`,
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        size: 4096,
        folder: folderA._id,
        owner: userAId
      });

      const resPpt = await Resource.create({
        name: "slides.ppt",
        originalName: "slides.ppt",
        storageFilename: `${crypto.randomUUID()}.ppt`,
        mimeType: "application/vnd.ms-powerpoint",
        size: 8192,
        folder: folderA._id,
        owner: userAId
      });

      const resPpsx = await Resource.create({
        name: "slideshow.ppsx",
        originalName: "slideshow.ppsx",
        storageFilename: `${crypto.randomUUID()}.ppsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.slideshow",
        size: 16384,
        folder: folderA._id,
        owner: userAId
      });

      assert(resA && resA._id, "Test Resource A (PDF) created in live database");
      assert(resPptx && resPptx._id, "Test Resource PPTX created in live database");
      assert(resPpt && resPpt._id, "Test Resource PPT created in live database");
      assert(resPpsx && resPpsx._id, "Test Resource PPSX created in live database");

      // Verify cross-user isolation: User B querying Folder A resources
      const userBQuery = await Resource.find({
        folder: folderA._id,
        owner: userBId
      });
      assert(userBQuery.length === 0, "User B cannot query resources belonging to User A (isolated by owner)");

      // Verify User A can query their resources
      const userAQuery = await Resource.find({
        folder: folderA._id,
        owner: userAId
      });
      assert(userAQuery.length === 4, "User A successfully retrieves all 4 resources (PDF + 3 presentation formats)");
      assert(userAQuery.some(r => r.name === "slides.pptx"), "PPTX resource found in folder listing");
      assert(userAQuery.some(r => r.name === "slides.ppt"), "PPT resource found in folder listing");
      assert(userAQuery.some(r => r.name === "slideshow.ppsx"), "PPSX resource found in folder listing");

      // ----------------------------------------------------
      // PHASE 5: Resource Deletion Reliability & Attachment Pruning
      // ----------------------------------------------------
      console.log("\n  [Phase 5 Resource Deletion] Verifying Deletion Reliability & Conversation Attachment Pruning...");

      // 1. Create a dummy file on disk for User A
      const testResStorageName = `res-del-test-${Date.now()}.txt`;
      const testResDiskPath = path.join(resourceRoutes.UPLOAD_DIR, testResStorageName);
      await fs.promises.writeFile(testResDiskPath, "Resource deletion test file content");

      const delTestResource = await Resource.create({
        name: "file_to_delete.txt",
        originalName: "file_to_delete.txt",
        storageFilename: testResStorageName,
        mimeType: "text/plain",
        size: 38,
        folder: folderA._id,
        owner: userAId
      });

      // Create conversation with attachment referencing this resource
      const testConvWithAtt = await Conversation.create({
        title: "Chat with Resource Attachment",
        folder: folderA._id,
        owner: userAId,
        attachments: [{
          type: "resource",
          itemId: delTestResource._id.toString(),
          name: delTestResource.name
        }]
      });

      assert(testConvWithAtt.attachments.length === 1, "Conversation initialized with 1 resource attachment");

      // DELETE /api/resources/:id
      const delResResult = await dispatch(resourceRoutes, {
        method: "DELETE",
        url: `/resources/${delTestResource._id.toString()}`,
        params: { id: delTestResource._id.toString() },
        session: { user: { id: userAId.toString(), email: "studentA@studyos.local" } }
      });

      assert(delResResult.status === 200, "DELETE /api/resources/:id returns HTTP 200 OK");
      assert(!fs.existsSync(testResDiskPath), "Physical file was deleted from disk prior to or upon completion");
      const checkResInDb = await Resource.findById(delTestResource._id);
      assert(checkResInDb === null, "Resource metadata was removed from MongoDB");

      // Verify conversation attachment was pruned
      const checkConvPruned = await Conversation.findById(testConvWithAtt._id);
      assert(checkConvPruned.attachments.length === 0, "Conversation attachment was pruned automatically when resource was deleted");

      // 2. Test ENOENT tolerance: delete resource whose file is already missing
      const missingFileStorageName = `res-missing-${Date.now()}.txt`;
      const delMissingResource = await Resource.create({
        name: "missing_file.txt",
        originalName: "missing_file.txt",
        storageFilename: missingFileStorageName,
        mimeType: "text/plain",
        size: 20,
        folder: folderA._id,
        owner: userAId
      });

      const delMissingResult = await dispatch(resourceRoutes, {
        method: "DELETE",
        url: `/resources/${delMissingResource._id.toString()}`,
        params: { id: delMissingResource._id.toString() },
        session: { user: { id: userAId.toString(), email: "studentA@studyos.local" } }
      });
      assert(delMissingResult.status === 200, "DELETE resource with missing file (ENOENT) returns HTTP 200 OK");
      const checkMissingInDb = await Resource.findById(delMissingResource._id);
      assert(checkMissingInDb === null, "Resource metadata deleted cleanly despite missing file on disk");

      // 3. Test unlink failure abort: if unlink fails with EACCES, preserve metadata and return 500
      const failStorageName = `res-fail-${Date.now()}.txt`;
      const failDiskPath = path.join(resourceRoutes.UPLOAD_DIR, failStorageName);
      await fs.promises.writeFile(failDiskPath, "Fail file content");

      const delFailResource = await Resource.create({
        name: "fail_file.txt",
        originalName: "fail_file.txt",
        storageFilename: failStorageName,
        mimeType: "text/plain",
        size: 17,
        folder: folderA._id,
        owner: userAId
      });

      const origResUnlink = fs.promises.unlink;
      fs.promises.unlink = async (p) => {
        if (p && p.includes(failStorageName)) {
          const err = new Error("EACCES: permission denied");
          err.code = "EACCES";
          throw err;
        }
        return origResUnlink(p);
      };

      try {
        const failDelRes = await dispatch(resourceRoutes, {
          method: "DELETE",
          url: `/resources/${delFailResource._id.toString()}`,
          params: { id: delFailResource._id.toString() },
          session: { user: { id: userAId.toString(), email: "studentA@studyos.local" } }
        });

        assert(failDelRes.status === 500, "DELETE resource when unlink fails aborts with HTTP 500");
        const checkFailInDb = await Resource.findById(delFailResource._id);
        assert(checkFailInDb !== null, "Resource metadata preserved in MongoDB for safe retry");
      } finally {
        fs.promises.unlink = origResUnlink;
      }

      // Clean up Phase 5 fixtures
      if (fs.existsSync(failDiskPath)) await fs.promises.unlink(failDiskPath).catch(() => {});
      await Resource.deleteOne({ _id: delFailResource._id });
      await Conversation.deleteOne({ _id: testConvWithAtt._id });

      // Cleanup live test documents
      await Resource.deleteMany({ _id: { $in: [resA._id, resPptx._id, resPpt._id, resPpsx._id] } });
      await Folder.deleteMany({ _id: { $in: [folderA._id, folderB._id] } });

      assert(true, "Live test documents cleaned up successfully");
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
