/**
 * StudyOS - Phase 5 System Cleanup & Integrity Test Suite
 *
 * Verifies:
 * 1. Orphaned Resource Files Cleanup Utility (dry-run safety, execution mode, dotfile ignore, active file protection).
 * 2. Legacy Browser Storage Cleanup (removes studyos_chats_*, folders, studyos_resources_db; preserves currentUser, notes backups, migration flags).
 * 3. End-to-End Multi-User Folder Deletion Cascade (Note preservation, file deletion, conversation deletion, strict tenant isolation).
 */

process.env.NODE_ENV = "test";
const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
process.env.NODE_ENV = "test";

const mongoose = require("mongoose");
const Folder = require("../models/Folder");
const Resource = require("../models/Resource");
const Note = require("../models/Note");
const Conversation = require("../models/Conversation");
const folderRoutes = require("../routes/folders");
const { scanAndCleanupOrphans, formatBytes } = require("../scripts/cleanup-orphans");

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedTests++;
  console.log(`  ✅ PASS: ${message}`);
}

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
        this.body = data;
        resolve({ status: this.statusCode, headers: this.headers, body: this.body });
      },
      setHeader(k, v) {
        this.headers[k.toLowerCase()] = v;
      }
    };

    const next = (err) => {
      if (err) return reject(err);
      resolve({ status: res.statusCode, headers: res.headers, body: res.body });
    };

    router(req, res, next);
  });
}

