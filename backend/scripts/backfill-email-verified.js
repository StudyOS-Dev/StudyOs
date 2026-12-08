const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const mongoose = require("mongoose");
const User = require("../models/User");

/**
 * Idempotently marks pre-existing user records (created before OTP verification)
 * as emailVerified: true so legacy accounts are not locked out of login.
 */
async function backfillEmailVerified() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("❌ Missing MONGODB_URI in backend/.env");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

    const result = await User.updateMany(
      {
        $or: [{ emailVerified: { $exists: false } }, { emailVerified: null }]
      },
      {
        $set: { emailVerified: true }
      }
    );

    console.log(
      `✅ Backfill complete: matched ${result.matchedCount} user(s), updated ${result.modifiedCount} user(s).`
    );
  } finally {
    await mongoose.disconnect();
  }
}

backfillEmailVerified()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Backfill failed:", err.message);
    process.exit(1);
  });
