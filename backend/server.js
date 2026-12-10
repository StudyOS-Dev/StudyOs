const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const passport = require("passport");

const { configurePassport } = require("./config/passport");
const { warnIfOtpUnconfigured } = require("./utils/otp");
const authRoutes = require("./routes/auth");
const folderRoutes = require("./routes/folders");
const resourceRoutes = require("./routes/resources");
const chatRoutes = require("./routes/chat");
const noteRoutes = require("./routes/notes");
const flashcardRoutes = require("./routes/flashcards");
const extractionRoutes = require("./routes/extractions");
const aiRoutes = require("./routes/ai");
const { recoverStaleExtractions } = require("./services/extraction");

const app = express();
const PORT = process.env.PORT || 3000;
const PROJECT_ROOT = path.resolve(__dirname, "..");

const isTestMode = process.env.NODE_ENV === "test";
const effectiveMongoUri = isTestMode ? process.env.MONGODB_TEST_URI : process.env.MONGODB_URI;

// In test mode, strictly require MONGODB_TEST_URI to prevent mutating dev/production database
if (isTestMode && !process.env.MONGODB_TEST_URI) {
  console.error("❌ Fatal Error: In test mode (NODE_ENV=test), MONGODB_TEST_URI must be configured to an isolated test database.");
  process.exit(1);
}