async function runTestSuite() {
  console.log("==================================================");
  console.log("   🧹 StudyOS Phase 5 System Integrity Test Suite  ");
  console.log("==================================================");

  // ----------------------------------------------------
  // TEST SECTION 1: Orphaned Resource Files Cleanup Utility
  // ----------------------------------------------------
  console.log("\n[Section 1] Verifying Orphaned Files Cleanup Utility...");

  const effectiveTestUri = process.env.MONGODB_TEST_URI;
  if (!effectiveTestUri) {
    console.warn("  ⚠️  MONGODB_TEST_URI not configured. Skipping live tests.");
    return;
  }

  await mongoose.connect(effectiveTestUri, { serverSelectionTimeoutMS: 5000 });
  console.log("     Connected successfully to isolated test database.");

  // Create isolated temp upload dir for testing
  const tempTestUploadDir = path.resolve(__dirname, `../uploads/test-phase5-${Date.now()}`);
  if (!fs.existsSync(tempTestUploadDir)) {
    fs.mkdirSync(tempTestUploadDir, { recursive: true });
  }

  try {
    // 1. Format bytes utility
    assert(formatBytes(0) === "0 B", "formatBytes(0) returns '0 B'");
    assert(formatBytes(1024) === "1.00 KB", "formatBytes(1024) returns '1.00 KB'");
    assert(formatBytes(1048576) === "1.00 MB", "formatBytes(1048576) returns '1.00 MB'");

    // 2. Setup mock files:
    // - activeFile: in MongoDB
    // - orphanFile: on disk, NOT in MongoDB
    // - .gitkeep: dotfile, should be ignored
    const activeFileName = `active-resource-${Date.now()}.txt`;
    const orphanFileName = `orphan-resource-${Date.now()}.txt`;
    const dotFileName = `.gitkeep`;

    await fs.promises.writeFile(path.join(tempTestUploadDir, activeFileName), "Active resource content");
    await fs.promises.writeFile(path.join(tempTestUploadDir, orphanFileName), "Orphan resource content that was abandoned");
    await fs.promises.writeFile(path.join(tempTestUploadDir, dotFileName), "");

    const testFolder = await Folder.create({ name: `Test Folder ${Date.now()}`, owner: new mongoose.Types.ObjectId() });
    const activeResource = await Resource.create({
      name: "active_resource.txt",
      originalName: "active_resource.txt",
      storageFilename: activeFileName,
      mimeType: "text/plain",
      size: 23,
      folder: testFolder._id,
      owner: testFolder.owner
    });

    // 3. Test DRY-RUN mode (deleteOrphans: false)
    const dryRunReport = await scanAndCleanupOrphans({
      deleteOrphans: false,
      uploadDir: tempTestUploadDir
    });

    assert(dryRunReport.dryRun === true, "Dry-run report confirms dryRun: true");
    assert(dryRunReport.totalDiskFiles === 2, "Scans only regular files (excludes dotfile .gitkeep)");
    assert(dryRunReport.orphanedCount === 1, "Correctly identifies exactly 1 orphaned file");
    assert(dryRunReport.orphanedFiles[0].filename === orphanFileName, "Identified correct orphaned filename");
    assert(dryRunReport.orphanedFiles[0].deleted === undefined, "Dry run does NOT set deleted flag");
    assert(fs.existsSync(path.join(tempTestUploadDir, orphanFileName)), "Dry-run preserves orphaned file on disk");
    assert(fs.existsSync(path.join(tempTestUploadDir, activeFileName)), "Dry-run preserves active file on disk");

    // 4. Test EXECUTION mode (deleteOrphans: true)
    const execReport = await scanAndCleanupOrphans({
      deleteOrphans: true,
      uploadDir: tempTestUploadDir
    });

    assert(execReport.dryRun === false, "Execution report confirms dryRun: false");
    assert(execReport.orphanedCount === 1, "Detects 1 orphan to delete");
    assert(execReport.orphanedFiles[0].deleted === true, "Marks orphaned file as deleted");
    assert(!fs.existsSync(path.join(tempTestUploadDir, orphanFileName)), "Orphaned file permanently removed from disk");
    assert(fs.existsSync(path.join(tempTestUploadDir, activeFileName)), "Active MongoDB file is completely untouched on disk");
    assert(fs.existsSync(path.join(tempTestUploadDir, dotFileName)), "Dotfile .gitkeep is preserved");

    // 5. Subsequent run detects 0 orphans
    const secondReport = await scanAndCleanupOrphans({
      deleteOrphans: false,
      uploadDir: tempTestUploadDir
    });
    assert(secondReport.orphanedCount === 0, "Subsequent scan reports 0 orphaned files");

    // Clean up Section 1 fixtures
    await Resource.deleteOne({ _id: activeResource._id });
    await Folder.deleteOne({ _id: testFolder._id });
    if (fs.existsSync(path.join(tempTestUploadDir, activeFileName))) {
      await fs.promises.unlink(path.join(tempTestUploadDir, activeFileName));
    }
    if (fs.existsSync(path.join(tempTestUploadDir, dotFileName))) {
      await fs.promises.unlink(path.join(tempTestUploadDir, dotFileName));
    }
    fs.rmdirSync(tempTestUploadDir);

    // ----------------------------------------------------
    // TEST SECTION 2: Legacy Browser Storage Cleanup Logic
    // ----------------------------------------------------
    console.log("\n[Section 2] Verifying Legacy Browser Storage Cleanup Logic...");

    // Mock browser environment
    const mockStorage = new Map();
    const fakeLocalStorage = {
      getItem: (k) => (mockStorage.has(k) ? mockStorage.get(k) : null),
      setItem: (k, v) => mockStorage.set(k, String(v)),
      removeItem: (k) => mockStorage.delete(k)
    };

    let deletedDatabaseName = null;
    const fakeIndexedDB = {
      deleteDatabase: (dbName) => {
        deletedDatabaseName = dbName;
        return { onerror: null, onsuccess: null };
      }
    };

    // Populate mock storage with legacy and modern keys
    const testUser = { id: "user_123", email: "student@test.local" };
    fakeLocalStorage.setItem(`studyos_chats_${testUser.email}`, JSON.stringify([{ id: "conv_old" }]));
    fakeLocalStorage.setItem("studyos_chats", JSON.stringify([{ id: "conv_unscoped" }]));
    fakeLocalStorage.setItem("folders", JSON.stringify([{ id: "folder_old" }]));

    // Keys that MUST BE PRESERVED:
    fakeLocalStorage.setItem("currentUser", JSON.stringify(testUser));
    fakeLocalStorage.setItem(`studyos_notes_${testUser.email}`, JSON.stringify([{ id: "note_1" }]));
    fakeLocalStorage.setItem(`studyos_notes_backup_${testUser.email}`, JSON.stringify([{ id: "note_backup" }]));
    fakeLocalStorage.setItem(`studyos_notes_migrated_${testUser.email}`, "true");

    // Simulate cleanupLegacyBrowserStorage
    function runStorageCleanup(user, storage, idb) {
      if (storage) {
        if (user && user.email) {
          const legacyChatKey = "studyos_chats_" + user.email;
          if (storage.getItem(legacyChatKey) !== null) storage.removeItem(legacyChatKey);
        }
        if (storage.getItem("studyos_chats") !== null) storage.removeItem("studyos_chats");
        if (storage.getItem("folders") !== null) storage.removeItem("folders");
      }
      if (idb && typeof idb.deleteDatabase === "function") {
        idb.deleteDatabase("studyos_resources_db");
      }
    }

    runStorageCleanup(testUser, fakeLocalStorage, fakeIndexedDB);

    // Assertions for legacy cleanup
    assert(fakeLocalStorage.getItem(`studyos_chats_${testUser.email}`) === null, "Purged legacy studyos_chats_<email>");
    assert(fakeLocalStorage.getItem("studyos_chats") === null, "Purged legacy unscoped studyos_chats");
    assert(fakeLocalStorage.getItem("folders") === null, "Purged legacy localStorage.folders");
    assert(deletedDatabaseName === "studyos_resources_db", "Purged legacy IndexedDB 'studyos_resources_db'");

    // Assertions for preserved keys
    assert(fakeLocalStorage.getItem("currentUser") !== null, "Preserved 'currentUser' in localStorage");
    assert(fakeLocalStorage.getItem(`studyos_notes_${testUser.email}`) !== null, "Preserved 'studyos_notes_<email>' cache");
    assert(fakeLocalStorage.getItem(`studyos_notes_backup_${testUser.email}`) !== null, "Preserved 'studyos_notes_backup_<email>'");
    assert(fakeLocalStorage.getItem(`studyos_notes_migrated_${testUser.email}`) === "true", "Preserved 'studyos_notes_migrated_<email>' flag");

    // ----------------------------------------------------
    // TEST SECTION 3: End-to-End Multi-User Folder Cascade
    // ----------------------------------------------------
    console.log("\n[Section 3] Verifying End-to-End Multi-User Folder Deletion Cascade...");

    const userAId = new mongoose.Types.ObjectId();
    const userBId = new mongoose.Types.ObjectId();
    const sessionA = { user: { id: userAId.toString(), email: "userA@studyos.local" } };
    const sessionB = { user: { id: userBId.toString(), email: "userB@studyos.local" } };

    const folderA = await Folder.create({ name: "User A Anatomy", owner: userAId });
    const folderB = await Folder.create({ name: "User B Physics", owner: userBId });

    const uploadBase = folderRoutes.UPLOAD_DIR || path.resolve(__dirname, "../uploads/resources");
    if (!fs.existsSync(uploadBase)) fs.mkdirSync(uploadBase, { recursive: true });

    // User A resources & disk files
    const resA1File = `e2e-a1-${Date.now()}.txt`;
    const resA2File = `e2e-a2-${Date.now()}.txt`;
    await fs.promises.writeFile(path.join(uploadBase, resA1File), "Anatomy slides 1");
    await fs.promises.writeFile(path.join(uploadBase, resA2File), "Anatomy slides 2");

    const resA1 = await Resource.create({
      name: "slides1.txt",
      originalName: "slides1.txt",
      storageFilename: resA1File,
      mimeType: "text/plain",
      size: 16,
      folder: folderA._id,
      owner: userAId
    });

    const resA2 = await Resource.create({
      name: "slides2.txt",
      originalName: "slides2.txt",
      storageFilename: resA2File,
      mimeType: "text/plain",
      size: 16,
      folder: folderA._id,
      owner: userAId
    });

    // User A notes
    const noteA1 = await Note.create({
      title: "Musculoskeletal Notes",
      content: "<p>Bones and muscles</p>",
      folder: folderA._id,
      owner: userAId
    });

    const noteA2 = await Note.create({
      title: "Cardiovascular Notes",
      content: "<p>Heart and vessels</p>",
      folder: folderA._id,
      owner: userAId
    });

    // User A conversation with attachments
    const convA = await Conversation.create({
      title: "Anatomy Review",
      folder: folderA._id,
      owner: userAId,
      messages: [{ role: "user", content: "Review bones" }],
      attachments: [
        { type: "resource", itemId: resA1._id.toString(), name: resA1.name },
        { type: "note", itemId: noteA1._id.toString(), name: noteA1.title }
      ]
    });

    // User B resource, note, conversation
    const resBFile = `e2e-b-${Date.now()}.txt`;
    await fs.promises.writeFile(path.join(uploadBase, resBFile), "Physics formula sheet");

    const resB = await Resource.create({
      name: "formulas.txt",
      originalName: "formulas.txt",
      storageFilename: resBFile,
      mimeType: "text/plain",
      size: 22,
      folder: folderB._id,
      owner: userBId
    });

    const noteB = await Note.create({
      title: "Kinematics Notes",
      content: "<p>Velocity and acceleration</p>",
      folder: folderB._id,
      owner: userBId
    });

    const convB = await Conversation.create({
      title: "Physics Problem Solving",
      folder: folderB._id,
      owner: userBId,
      messages: [{ role: "user", content: "Solve projectile motion" }]
    });

    // User A deletes folder A
    const delResult = await dispatch(folderRoutes, {
      method: "DELETE",
      url: `/${folderA._id.toString()}`,
      params: { id: folderA._id.toString() },
      session: sessionA
    });

    assert(delResult.status === 200, "DELETE /api/folders/:id returns HTTP 200 OK");
    assert(delResult.body.notesPreservedCount === 2, "Response reports 2 notes preserved");
    assert(delResult.body.resourcesDeletedCount === 2, "Response reports 2 resources deleted");
    assert(delResult.body.conversationsDeletedCount === 1, "Response reports 1 conversation deleted");

    // Check User A's folder is gone
    const checkFolderA = await Folder.findById(folderA._id);
    assert(checkFolderA === null, "Folder A is deleted from MongoDB");

    // Check User A's resources are gone from MongoDB
    const checkResA1 = await Resource.findById(resA1._id);
    const checkResA2 = await Resource.findById(resA2._id);
    assert(checkResA1 === null && checkResA2 === null, "User A resources deleted from MongoDB");

    // Check User A's physical files are gone from disk
    assert(!fs.existsSync(path.join(uploadBase, resA1File)), "Physical file 1 unlinked from disk");
    assert(!fs.existsSync(path.join(uploadBase, resA2File)), "Physical file 2 unlinked from disk");

    // Check User A's conversation is deleted
    const checkConvA = await Conversation.findById(convA._id);
    assert(checkConvA === null, "User A conversation deleted from MongoDB");

    // Check User A's notes are PRESERVED and unfiled (folder: null)
    const checkNoteA1 = await Note.findById(noteA1._id);
    const checkNoteA2 = await Note.findById(noteA2._id);
    assert(checkNoteA1 !== null && checkNoteA1.folder === null, "Note A1 preserved with folder === null");
    assert(checkNoteA2 !== null && checkNoteA2.folder === null, "Note A2 preserved with folder === null");
    assert(checkNoteA1.title === "Musculoskeletal Notes", "Note A1 title preserved");
    assert(checkNoteA2.title === "Cardiovascular Notes", "Note A2 title preserved");
    assert(checkNoteA1.content === "<p>Bones and muscles</p>", "Note A1 content preserved");

    // Check User B's data is 100% UNTOUCHED
    const checkFolderB = await Folder.findById(folderB._id);
    assert(checkFolderB !== null, "User B folder B untouched in MongoDB");
    const checkResB = await Resource.findById(resB._id);
    assert(checkResB !== null, "User B resource B untouched in MongoDB");
    assert(fs.existsSync(path.join(uploadBase, resBFile)), "User B physical file untouched on disk");
    const checkNoteB = await Note.findById(noteB._id);
    assert(checkNoteB !== null && checkNoteB.folder.toString() === folderB._id.toString(), "User B note remains filed in folder B");
    const checkConvB = await Conversation.findById(convB._id);
    assert(checkConvB !== null, "User B conversation untouched in MongoDB");

    // Teardown
    if (fs.existsSync(path.join(uploadBase, resBFile))) {
      await fs.promises.unlink(path.join(uploadBase, resBFile)).catch(() => {});
    }
    await Folder.deleteMany({ _id: folderB._id });
    await Resource.deleteMany({ _id: resB._id });
    await Note.deleteMany({ _id: { $in: [noteA1._id, noteA2._id, noteB._id] } });
    await Conversation.deleteMany({ _id: convB._id });
    console.log("     Cleaned up all live Phase 5 test documents.");

  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }

  console.log("\n==================================================");
  console.log(`   TEST SUMMARY: ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY! `);
  console.log("==================================================\n");

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("\n❌ Phase 5 Test Suite Failure:", err);
  process.exit(1);
});

