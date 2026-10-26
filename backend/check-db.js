const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const mongoose = require("mongoose");
const User = require("./models/User");

async function checkDatabase() {
  console.log("\n==================================================");
  console.log("       🔍 StudyOS MongoDB Database Inspector      ");
  console.log("==================================================");

  if (!process.env.MONGODB_URI) {
    console.error("❌ MONGODB_URI is not set in backend/.env");
    process.exit(1);
  }

  try {
    console.log("Connecting to MongoDB Atlas...");
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    const db = mongoose.connection.db;
    console.log(`✅ Connected successfully to database: "${mongoose.connection.name}"\n`);

    // 1. Check Collections
    const collections = await db.listCollections().toArray();
    console.log("📁 Collections in database:");
    collections.forEach((col) => {
      console.log(`   - ${col.name}`);
    });
    console.log("");

    // 2. Inspect Users
    const users = await User.find({}).sort({ createdAt: -1 });
    console.log(`👤 Users in 'users' collection (Total: ${users.length}):`);
    if (users.length === 0) {
      console.log("   (No users registered yet. Go to http://localhost:3000/signup.html to create one!)");
    } else {
      console.table(
        users.map((u, i) => ({
          "#": i + 1,
          ID: u._id.toString(),
          Name: u.name,
          Username: u.username,
          Email: u.email,
          "Password Hash (bcrypt)": u.password.substring(0, 15) + "...",
          "Created At": u.createdAt ? u.createdAt.toLocaleString() : "N/A"
        }))
      );
    }
    console.log("");

    // 3. Inspect Sessions
    const sessionsCol = db.collection("sessions");
    const sessionsCount = await sessionsCol.countDocuments();
    console.log(`🔑 Active Sessions in 'sessions' collection (Total: ${sessionsCount}):`);
    if (sessionsCount > 0) {
      const activeSessions = await sessionsCol.find({}).limit(5).toArray();
      activeSessions.forEach((s, idx) => {
        let userSnippet = "Unknown";
        try {
          const parsed = JSON.parse(s.session);
          if (parsed && parsed.user) {
            userSnippet = `${parsed.user.name} (${parsed.user.username})`;
          }
        } catch (_) {}
        console.log(`   [${idx + 1}] Session ID: ${s._id} | User: ${userSnippet} | Expires: ${s.expires}`);
      });
    } else {
      console.log("   (No active sessions currently stored)");
    }

    console.log("\n==================================================");
    console.log("             End of Database Inspection           ");
    console.log("==================================================\n");
  } catch (err) {
    console.error("❌ Failed to inspect database:", err.message);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

checkDatabase();

