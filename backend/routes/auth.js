const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const passport = require("passport");
const User = require("../models/User");
const emailService = require("../utils/email");
const { isGoogleOAuthConfigured } = require("../config/passport");

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;
const resetTokenRegex = /^[a-f0-9]{64}$/i;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests. Please try again later." }
});

function hashResetToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Formats the public user object stored inside req.session.user and returned to the client.
 */
function buildPublicUser(user) {
  return {
    id: user._id,
    name: user.name,
    username: user.username,
    email: user.email,
    avatar: user.avatar || null
  };
}

/**
 * Regenerates the session ID and persists req.session.user so local login, signup,
 * and Google OAuth all share the exact same session fixation protection and cookie flow.
 */
function establishSession(req, user, callback) {
  const publicUser = buildPublicUser(user);
  req.session.regenerate((regenErr) => {
    if (regenErr) return callback(regenErr);

    req.session.user = publicUser;

    req.session.save((saveErr) => {
      if (saveErr) return callback(saveErr);
      return callback(null, publicUser);
    });
  });
}

/**
 * POST /api/auth/signup
 * Register a new user in MongoDB Atlas
 */
router.post("/signup", async (req, res, next) => {
  try {
    const { name, email, username, password, confirmPassword, confirm } = req.body;
    const confirmVal = confirmPassword !== undefined ? confirmPassword : confirm;

    if (!name || !email || !username || !password) {
      return res.status(400).json({ message: "All fields are required." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanName = name.trim();

    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    if (!usernameRegex.test(cleanUsername)) {
      return res.status(400).json({
        message: "Username must be 3–20 characters using only letters, numbers, or underscores."
      });
    }

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message: "Password must be at least 8 characters with uppercase, lowercase, a number, and a special character."
      });
    }

    if (confirmVal !== undefined && password !== confirmVal) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    // Check for duplicate email or username
    const existing = await User.findOne({
      $or: [{ email: cleanEmail }, { username: cleanUsername }]
    });

    if (existing) {
      if (existing.email === cleanEmail) {
        return res.status(409).json({ message: "An account with this email already exists." });
      }
      return res.status(409).json({ message: "An account with this username already exists." });
    }

    // Create user (password will be automatically hashed by pre-save hook)
    const user = new User({
      name: cleanName,
      email: cleanEmail,
      username: cleanUsername,
      password: password
    });

    await user.save();

    // Regenerate session to prevent session fixation attacks
    establishSession(req, user, (err, publicUser) => {
      if (err) return next(err);
      return res.status(201).json({
        message: "Account created successfully!",
        user: publicUser
      });
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/login
 * Authenticate existing user with email or username
 */
router.post("/login", async (req, res, next) => {
  try {
    const { email, identifier, password } = req.body;
    const loginIdentifier = (identifier || email || "").trim().toLowerCase();

    if (!loginIdentifier || !password) {
      return res.status(400).json({ message: "Email/username and password are required." });
    }

    // Search by email or username
    const user = await User.findOne({
      $or: [{ email: loginIdentifier }, { username: loginIdentifier }]
    });

    if (!user) {
      return res.status(401).json({
        message: "Incorrect email/username or password. Please try again."
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        message: "Incorrect email/username or password. Please try again."
      });
    }

    // Regenerate session ID upon successful login
    establishSession(req, user, (err, publicUser) => {
      if (err) return next(err);
      return res.json({
        message: "Login successful!",
        user: publicUser
      });
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/logout
 * Invalidate server-side session and clear cookie
 */
router.post("/logout", (req, res) => {
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  };

  if (!req.session) {
    res.clearCookie("studyos.sid", cookieOptions);
    return res.status(200).json({ message: "Logged out successfully." });
  }

  req.session.destroy((err) => {
    // Ensure cookie is always cleared matching configured session cookie properties
    res.clearCookie("studyos.sid", cookieOptions);

    if (err) {
      console.error("StudyOS Auth: Error destroying session in store:", err);
      return res.status(500).json({
        message: "Failed to invalidate session on the server. Your local session has been cleared."
      });
    }

    return res.status(200).json({ message: "Logged out successfully." });
  });
});

/**
 * GET /api/auth/me
 * Return public profile of currently logged-in user
 */
router.get("/me", (req, res) => {
  if (req.session && req.session.user) {
    return res.json({
      authenticated: true,
      user: req.session.user
    });
  }
  return res.json({
    authenticated: false,
    user: null
  });
});

/**
 * GET /api/auth/providers
 * Exposes which optional OAuth providers are configured so login/signup pages
 * can gracefully hide or disable unconfigured social sign-in buttons.
 */
router.get("/providers", (_req, res) => {
  return res.json({
    google: isGoogleOAuthConfigured()
  });
});

/**
 * GET /api/auth/google
 * Starts the Google OAuth2 flow with profile/email scopes and CSRF state protection.
 */
router.get("/google", (req, res, next) => {
  if (!isGoogleOAuthConfigured()) {
    return res.redirect("/login.html?error=oauth");
  }

  return passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false
  })(req, res, next);
});

/**
 * GET /api/auth/google/callback
 * Handles Google's OAuth callback, establishes the standard StudyOS session on success,
 * and redirects cleanly to /login.html?error=oauth on failure or cancellation.
 */
router.get("/google/callback", (req, res, next) => {
  if (!isGoogleOAuthConfigured()) {
    return res.redirect("/login.html?error=oauth");
  }

  passport.authenticate("google", { session: false }, (err, user) => {
    if (err || !user) {
      if (err) {
        console.error("StudyOS Auth: Google OAuth callback error:", err.message || "OAuth failed");
      }
      return res.redirect("/login.html?error=oauth");
    }

    establishSession(req, user, (sessionErr) => {
      if (sessionErr) {
        console.error("StudyOS Auth: Failed to create session after Google OAuth:", sessionErr.message);
        return res.redirect("/login.html?error=oauth");
      }
      return res.redirect("/dashboard.html");
    });
  })(req, res, next);
});

/**
 * POST /api/auth/forgot-password
 * Generate a single-use password reset token and email a reset link.
 * Always returns a generic 200 response for valid email inputs to prevent account enumeration.
 */
router.post("/forgot-password", forgotPasswordLimiter, async (req, res, next) => {
  try {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email : "";
    const cleanEmail = rawEmail.trim().toLowerCase();

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const user = await User.findOne({ email: cleanEmail }).select("_id email name");
    if (!user) {
      return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          resetPasswordToken: hashedToken,
          resetPasswordExpires: expiresAt
        }
      }
    );

    const mailResult = await emailService.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      rawToken
    });

    // Clear the stored token only if SMTP failed in production (no dev fallback URL logged)
    if (mailResult && mailResult.sent === false && !mailResult.loggedFallback) {
      try {
        await User.updateOne(
          { _id: user._id },
          { $set: { resetPasswordToken: null, resetPasswordExpires: null } }
        );
      } catch (cleanupErr) {
        console.error("StudyOS Auth: Failed to clean up reset token after mail error:", cleanupErr);
      }
    }

    return res.status(200).json({ message: GENERIC_FORGOT_PASSWORD_MESSAGE });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/auth/reset-password
 * Validate whether a password reset token exists and has not expired.
 */
router.get("/reset-password", async (req, res, next) => {
  try {
    const rawToken = typeof req.query?.token === "string" ? req.query.token.trim() : "";

    if (!rawToken || !resetTokenRegex.test(rawToken)) {
      return res.status(400).json({
        valid: false,
        message: "This password reset link is invalid or has expired."
      });
    }

    const hashedToken = hashResetToken(rawToken);
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() }
    }).select("_id");

    if (!user) {
      return res.status(400).json({
        valid: false,
        message: "This password reset link is invalid or has expired."
      });
    }

    return res.status(200).json({
      valid: true,
      message: "Reset token is valid."
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/reset-password
 * Verify token, update password using bcryptjs, and invalidate the reset token immediately.
 */
router.post("/reset-password", async (req, res, next) => {
  try {
    const { token, password, confirmPassword, confirm } = req.body || {};
    const rawToken = typeof token === "string" ? token.trim() : "";
    const confirmVal = confirmPassword !== undefined ? confirmPassword : confirm;

    if (!rawToken || !resetTokenRegex.test(rawToken)) {
      return res.status(400).json({
        message: "This password reset link is invalid or has expired."
      });
    }

    if (typeof password !== "string" || !password) {
      return res.status(400).json({ message: "New password is required." });
    }

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters with uppercase, lowercase, a number, and a special character."
      });
    }

    if (confirmVal !== undefined && password !== confirmVal) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    const hashedToken = hashResetToken(rawToken);
    const hashedPassword = await User.hashPassword(password);

    const updatedUser = await User.findOneAndUpdate(
      {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: { $gt: new Date() }
      },
      {
        $set: {
          password: hashedPassword,
          resetPasswordToken: null,
          resetPasswordExpires: null
        },
        $addToSet: {
          authProviders: "local"
        }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({
        message: "This password reset link is invalid or has expired."
      });
    }

    // If the user happened to have an active browser session for this account, clear it
    if (req.session && req.session.user && String(req.session.user.id) === String(updatedUser._id)) {
      req.session.destroy((err) => {
        if (err) {
          console.error("StudyOS Auth: Failed to clear session after password reset:", err);
        }
        return res.status(200).json({
          message: "Your password has been reset successfully. You can now log in."
        });
      });
      return;
    }

    return res.status(200).json({
      message: "Your password has been reset successfully. You can now log in."
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
