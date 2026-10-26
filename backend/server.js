const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");

const authRoutes = require("./routes/auth");

const app = express();
const PORT = process.env.PORT || 3000;
const PROJECT_ROOT = path.resolve(__dirname, "..");

// Ensure critical environment variables exist
if (!process.env.MONGODB_URI || !process.env.SESSION_SECRET) {
  console.error("❌ Fatal Error: Missing MONGODB_URI or SESSION_SECRET in backend/.env");
  process.exit(1);
}

// Trust reverse proxy if running behind one in production
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Security headers: keep protections active while allowing CDN styles & fonts
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);

// Body parser
app.use(express.json({ limit: "50kb" }));
app.use(express.urlencoded({ extended: true, limit: "50kb" }));

// Server-side session configuration backed by MongoDB Atlas
app.use(
  session({
    name: "studyos.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      collectionName: "sessions",
      ttl: 24 * 60 * 60 // 1 day session TTL
    }),
    cookie: {
      httpOnly: true, // Prevents JavaScript from reading the session cookie
      secure: process.env.NODE_ENV === "production", // True in HTTPS production
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
      path: "/"
    }
  })
);

// Origin validation for authentication POST actions
app.use("/api/auth", (req, res, next) => {
  if (req.method !== "POST") return next();

  const origin = req.get("origin");
  const host = req.get("host");
  const expectedOrigin = process.env.APP_ORIGIN;

  if (origin) {
    const isAllowed =
      origin === expectedOrigin ||
      origin === `http://${host}` ||
      origin === `https://${host}`;

    if (!isAllowed) {
      return res.status(403).json({ message: "Request origin is not allowed." });
    }
  }

  next();
});

// Rate limiting on authentication routes to mitigate brute-force attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again after a few minutes." }
});

// Mount authentication API
app.use("/api/auth", authLimiter, authRoutes);

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

// Serve frontend assets
app.use("/js", express.static(path.join(PROJECT_ROOT, "js")));
app.use("/css", express.static(path.join(PROJECT_ROOT, "css")));
app.use("/images", express.static(path.join(PROJECT_ROOT, "images")));
app.use("/assets", express.static(path.join(PROJECT_ROOT, "assets")));

// Page groups for server-side access control
const publicHtmlPages = new Set(["index.html", "login.html", "signup.html"]);
const protectedHtmlPages = new Set([
  "dashboard.html",
  "library.html",
  "notes.html",
  "folder.html",
  "folder-notes.html",
  "folder-resources.html"
]);

// Helper to set strict no-cache headers to prevent browser bfcache and history back navigation leaks
function setNoCacheHeaders(res) {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, private, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
    "Surrogate-Control": "no-store"
  });
}

// Middleware: Require authentication for protected pages
function requireAuth(req, res, next) {
  setNoCacheHeaders(res);
  if (req.session && req.session.user) {
    return next();
  }
  return res.redirect("/login.html");
}

// Middleware: Redirect already logged-in users away from guest/public pages (index, login, signup)
function redirectIfAuthenticated(req, res, next) {
  setNoCacheHeaders(res);
  if (req.session && req.session.user) {
    return res.redirect("/dashboard.html");
  }
  next();
}

// Public landing page & root (redirects to /dashboard.html if already logged in)
app.get(["/", "/index", "/index.html"], redirectIfAuthenticated, (req, res) => {
  res.sendFile(path.join(PROJECT_ROOT, "index.html"));
});

// Public login page (redirects to /dashboard.html if already logged in)
app.get(["/login", "/login.html"], redirectIfAuthenticated, (req, res) => {
  res.sendFile(path.join(PROJECT_ROOT, "login.html"));
});

// Public signup page (redirects to /dashboard.html if already logged in)
app.get(["/signup", "/signup.html"], redirectIfAuthenticated, (req, res) => {
  res.sendFile(path.join(PROJECT_ROOT, "signup.html"));
});

// Server-side protected pages
app.get(
  [
    "/dashboard",
    "/dashboard.html",
    "/library",
    "/library.html",
    "/notes",
    "/notes.html",
    "/folder",
    "/folder.html",
    "/folder-notes",
    "/folder-notes.html",
    "/folder-resources",
    "/folder-resources.html"
  ],
  requireAuth,
  (req, res) => {
    // Determine the target HTML file name
    let filename = req.path.replace(/^\//, "");
    if (!filename.endsWith(".html")) {
      filename += ".html";
    }
    res.sendFile(path.join(PROJECT_ROOT, filename));
  }
);

// Catch-all for any other static HTML requests in root
app.get("/:page", (req, res, next) => {
  const page = req.params.page;
  const normalized = page.endsWith(".html") ? page : `${page}.html`;

  if (publicHtmlPages.has(normalized)) {
    setNoCacheHeaders(res);
    if (req.session && req.session.user) {
      return res.redirect("/dashboard.html");
    }
    return res.sendFile(path.join(PROJECT_ROOT, normalized));
  }

  if (protectedHtmlPages.has(normalized)) {
    setNoCacheHeaders(res);
    if (!req.session || !req.session.user) {
      return res.redirect("/login.html");
    }
    return res.sendFile(path.join(PROJECT_ROOT, normalized));
  }

  next();
});

// 404 Handler
app.use((req, res) => {
  res.status(404).send("Page not found.");
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ message: "An internal server error occurred." });
});

// Connect to MongoDB Atlas first, then start listening
async function startServer() {
  try {
    console.log("Connecting to MongoDB Atlas...");
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000
    });
    console.log("✅ MongoDB Atlas connected successfully.");

    app.listen(PORT, () => {
      console.log(`✅ StudyOS running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("\n❌ MongoDB connection failed:", err.message);
    if (err.message.includes("Could not connect") || err.name === "MongooseServerSelectionError") {
      console.error("\n👉 SOLUTION: Your current Wi-Fi/IP address is not whitelisted in MongoDB Atlas!");
      console.error("   1. Log in to https://cloud.mongodb.com");
      console.error("   2. Under 'Security' on the left, click 'Network Access'");
      console.error("   3. Click 'Add IP Address' -> Select 'Allow Access From Anywhere' (0.0.0.0/0)");
      console.error("   4. Click 'Confirm' and wait 30 seconds, then re-run node server.js.\n");
    }
    process.exit(1);
  }
}

startServer();
