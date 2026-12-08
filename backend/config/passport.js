const crypto = require("crypto");
const { Strategy: GoogleStrategy } = require("passport-google-oauth20");
const User = require("../models/User");

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Checks whether all required Google OAuth environment variables are present
 * so the server can gracefully disable Google login instead of crashing at startup.
 */
function isGoogleOAuthConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_ID.trim() &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CLIENT_SECRET.trim() &&
      process.env.GOOGLE_CALLBACK_URL &&
      process.env.GOOGLE_CALLBACK_URL.trim()
  );
}

/**
 * Extracts and validates the user's verified email from a Google OAuth profile
 * so unverified or missing emails can never be used to hijack existing accounts.
 */
function extractVerifiedGoogleEmail(profile) {
  if (!profile) return null;

  const emails = Array.isArray(profile.emails) ? profile.emails : [];
  const primaryEmail = emails.find((entry) => entry && typeof entry.value === "string") || null;
  const rawEmail =
    (primaryEmail && primaryEmail.value) ||
    (profile._json && typeof profile._json.email === "string" ? profile._json.email : "");

  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail || !emailRegex.test(cleanEmail)) {
    return null;
  }

  // Explicitly require positive verification from Google before trusting the email
  const isVerified =
    (primaryEmail && primaryEmail.verified === true) ||
    (profile._json && profile._json.email_verified === true);

  if (!isVerified) {
    return null;
  }

  return cleanEmail;
}

/**
 * Builds a valid, unique StudyOS username (3-20 chars, [a-z0-9_]) for new Google accounts
 * because User.username is a required unique field in the database schema.
 */
async function generateUniqueUsername(cleanEmail, displayName) {
  const emailLocal = (cleanEmail || "").split("@")[0] || "";
  const rawSeed = emailLocal || displayName || "studyos";
  let base = rawSeed
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (base.length < 3) {
    base = `user_${base}`.replace(/[^a-z0-9_]/g, "");
  }
  if (base.length < 3) {
    base = "studyos_user";
  }

  const trimmedBase = base.slice(0, 15);

  // Try the clean base first if it meets the 3-20 char requirement
  const baseCandidate = base.slice(0, 20);
  if (baseCandidate.length >= 3) {
    const taken = await User.exists({ username: baseCandidate });
    if (!taken) {
      return baseCandidate;
    }
  }

  // Append short random suffixes until an unused username is found
  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = crypto.randomBytes(2).toString("hex"); // 4 hex chars
    const candidate = `${trimmedBase}_${suffix}`.slice(0, 20);
    const taken = await User.exists({ username: candidate });
    if (!taken) {
      return candidate;
    }
  }

  return `user_${crypto.randomBytes(4).toString("hex")}`.slice(0, 20);
}

/**
 * Passport verify callback for Google OAuth2.
 * Resolves an existing Google account, links a matching verified local account,
 * or creates a new passwordless Google user without duplicating accounts.
 */
async function verifyGoogleProfile(_accessToken, _refreshToken, profile, done) {
  try {
    const googleId = profile && profile.id ? String(profile.id).trim() : "";
    if (!googleId) {
      return done(null, false, { message: "Missing Google account identifier." });
    }

    const cleanEmail = extractVerifiedGoogleEmail(profile);
    if (!cleanEmail) {
      return done(null, false, { message: "Google email is missing or unverified." });
    }

    const avatar =
      (Array.isArray(profile.photos) && profile.photos[0] && profile.photos[0].value) ||
      (profile._json && typeof profile._json.picture === "string" ? profile._json.picture : null) ||
      null;

    const rawName =
      (profile.displayName && String(profile.displayName)) ||
      (profile.name &&
        [profile.name.givenName, profile.name.familyName].filter(Boolean).join(" ")) ||
      cleanEmail.split("@")[0] ||
      "StudyOS User";
    const displayName = rawName.trim().slice(0, 60) || "StudyOS User";

    // 1. Look up existing account by googleId first
    const existingByGoogleId = await User.findOne({ googleId });
    if (existingByGoogleId) {
      const needsAvatar = !existingByGoogleId.avatar && avatar;
      const needsProviderTag =
        !Array.isArray(existingByGoogleId.authProviders) ||
        !existingByGoogleId.authProviders.includes("google");

      if (needsAvatar || needsProviderTag) {
        const setFields = needsAvatar ? { avatar } : {};
        const updated = await User.findOneAndUpdate(
          { _id: existingByGoogleId._id },
          {
            ...(needsAvatar ? { $set: setFields } : {}),
            ...(needsProviderTag ? { $addToSet: { authProviders: "google" } } : {})
          },
          { new: true }
        );
        return done(null, updated || existingByGoogleId);
      }

      return done(null, existingByGoogleId);
    }

    // 2. If not found by googleId, check for an existing account with the same verified email
    const existingByEmail = await User.findOne({ email: cleanEmail });
    if (existingByEmail) {
      if (existingByEmail.googleId && existingByEmail.googleId !== googleId) {
        return done(null, false, { message: "Email is already linked to another Google account." });
      }

      const linkSet = { googleId };
      if (!existingByEmail.avatar && avatar) {
        linkSet.avatar = avatar;
      }

      let updateDoc;
      if (!existingByEmail.emailVerified) {
        // Security fix: wipe any unverified local password & OTP state so a prior email squatter cannot log in
        updateDoc = {
          $set: {
            ...linkSet,
            emailVerified: true,
            password: null,
            authProviders: ["google"],
            emailOtpHash: null,
            emailOtpExpires: null,
            emailOtpAttempts: 0,
            emailOtpLastSentAt: null
          }
        };
      } else {
        // Account was already verified — preserve local password and append Google provider
        updateDoc = {
          $set: linkSet,
          $addToSet: { authProviders: "google" }
        };
      }

      const linkedUser = await User.findOneAndUpdate(
        {
          _id: existingByEmail._id,
          $or: [{ googleId: null }, { googleId: { $exists: false } }]
        },
        updateDoc,
        { new: true }
      );

      if (!linkedUser) {
        return done(null, false, { message: "Unable to link Google account." });
      }

      return done(null, linkedUser);
    }

    // 3. No matching account exists — create a new verified Google-only user (password remains null)
    const username = await generateUniqueUsername(cleanEmail, displayName);
    const newUser = new User({
      name: displayName,
      username,
      email: cleanEmail,
      password: null,
      googleId,
      authProviders: ["google"],
      avatar,
      emailVerified: true
    });

    await newUser.save();
    return done(null, newUser);
  } catch (err) {
    return done(err);
  }
}

/**
 * Registers the Google OAuth2 strategy on the provided Passport instance
 * only when all required environment variables are configured.
 */
function configurePassport(passport) {
  if (!isGoogleOAuthConfigured()) {
    console.warn(
      "⚠️  Google OAuth disabled: missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, or GOOGLE_CALLBACK_URL in backend/.env."
    );
    return false;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID.trim(),
        clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        callbackURL: process.env.GOOGLE_CALLBACK_URL.trim(),
        state: true
      },
      verifyGoogleProfile
    )
  );

  return true;
}

module.exports = {
  configurePassport,
  isGoogleOAuthConfigured,
  extractVerifiedGoogleEmail,
  generateUniqueUsername,
  verifyGoogleProfile
};
