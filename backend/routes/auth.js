const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const passport = require("passport");
const User = require("../models/User");
const emailService = require("../utils/email");
const otpService = require("../utils/otp");
const { isGoogleOAuthConfigured } = require("../config/passport");

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;
const resetTokenRegex = /^[a-f0-9]{64}$/i;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const GENERIC_FORGOT_PASSWORD_MESSAGE =
  "If an account with that email exists, a password reset link has been sent.";
const GENERIC_RESEND_OTP_MESSAGE =
  "If an unverified account with that email exists, a new verification code has been sent.";

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests. Please try again later." }
});

const verifyOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts. Please wait a few minutes and try again." }
});

const resendOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many code resend requests. Please try again later." }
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
 * Safely sends the verification OTP email without crashing signup/resend if SMTP fails,
 * keeping the account unverified so the user can retry via Resend.
 */
async function sendOtpSafely({ to, name, otp }) {
  try {
    await emailService.sendVerificationOtpEmail({ to, name, otp });
  } catch (mailErr) {
    console.error("StudyOS Auth: Failed to send verification OTP email:", mailErr.message);
  }
}

/**
 * POST /api/auth/signup
 * Register a new unverified user and email a 6-digit verification OTP (no session yet).
 * Re-signing up on an existing unverified local email updates that account and resends a fresh OTP.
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

    if (!otpService.isOtpConfigured()) {
      return res.status(503).json({
        message: "Email verification is currently unavailable. Please try again later."
      });
    }

    const existingByEmail = await User.findOne({ email: cleanEmail });

    if (existingByEmail) {
      // Verified accounts (local or Google) preserve standard duplicate-email protection
      if (existingByEmail.emailVerified || existingByEmail.googleId) {
        return res.status(409).json({ message: "An account with this email already exists." });
      }

      // Check that the requested username is not held by a different user
      const existingByUsername = await User.findOne({ username: cleanUsername });
      if (existingByUsername && String(existingByUsername._id) !== String(existingByEmail._id)) {
        return res.status(409).json({ message: "An account with this username already exists." });
      }

      const cooldownSeconds = otpService.getCooldownRemainingSeconds(
        existingByEmail.emailOtpLastSentAt
      );
      if (cooldownSeconds > 0) {
        return res.status(429).json({
          message: `Please wait ${cooldownSeconds} seconds before requesting a new verification code.`,
          cooldownSeconds
        });
      }

      const now = new Date();
      const otp = otpService.generateOtpCode();
      const otpHash = otpService.hashOtp(existingByEmail._id, otp);
      const otpExpires = new Date(now.getTime() + otpService.OTP_EXPIRY_MS);
      const hashedPassword = await User.hashPassword(password);

      await User.findOneAndUpdate(
        { _id: existingByEmail._id, emailVerified: false },
        {
          $set: {
            name: cleanName,
            username: cleanUsername,
            password: hashedPassword,
            authProviders: ["local"],
            emailVerified: false,
            emailOtpHash: otpHash,
            emailOtpExpires: otpExpires,
            emailOtpAttempts: 0,
            emailOtpLastSentAt: now
          }
        },
        { new: true }
      );

      await sendOtpSafely({ to: cleanEmail, name: cleanName, otp });

      return res.status(200).json({
        needsVerification: true,
        email: cleanEmail,
        message: "Verification code sent! Please check your email."
      });
    }

    // New email: still check for duplicate username
    const existingByUsername = await User.findOne({ username: cleanUsername });
    if (existingByUsername) {
      return res.status(409).json({ message: "An account with this username already exists." });
    }

    // Create unverified user (pre-save hook hashes password; _id is generated on instantiation)
    const now = new Date();
    const user = new User({
      name: cleanName,
      email: cleanEmail,
      username: cleanUsername,
      password: password,
      authProviders: ["local"],
      emailVerified: false
    });

    const otp = otpService.generateOtpCode();
    user.emailOtpHash = otpService.hashOtp(user._id, otp);
    user.emailOtpExpires = new Date(now.getTime() + otpService.OTP_EXPIRY_MS);
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = now;

    await user.save();
    await sendOtpSafely({ to: user.email, name: user.name, otp });

    return res.status(201).json({
      needsVerification: true,
      email: user.email,
      message: "Account created! Please check your email for your 6-digit verification code."
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/verify-otp
 * Verifies a 6-digit signup OTP using an atomic attempt increment to prevent parallel guessing.
 * Does not create a session; client redirects to login.html?verified=1.
 */
