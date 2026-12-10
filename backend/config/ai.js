/**
 * Centralized AI configuration for StudyOS.
 * Reads Gemini and rate-limit settings from environment variables with safe defaults.
 * Strips whitespace, carriage returns, and matching surrounding quotes.
 * Never logs or exposes GEMINI_API_KEY.
 */

function cleanEnvValue(rawValue) {
  if (typeof rawValue !== 'string') return '';
  let cleaned = rawValue.replace(/\r/g, '').trim();
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function parsePositiveInt(rawValue, fallback) {
  const parsed = Number.parseInt(cleanEnvValue(String(rawValue ?? '')), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const fallbackModel = process.env.GEMINI_FALLBACK_MODEL === undefined
  ? 'gemini-2.5-flash-lite'
  : cleanEnvValue(process.env.GEMINI_FALLBACK_MODEL);

const aiConfig = {
  geminiApiKey: cleanEnvValue(process.env.GEMINI_API_KEY),
  geminiModel: cleanEnvValue(process.env.GEMINI_MODEL) || 'gemini-3.8-flash',
  fallbackModel,
  geminiApiVersion: cleanEnvValue(process.env.GEMINI_API_VERSION) || 'v1beta',
  aiDebug: cleanEnvValue(process.env.AI_DEBUG) === '1' || cleanEnvValue(process.env.AI_DEBUG).toLowerCase() === 'true',
  maxContextTokens: parsePositiveInt(process.env.AI_MAX_CONTEXT_TOKENS, 60000),
  maxOutputTokens: parsePositiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 8192),
  requestTimeoutMs: parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, 90000),
  rateLimitPerMin: parsePositiveInt(process.env.AI_RATE_LIMIT_PER_MIN, 10),
  rateLimitPerDay: parsePositiveInt(process.env.AI_RATE_LIMIT_PER_DAY, 100),
  historyMessages: parsePositiveInt(process.env.AI_HISTORY_MESSAGES, 20),
};

/**
 * Returns true when an API key is available for live Gemini requests.
 */
function isAiConfigured() {
  return Boolean(cleanEnvValue(aiConfig.geminiApiKey));
}

/**
 * Returns true when AI_DEBUG diagnostic logging / error details are enabled.
 */
function isAiDebugEnabled() {
  const runtimeRaw = cleanEnvValue(process.env.AI_DEBUG);
  if (runtimeRaw) {
    return runtimeRaw === '1' || runtimeRaw.toLowerCase() === 'true';
  }
  return Boolean(aiConfig.aiDebug);
}

/**
 * Redacts any occurrence of the configured Gemini API key (or AIza... tokens) from strings.
 */
function redactApiKey(input) {
  let out = String(input ?? '');
  const key = cleanEnvValue(aiConfig.geminiApiKey) || cleanEnvValue(process.env.GEMINI_API_KEY);
  if (key && key.length >= 6) {
    out = out.split(key).join('[REDACTED_KEY]');
  }
  out = out.replace(/AIza[0-9A-Za-z_-]{8,}/g, '[REDACTED_KEY]');
  return out;
}

module.exports = {
  aiConfig,
  fallbackModel,
  cleanEnvValue,
  isAiConfigured,
  isAiDebugEnabled,
  redactApiKey,
};