// Ensure critical environment variables exist
if (!effectiveMongoUri || !process.env.SESSION_SECRET) {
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

// Body parser (supports rich notes, pasted images, and migration payloads)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Server-side session configuration backed by MongoDB Atlas
app.use(
  session({
    name: "studyos.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: effectiveMongoUri,
      collectionName: "sessions",
      ttl: 24 * 60 * 60, // 1 day session TTL
      mongoOptions: {
        serverSelectionTimeoutMS: 5000
      }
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

// Initialize Passport (stateless OAuth; sessions are managed by express-session above)
configurePassport(passport);
warnIfOtpUnconfigured();
app.use(passport.initialize());

// Origin validation for authentication POST actions
app.use("/api/auth", (req, res, next) => {
  if (req.method !== "POST") return next();

  const origin = req.get("origin");
  if (!origin) {
    return next();
  }

  const expectedOrigin = (process.env.APP_ORIGIN || "").replace(/\/+$/, "");
  const isProduction = process.env.NODE_ENV === "production";

  // Build explicitly approved origins set
  const allowedOrigins = new Set();
  if (expectedOrigin) {
    allowedOrigins.add(expectedOrigin);
  }

  if (!isProduction) {
    // In local development, explicitly permit loopback variants on the configured PORT
    allowedOrigins.add(`http://localhost:${PORT}`);
    allowedOrigins.add(`http://127.0.0.1:${PORT}`);
  }

  if (!allowedOrigins.has(origin)) {
    return res.status(403).json({ message: "Request origin is not allowed." });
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

// Mount folders API
app.use("/api/folders", folderRoutes);

// Mount resources API
app.use("/api", resourceRoutes);

// Mount chat API
app.use("/api", chatRoutes);

// Mount notes API
app.use("/api/notes", noteRoutes);

// Mount flashcards API
app.use("/api/flashcards", flashcardRoutes);

// Mount resource & note extraction API
app.use("/api", extractionRoutes);

// Mount AI utility API
app.use("/api", aiRoutes);

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

// Resolve organized frontend directories (classic HTML/JS + compiled React SPA)
const FRONTEND_DIR = path.join(PROJECT_ROOT, "frontend");
const FRONTEND_HTML_DIR = path.join(FRONTEND_DIR, "html");
const FRONTEND_JS_DIR = path.join(FRONTEND_DIR, "js");
const FRONTEND_REACT_DIST_DIR = path.join(FRONTEND_DIR, "react", "dist");

// Serve classic frontend JavaScript & optional static assets
app.use("/js", express.static(FRONTEND_JS_DIR));
app.use("/css", express.static(path.join(FRONTEND_DIR, "css")));
app.use("/images", express.static(path.join(FRONTEND_DIR, "images")));
app.use("/assets", express.static(path.join(FRONTEND_DIR, "assets")));

// Serve React SPA static assets (built via Vite into frontend/react/dist)
// Publicly served so Login and Signup React pages load assets before authentication;
// protected React routes (/notes, /flashcards) remain guarded by requireAuth below.
app.use("/react-app", express.static(FRONTEND_REACT_DIST_DIR));

function sendReactApp(res) {
  const reactIndexPath = path.join(FRONTEND_REACT_DIST_DIR, "index.html");
  if (fs.existsSync(reactIndexPath)) {
    return res.sendFile(reactIndexPath);
  }
  return res.status(503).send(
    "React frontend build not found. Run 'npm run build' from the root or 'frontend/react/' directory."
  );
}

// Non-React HTML page groups for server-side access control
const publicHtmlPages = new Set([
  "index.html",
  "verify-email.html",
  "forgot-password.html",
  "reset-password.html"
]);
const protectedHtmlPages = new Set([
  "dashboard.html",
  "library.html",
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
  res.sendFile(path.join(FRONTEND_HTML_DIR, "index.html"));
});

// Public login page (React SPA, redirects to /dashboard.html if already logged in)
app.get(["/login", "/login.html"], redirectIfAuthenticated, (req, res) => {
  return sendReactApp(res);
});

// Public signup page (React SPA, redirects to /dashboard.html if already logged in)
app.get(["/signup", "/signup.html"], redirectIfAuthenticated, (req, res) => {
  return sendReactApp(res);
});

// Public email verification page (redirects to /dashboard.html if already logged in)
app.get(["/verify-email", "/verify-email.html"], redirectIfAuthenticated, (req, res) => {
  res.sendFile(path.join(FRONTEND_HTML_DIR, "verify-email.html"));
});

// Public forgot password page (redirects to /dashboard.html if already logged in)
app.get(["/forgot-password", "/forgot-password.html"], redirectIfAuthenticated, (req, res) => {
  res.sendFile(path.join(FRONTEND_HTML_DIR, "forgot-password.html"));
});

// Public reset password page (always accessible so reset email links work)
app.get(["/reset-password", "/reset-password.html"], (req, res) => {
  setNoCacheHeaders(res);
  res.sendFile(path.join(FRONTEND_HTML_DIR, "reset-password.html"));
});

// Server-side protected React SPA routes (Notes & Flashcards)
app.get(
  ["/notes", "/notes.html", "/flashcards", "/flashcards.html", "/flashcards/*splat"],
  requireAuth,
  (req, res) => {
    return sendReactApp(res);
  }
);

// Server-side protected non-React pages
app.get(
  [
    "/dashboard",
    "/dashboard.html",
    "/library",
    "/library.html",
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
    res.sendFile(path.join(FRONTEND_HTML_DIR, filename));
  }
);

// Catch-all for any other static HTML requests in frontend/html
app.get("/:page", (req, res, next) => {
  const page = req.params.page;
  const normalized = page.endsWith(".html") ? page : `${page}.html`;

  if (publicHtmlPages.has(normalized)) {
    setNoCacheHeaders(res);
    if (req.session && req.session.user) {
      return res.redirect("/dashboard.html");
    }
    return res.sendFile(path.join(FRONTEND_HTML_DIR, normalized));
  }

  if (protectedHtmlPages.has(normalized)) {
    setNoCacheHeaders(res);
    if (!req.session || !req.session.user) {
      return res.redirect("/login.html");
    }
    return res.sendFile(path.join(FRONTEND_HTML_DIR, normalized));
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
    await mongoose.connect(effectiveMongoUri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log("✅ MongoDB Atlas connected successfully.");

    // Recover any extraction jobs interrupted during a prior server shutdown
    recoverStaleExtractions({ recoverAllProcessingOnBoot: true }).catch((err) => {
      console.error("StudyOS Extraction: Recovery failed:", err);
    });

    app.listen(PORT, () => {
      console.log(`✅ StudyOS running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("\n❌ MongoDB connection failed:", err.message);
    if (err.message.includes("Could not connect") || err.name === "MongooseServerSelectionError") {
      console.error("\n👉 TROUBLESHOOTING GUIDANCE:");
      console.error("   1. Atlas Network Access (IP Whitelist):");
      console.error("      - Log in to https://cloud.mongodb.com and go to 'Network Access'.");
      console.error("      - Ensure your current public IP is added ('Add Current IP Address').");
      console.error("      - Avoid '0.0.0.0/0' (Allow All) in persistent environments to protect your cluster.");
      console.error("   2. Institutional / College Wi-Fi Firewall Restrictions:");
      console.error("      - Campus networks frequently block outbound traffic on TCP port 27017.");
      console.error("      - Test on an alternate network (e.g. mobile hotspot) to check if your Wi-Fi blocks the port.");
      console.error("   3. DNS / SRV Resolution Failure:");
      console.error("      - If your network blocks DNS SRV queries (mongodb+srv://), switch to the standard");
      console.error("        replica set URI (mongodb://host1:27017,host2:27017/...) provided by Atlas.");
      console.error("      - Check outbound TCP port 27017 connectivity with: Test-NetConnection <host> -Port 27017\n");
    }
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== "test") {
  startServer();
}

module.exports = { app, startServer };