router.post("/verify-otp", verifyOtpLimiter, async (req, res, next) => {
  try {
    if (!otpService.isOtpConfigured()) {
      return res.status(503).json({
        message: "Email verification is currently unavailable. Please try again later."
      });
    }

    const cleanEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const submittedOtp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

    if (!cleanEmail || !emailRegex.test(cleanEmail) || !otpService.OTP_FORMAT_REGEX.test(submittedOtp)) {
      return res.status(400).json({
        message: "Please enter a valid email address and 6-digit verification code."
      });
    }

    const now = new Date();

    // Atomically increment attempt count before comparing hashes so concurrent requests cannot race past 5 attempts
    const candidate = await User.findOneAndUpdate(
      {
        email: cleanEmail,
        emailVerified: false,
        emailOtpHash: { $ne: null },
        emailOtpExpires: { $gt: now },
        emailOtpAttempts: { $lt: otpService.OTP_MAX_ATTEMPTS }
      },
      { $inc: { emailOtpAttempts: 1 } },
      { new: true }
    );

    if (!candidate) {
      // Silently purge expired/exhausted OTP fields on unverified accounts without leaking account state
      await User.updateOne(
        {
          email: cleanEmail,
          emailVerified: false,
          emailOtpHash: { $ne: null },
          $or: [
            { emailOtpExpires: { $lte: now } },
            { emailOtpAttempts: { $gte: otpService.OTP_MAX_ATTEMPTS } }
          ]
        },
        {
          $set: {
            emailOtpHash: null,
            emailOtpExpires: null,
            emailOtpAttempts: 0
          }
        }
      );

      return res.status(400).json({
        message: "Invalid or expired code. Please request a new verification code."
      });
    }

    const isMatch = otpService.verifyOtpHash(candidate._id, submittedOtp, candidate.emailOtpHash);
    if (isMatch) {
      await User.updateOne(
        { _id: candidate._id, emailVerified: false },
        {
          $set: {
            emailVerified: true,
            emailOtpHash: null,
            emailOtpExpires: null,
            emailOtpAttempts: 0,
            emailOtpLastSentAt: null
          }
        }
      );

      return res.status(200).json({
        verified: true,
        message: "Email verified successfully! You can now log in."
      });
    }

    const attemptsRemaining = Math.max(0, otpService.OTP_MAX_ATTEMPTS - candidate.emailOtpAttempts);

    if (attemptsRemaining === 0) {
      await User.updateOne(
        { _id: candidate._id, emailVerified: false },
        {
          $set: {
            emailOtpHash: null,
            emailOtpExpires: null,
            emailOtpAttempts: 0
          }
        }
      );

      return res.status(400).json({
        message: "Invalid or expired code. Too many failed attempts—please request a new code.",
        attemptsRemaining: 0
      });
    }

    return res.status(400).json({
      message: `Invalid or expired code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? "" : "s"} remaining.`,
      attemptsRemaining
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/auth/resend-otp
 * Issues a fresh OTP for unverified local accounts outside the 60s cooldown,
 * while always returning a generic 200 response to avoid account enumeration.
 */
router.post("/resend-otp", resendOtpLimiter, async (req, res, next) => {
  try {
    if (!otpService.isOtpConfigured()) {
      return res.status(503).json({
        message: "Email verification is currently unavailable. Please try again later."
      });
    }

    const cleanEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return res.status(400).json({ message: "Please enter a valid email address." });
    }

    const user = await User.findOne({ email: cleanEmail }).select(
      "_id name email emailVerified googleId emailOtpLastSentAt"
    );

    if (!user || user.emailVerified || user.googleId) {
      return res.status(200).json({ message: GENERIC_RESEND_OTP_MESSAGE });
    }

    const cooldownSeconds = otpService.getCooldownRemainingSeconds(user.emailOtpLastSentAt);
    if (cooldownSeconds > 0) {
      return res.status(200).json({ message: GENERIC_RESEND_OTP_MESSAGE });
    }

    const now = new Date();
    const otp = otpService.generateOtpCode();
    const otpHash = otpService.hashOtp(user._id, otp);
    const otpExpires = new Date(now.getTime() + otpService.OTP_EXPIRY_MS);

    await User.updateOne(
      { _id: user._id, emailVerified: false },
      {
        $set: {
          emailOtpHash: otpHash,
          emailOtpExpires: otpExpires,
          emailOtpAttempts: 0,
          emailOtpLastSentAt: now
        }
      }
    );

    await sendOtpSafely({ to: user.email, name: user.name, otp });

    return res.status(200).json({ message: GENERIC_RESEND_OTP_MESSAGE });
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

    // Check email verification ONLY after confirming the password so unverified status is never leaked
    if (user.emailVerified === false) {
      return res.status(403).json({
        message: "Please verify your email address before logging in.",
        code: "EMAIL_NOT_VERIFIED",
        email: user.email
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
          emailVerified: true,
          emailOtpHash: null,
          emailOtpExpires: null,
          emailOtpAttempts: 0,
          emailOtpLastSentAt: null,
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
