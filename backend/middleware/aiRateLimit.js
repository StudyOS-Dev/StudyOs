/**
 * Per-user rate limiters (per-minute and per-day) shared by AI chat and notes-assist routes.
 */

const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { aiConfig } = require("../config/ai");

function getAiRateLimitKey(req) {
  if (req.session && req.session.user && req.session.user.id) {
    return `user:${String(req.session.user.id)}`;
  }
  return ipKeyGenerator(req.ip || "127.0.0.1");
}

function createRateLimitHandler(defaultMessage) {
  return (req, res, _next, options) => {
    const resetMs = req.rateLimit?.resetTime
      ? req.rateLimit.resetTime.getTime() - Date.now()
      : options.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil(resetMs / 1000));

    res.status(429).json({
      code: "RATE_LIMITED",
      message: `${defaultMessage} Try again in ${retryAfterSeconds}s.`,
      retryAfterSeconds
    });
  };
}

const aiPerMinuteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: aiConfig.rateLimitPerMin,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getAiRateLimitKey,
  handler: createRateLimitHandler("Too many AI requests this minute.")
});

const aiPerDayLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: aiConfig.rateLimitPerDay,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getAiRateLimitKey,
  handler: createRateLimitHandler("Daily AI request limit reached.")
});

module.exports = {
  aiPerMinuteLimiter,
  aiPerDayLimiter,
  getAiRateLimitKey
};
