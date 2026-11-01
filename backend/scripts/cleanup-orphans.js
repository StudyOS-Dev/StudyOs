/**
 * StudyOS - Orphaned Resource Files Cleanup Utility
 *
 * Scans the physical upload directory (backend/uploads/resources/) and cross-references
 * every file against active storageFilename records in MongoDB.
 *
 * Default mode: DRY-RUN (safe read-only inspection; deletes nothing).
 * Execution mode: Pass '--delete' or '-d' to permanently remove orphaned files.
 *
 * Usage:
 *   node backend/scripts/cleanup-orphans.js          # Dry-run
 *   node backend/scripts/cleanup-orphans.js --delete # Permanently remove orphans
 */

const path = require("path");
const fs = require("fs");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const Resource = require("../models/Resource");

const UPLOAD_DIR = path.resolve(__dirname, "../uploads/resources");

/**
 * Format bytes into human-readable string
 */
function formatBytes(bytes) {
  if (typeof bytes !== "number" || isNaN(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}

/**
 * Core scanning and cleanup logic.
 *
 * @param {Object} options
 * @param {boolean} options.deleteOrphans - If true, unlink detected orphaned files
 * @param {string} [options.uploadDir] - Custom upload directory (for testing)
 * @returns {Promise<{
 *   totalDiskFiles: number,
 *   activeDbFiles: number,
 *   orphanedCount: number,
 *   orphanedFiles: Array<{ filename: string, size: number, deleted?: boolean, error?: string }>,
 *   reclaimedBytes: number,
 *   dryRun: boolean
 * }>}
 */
async function scanAndCleanupOrphans(options = {}) {
  const isDeleteMode = Boolean(options.deleteOrphans);
  const targetDir = options.uploadDir || UPLOAD_DIR;

  if (!fs.existsSync(targetDir)) {
    return {
      totalDiskFiles: 0,
      activeDbFiles: 0,
      orphanedCount: 0,
      orphanedFiles: [],
      reclaimedBytes: 0,
      dryRun: !isDeleteMode
    };
  }

  // 1. Fetch all active storageFilename entries from MongoDB
  const activeFilenames = await Resource.distinct("storageFilename");
  const activeSet = new Set(activeFilenames.filter(Boolean));

  // 2. Read all files in the target directory
  const dirEntries = await fs.promises.readdir(targetDir, { withFileTypes: true });

  const diskFiles = [];
  for (const entry of dirEntries) {
    // Only examine regular files, skipping dotfiles (e.g. .gitkeep) and directories
    if (entry.isFile() && !entry.name.startsWith(".")) {
      const filePath = path.join(targetDir, entry.name);
      try {
        const stat = await fs.promises.stat(filePath);
        diskFiles.push({ filename: entry.name, fullPath: filePath, size: stat.size });
      } catch (statErr) {
        // If file disappeared between readdir and stat, ignore
      }
    }
  }

  // 3. Identify files on disk with no matching MongoDB metadata
  const orphaned = [];
  let totalOrphanBytes = 0;

  for (const file of diskFiles) {
    if (!activeSet.has(file.filename)) {
      orphaned.push(file);
      totalOrphanBytes += file.size;
    }
  }

  // 4. In delete mode, safely unlink each orphaned file
  const results = [];
  let reclaimedBytes = 0;

  for (const orphan of orphaned) {
    const item = {
      filename: orphan.filename,
      size: orphan.size
    };

    if (isDeleteMode) {
      try {
        await fs.promises.unlink(orphan.fullPath);
        item.deleted = true;
        reclaimedBytes += orphan.size;
      } catch (unlinkErr) {
        item.deleted = false;
        item.error = unlinkErr.message;
      }
    }

    results.push(item);
  }

  return {
    totalDiskFiles: diskFiles.length,
    activeDbFiles: activeSet.size,
    orphanedCount: orphaned.length,
    orphanedFiles: results,
    reclaimedBytes: isDeleteMode ? reclaimedBytes : totalOrphanBytes,
    dryRun: !isDeleteMode
  };
}

/**
 * CLI execution entrypoint
 */
async function main() {
  const args = process.argv.slice(2);
  const isDeleteMode = args.includes("--delete") || args.includes("-d");

  const uri = process.env.NODE_ENV === "test"
    ? process.env.MONGODB_TEST_URI
    : (process.env.MONGODB_URI || process.env.MONGODB_TEST_URI);

  if (!uri) {
    console.error("❌ StudyOS Cleanup Error: MONGODB_URI (or MONGODB_TEST_URI) is not configured in .env.");
    process.exit(1);
  }

  console.log("=================================================");
  console.log("  StudyOS Orphaned Resource Files Cleanup Utility ");
  console.log("=================================================");
  console.log(` Mode:        ${isDeleteMode ? "⚠️  EXECUTION (--delete passed)" : "🔍 DRY RUN (safe inspection, no deletions)"}`);
  console.log(` Upload Dir:  ${UPLOAD_DIR}`);
  console.log(` Target DB:   ${uri.replace(/\/\/[^:]+:[^@]+@/, "//***:***@")}`);
  console.log("-------------------------------------------------");

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log("✓ Connected to MongoDB.");

    const report = await scanAndCleanupOrphans({ deleteOrphans: isDeleteMode });

    console.log(`✓ Total physical files scanned:   ${report.totalDiskFiles}`);
    console.log(`✓ Active MongoDB resource records: ${report.activeDbFiles}`);
    console.log(`✓ Orphaned files identified:       ${report.orphanedCount}`);

    if (report.orphanedCount === 0) {
      console.log("\n🎉 No orphaned files found! Filesystem and MongoDB are completely synchronized.");
    } else {
      console.log(`\n${isDeleteMode ? "Deleted Files:" : "Identified Orphaned Files (Dry-Run):"}`);
      report.orphanedFiles.forEach((file, index) => {
        const status = isDeleteMode
          ? (file.deleted ? " [DELETED]" : ` [FAILED: ${file.error}]`)
          : " [ORPHANED]";
        console.log(`  ${index + 1}. ${file.filename} (${formatBytes(file.size)})${status}`);
      });

      console.log("-------------------------------------------------");
      if (isDeleteMode) {
        console.log(`✓ Successfully freed ${formatBytes(report.reclaimedBytes)} of disk space.`);
      } else {
        console.log(`ℹ️  Dry-run complete. Reclaimable space: ${formatBytes(report.reclaimedBytes)}.`);
        console.log("   To permanently remove these files, re-run with: node backend/scripts/cleanup-orphans.js --delete");
      }
    }
  } catch (err) {
    console.error("❌ StudyOS Cleanup Error:", err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("✓ MongoDB disconnected.\n");
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  scanAndCleanupOrphans,
  formatBytes,
  UPLOAD_DIR
};

