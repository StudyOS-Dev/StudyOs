const express = require("express");
const User = require("../models/User");

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;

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

    const publicUser = {
      id: user._id,
      name: user.name,
      username: user.username,
      email: user.email
    };

    // Regenerate session to prevent session fixation attacks
    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.user = publicUser;

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.status(201).json({
          message: "Account created successfully!",
          user: publicUser
        });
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

    const publicUser = {
      id: user._id,
      name: user.name,
      username: user.username,
      email: user.email
    };

    // Regenerate session ID upon successful login
    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.user = publicUser;

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.json({
          message: "Login successful!",
          user: publicUser
        });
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

module.exports = router;
