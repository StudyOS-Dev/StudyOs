const crypto = require("crypto");

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_FORMAT_REGEX = /^\d{6}$/;

/**
 * Checks whether OTP_SECRET is configured so routes can refuse OTP generation/verification
 * instead of silently falling back to an unkeyed hash.
 */
function isOtpConfigured() {
  return typeof process.env.OTP_SECRET === "string" && process.env.OTP_SECRET.trim().length > 0;
}

/**
 * Logs a clear startup warning when OTP_SECRET is missing so operators notice immediately
 * without crashing unrelated endpoints.
 */
function warnIfOtpUnconfigured() {
  if (!isOtpConfigured()) {
    console.warn(
      "⚠️  Email OTP verification disabled: missing OTP_SECRET in backend/.env."
    );
    return false;
  }
  return true;
}

/**
 * Generates a cryptographically random 6-digit verification code as a string.
 */
function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes a keyed HMAC-SHA256 hash bound to both the user's ID and the OTP code
 * so leaked database hashes cannot be brute-forced offline or reused across accounts.
 */
function hashOtp(userId, otp) {
  if (!isOtpConfigured()) {
    throw new Error("OTP_SECRET is not configured.");
  }
  const secret = process.env.OTP_SECRET.trim();
  return crypto
    .createHmac("sha256", secret)
    .update(`${String(userId)}:${String(otp)}`)
    .digest("hex");
}

/**
 * Verifies a submitted 6-digit OTP against a stored HMAC hash using constant-time comparison
 * to prevent timing side-channel attacks.
 */
function verifyOtpHash(userId, submittedOtp, storedHash) {
  if (!isOtpConfigured()) {
    return false;
  }
  if (typeof submittedOtp !== "string" || !OTP_FORMAT_REGEX.test(submittedOtp)) {
    return false;
  }
  if (typeof storedHash !== "string" || !/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false;
  }

  const expectedHex = hashOtp(userId, submittedOtp);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const storedBuf = Buffer.from(storedHash, "hex");

  if (expectedBuf.length !== storedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, storedBuf);
}

/**
 * Calculates remaining cooldown seconds before another OTP email may be sent
 * to protect users and SMTP quotas from rapid resend bombing.
 */
function getCooldownRemainingSeconds(lastSentAt, now = new Date()) {
  if (!lastSentAt) return 0;
  const lastMs = lastSentAt instanceof Date ? lastSentAt.getTime() : new Date(lastSentAt).getTime();
  if (!Number.isFinite(lastMs)) return 0;

  const elapsedMs = now.getTime() - lastMs;
  if (elapsedMs >= OTP_RESEND_COOLDOWN_MS) return 0;

  return Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
}

module.exports = {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_FORMAT_REGEX,
  isOtpConfigured,
  warnIfOtpUnconfigured,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getCooldownRemainingSeconds
};
