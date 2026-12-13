/**
 * Google Gemini SDK wrapper for StudyOS.
 * Provides lazy client initialization, message normalization, timeouts,
 * jittered exponential retries on 429/503/network errors, fallback-model support,
 * streaming, and normalized error mapping with modelUsed + upstreamStatus tracking.
 */

const { GoogleGenAI } = require("@google/genai");
const {
  aiConfig,
  cleanEnvValue,
  isAiConfigured,
  isAiDebugEnabled,
  redactApiKey
} = require("../../config/ai");

const DEFAULT_RETRY_DELAYS_MS = [1000, 3000];
let retryDelaysMs = [...DEFAULT_RETRY_DELAYS_MS];

class AiServiceError extends Error {
  constructor(
    status,
    code,
    message,
    { modelUsed = null, upstreamStatus = null, providerDebug = null } = {}
  ) {
    super(message);
    this.name = "AiServiceError";
    this.status = status;
    this.code = code;
    this.modelUsed = modelUsed;
    this.upstreamStatus = upstreamStatus;
    this.providerDebug = providerDebug;
  }
}

let cachedClient = null;
let cachedApiKey = null;
let cachedApiVersion = null;
let customClientFactory = null;

/**
 * Allows unit tests to inject a mock GoogleGenAI-compatible client factory.
 */
function setClientFactory(factory) {
  customClientFactory = typeof factory === "function" ? factory : null;
  cachedClient = null;
  cachedApiKey = null;
  cachedApiVersion = null;
}

/**
 * Allows unit tests to override retry backoff timings without touching production defaults.
 */
function setRetryDelaysForTest(delays) {
  if (Array.isArray(delays) && delays.length > 0) {
    retryDelaysMs = delays.map((ms) => Math.max(0, Number(ms) || 0));
  } else {
    retryDelaysMs = [...DEFAULT_RETRY_DELAYS_MS];
  }
}

function getClient() {
  if (customClientFactory) {
    return customClientFactory();
  }
  if (!isAiConfigured()) {
    throw new AiServiceError(
      503,
      "AI_NOT_CONFIGURED",
      "AI features are not configured on this server."
    );
  }
  const cleanKey = cleanEnvValue(aiConfig.geminiApiKey);
  const apiVersion = cleanEnvValue(aiConfig.geminiApiVersion) || "v1beta";
  if (!cachedClient || cachedApiKey !== cleanKey || cachedApiVersion !== apiVersion) {
    cachedClient = new GoogleGenAI({
      apiKey: cleanKey,
      httpOptions: { apiVersion }
    });
    cachedApiKey = cleanKey;
    cachedApiVersion = apiVersion;
  }
  return cachedClient;
}

/**
 * Normalizes chat turns to Gemini format:
 * - maps 'assistant' -> 'model', drops 'system'
 * - drops leading 'model' turns so history starts with 'user'
 * - merges consecutive turns of the same role
 */
function buildGeminiContents(turns) {
  if (!Array.isArray(turns)) return [];

  const normalized = [];
  for (const turn of turns) {
    if (!turn || typeof turn !== "object") continue;
    const rawRole = turn.role;
    if (rawRole === "system") continue;
    const role = rawRole === "assistant" || rawRole === "model" ? "model" : "user";

    let parts = [];
    if (Array.isArray(turn.parts) && turn.parts.length > 0) {
      parts = turn.parts.filter(Boolean);
    } else if (typeof turn.content === "string" && turn.content.length > 0) {
      parts = [{ text: turn.content }];
    }

    if (parts.length === 0) continue;

    // Gemini conversations must begin with a user turn
    if (normalized.length === 0 && role !== "user") {
      continue;
    }

    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push(...parts);
    } else {
      normalized.push({ role, parts });
    }
  }

  return normalized;
}

/**
 * Extracts non-thought answer text from a Gemini response chunk/payload.
 */
function extractAnswerText(response) {
  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts) && parts.length > 0) {
    let text = "";
    for (const part of parts) {
      if (part && !part.thought && typeof part.text === "string") {
        text += part.text;
      }
    }
    return text;
  }
  return typeof response?.text === "string" ? response.text : "";
}

function extractUsage(usageMetadata) {
  if (!usageMetadata || typeof usageMetadata !== "object") return undefined;
  return {
    promptTokens: Number(usageMetadata.promptTokenCount || 0),
    outputTokens: Number(usageMetadata.candidatesTokenCount || 0),
    totalTokens: Number(usageMetadata.totalTokenCount || 0)
  };
}

function extractErrorStatus(err) {
  const direct = Number(err?.status ?? err?.statusCode ?? err?.code);
  if (Number.isFinite(direct) && direct >= 100 && direct <= 599) return direct;
  const nested = Number(err?.error?.code ?? err?.cause?.status);
  if (Number.isFinite(nested) && nested >= 100 && nested <= 599) return nested;
  return null;
}

function inferUpstreamStatus(err) {
  const explicit = extractErrorStatus(err);
  if (explicit !== null) return explicit;
  if (err && typeof err.upstreamStatus === "number") return err.upstreamStatus;

  const msg = String(err?.message || "");
  if (/RESOURCE_EXHAUSTED|\b429\b|quota|rate limit/i.test(msg)) return 429;
  if (/\b503\b|UNAVAILABLE|high demand/i.test(msg)) return 503;
  if (/\b404\b|NOT_FOUND|is not found/i.test(msg)) return 404;
  if (/\b401\b|UNAUTHENTICATED/i.test(msg)) return 401;
  if (/\b403\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) return 403;
  return null;
}

/**
 * Determines whether a raw SDK/network error should trigger primary-model retries.
 * Retries 429, 503, and transient network timeout/reset errors; never retries
 * 400, 401, 403, 404, or user-aborted requests.
 */
function isRetryableError(err) {
  if (!err || err instanceof AiServiceError) return false;
  if (err.name === "AbortError") return false;

  const status = inferUpstreamStatus(err);
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return false;
  }
  if (status === 429 || status === 503) {
    return true;
  }

  const netCode = String(err?.code || err?.cause?.code || "");
  if (/^(ECONNRESET|ETIMEDOUT|EAI_AGAIN|ECONNREFUSED|ENOTFOUND|EPIPE|UND_ERR_)/i.test(netCode)) {
    return true;
  }

  const msg = String(err?.message || "");
  return /ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|UND_ERR_|socket hang up|network timeout|timed out/i.test(msg);
}

/**
 * Determines whether a failed primary-model call should fall back to GEMINI_FALLBACK_MODEL.
 */
function shouldFallbackToSecondary(err, { primaryModel, fallbackModel, timedOut, externalAborted }) {
  if (timedOut || externalAborted) return false;
  if (!fallbackModel || fallbackModel === primaryModel) return false;

  const status = inferUpstreamStatus(err);
  return status === 503 || status === 429 || status === 404;
}

function extractProviderErrorDetails(err) {
  const httpStatus = inferUpstreamStatus(err);
  const providerCode = err?.error?.code ?? err?.code ?? err?.cause?.code ?? null;
  const providerStatus = err?.error?.status ?? err?.statusText ?? null;
  const rawMsg = String(err?.error?.message || err?.message || err || "Unknown provider error");
  const causeMsg = err?.cause?.message ? String(err.cause.message) : "";
  const combinedMsg =
    causeMsg && !rawMsg.includes(causeMsg) ? `${rawMsg} (${causeMsg})` : rawMsg;
  return {
    httpStatus,
    providerCode,
    providerStatus,
    providerMessage: redactApiKey(combinedMsg)
  };
}

function logProviderDebugFailure(stage, err, model) {
  if (!isAiDebugEnabled()) return;
  const details = extractProviderErrorDetails(err);
  console.error(
    JSON.stringify({
      stage,
      httpStatus: details.httpStatus,
      providerCode: details.providerCode,
      providerStatus: details.providerStatus,
      providerMessage: details.providerMessage,
      model
    })
  );
}

/**
 * Maps raw Gemini SDK / network / safety / timeout errors into safe public errors.
 */
function mapGeminiError(err, { timedOut = false, modelUsed = null, upstreamStatus = null } = {}) {
  if (err instanceof AiServiceError) {
    if (modelUsed && !err.modelUsed) err.modelUsed = modelUsed;
    if (upstreamStatus !== null && err.upstreamStatus === null) err.upstreamStatus = upstreamStatus;
    return err;
  }

  const details = extractProviderErrorDetails(err);
  const resolvedStatus = upstreamStatus ?? details.httpStatus;
  const providerDebug = details.providerMessage;

  if (timedOut) {
    return new AiServiceError(
      504,
      "AI_TIMEOUT",
      "The AI request timed out. Please try again.",
      { modelUsed, upstreamStatus: resolvedStatus, providerDebug }
    );
  }

  const msg = String(err?.message || "");

  if (resolvedStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return new AiServiceError(
      429,
      "AI_QUOTA",
      "The AI service is busy or the quota was reached. Try again shortly.",
      { modelUsed, upstreamStatus: 429, providerDebug }
    );
  }

  if (
    resolvedStatus === 401 ||
    resolvedStatus === 403 ||
    /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED/i.test(msg)
  ) {
    return new AiServiceError(
      503,
      "AI_NOT_CONFIGURED",
      "AI service credentials are invalid or not configured.",
      { modelUsed, upstreamStatus: resolvedStatus || 401, providerDebug }
    );
  }

  if (resolvedStatus === 503 || /\bUNAVAILABLE\b/i.test(msg) || details.providerStatus === "UNAVAILABLE") {
    return new AiServiceError(
      503,
      "AI_BUSY",
      "Gemini is busy right now. Please try again in a moment.",
      { modelUsed, upstreamStatus: 503, providerDebug }
    );
  }

  return new AiServiceError(
    502,
    "AI_FAILED",
    "The AI service failed to generate a response. Please try again.",
    { modelUsed, upstreamStatus: resolvedStatus, providerDebug }
  );
}

function computeJitteredDelay(baseMs) {
  if (baseMs <= 0) return 0;
  // +/- 15% jitter around base delay (~1000ms, ~2500ms)
  return Math.max(1, Math.round(baseMs * (0.85 + Math.random() * 0.3)));
}

/**
 * Waits for delayMs while honoring the combined timeout/client AbortSignal.
 */
function sleepWithSignal(delayMs, signal) {
  if (delayMs <= 0) {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      return Promise.reject(err);
    }
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
      return;
    }

    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error("Aborted");
      err.name = "AbortError";
      reject(err);
    };

    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function createCombinedAbortSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  const state = { timedOut: false };

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    state.timedOut = true;
    controller.abort(new Error("AI_TIMEOUT"));
  }, timeoutMs);

  if (typeof timer.unref === "function") {
    timer.unref();
  }

  return {
    signal: controller.signal,
    state,
    cleanup() {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  };
}

function isSafetyBlock(finishReason, promptFeedback) {
  if (promptFeedback && promptFeedback.blockReason) return true;
  return finishReason === "SAFETY" || finishReason === "PROHIBITED_CONTENT";
}

function buildModelExecutionPlan() {
  const primaryModel = aiConfig.geminiModel;
  const fallbackModel =
    aiConfig.fallbackModel && aiConfig.fallbackModel !== primaryModel
      ? aiConfig.fallbackModel
      : "";
  return { primaryModel, fallbackModel };
}

/**
 * Executes a single streaming attempt for a specific model name.
 */
async function* streamSingleModel({
  client,
  model,
  contents,
  systemInstruction,
  maxOutputTokens,
  abortSignal,
  onFirstChunk
}) {
  let producedAnyText = false;
  let lastUsage;
  let lastFinishReason = null;
  let lastPromptFeedback = null;

  const stream = await client.models.generateContentStream({
    model,
    contents,
    config: {
      systemInstruction,
      maxOutputTokens: maxOutputTokens || aiConfig.maxOutputTokens,
      abortSignal
    }
  });

  for await (const chunk of stream) {
    if (chunk?.promptFeedback) {
      lastPromptFeedback = chunk.promptFeedback;
    }
    if (chunk?.usageMetadata) {
      lastUsage = extractUsage(chunk.usageMetadata);
    }
    const candidateFinish = chunk?.candidates?.[0]?.finishReason;
    if (candidateFinish) {
      lastFinishReason = candidateFinish;
    }

    const deltaText = extractAnswerText(chunk);
    if (deltaText) {
      if (!producedAnyText && typeof onFirstChunk === "function") {
        onFirstChunk();
      }
      producedAnyText = true;
      yield { text: deltaText };
    }
  }

  if (isSafetyBlock(lastFinishReason, lastPromptFeedback) && !producedAnyText) {
    throw new AiServiceError(422, "AI_BLOCKED", "I can't help with that request.", {
      modelUsed: model,
      upstreamStatus: 422
    });
  }

  if (lastFinishReason === "MAX_TOKENS" && !producedAnyText) {
    throw new AiServiceError(
      502,
      "AI_EMPTY",
      "The model ran out of output budget. Try a shorter question.",
      { modelUsed: model, upstreamStatus: 502 }
    );
  }

  yield {
    usage: lastUsage,
    finishReason: lastFinishReason,
    isIncomplete: lastFinishReason === "MAX_TOKENS",
    modelUsed: model
  };
}

/**
 * Streams text deltas and final usage/finish metadata from Gemini.
 * Retries primary up to 2 times (~1000ms, ~2500ms jittered) on retryable errors before
 * any chunk is yielded, then falls back to GEMINI_FALLBACK_MODEL on 503/429/404.
 */
async function* generateStream({ contents, systemInstruction, maxOutputTokens, signal }) {
  const client = getClient();
  const normalizedContents = buildGeminiContents(contents);
  const { primaryModel, fallbackModel } = buildModelExecutionPlan();
  const { signal: combinedSignal, state, cleanup } = createCombinedAbortSignal(
    signal,
    aiConfig.requestTimeoutMs
  );

  let producedAnyText = false;
  let lastPrimaryError = null;

  try {
    const maxPrimaryAttempts = 1 + retryDelaysMs.length;
    for (let attempt = 0; attempt < maxPrimaryAttempts; attempt += 1) {
      try {
        yield* streamSingleModel({
          client,
          model: primaryModel,
          contents: normalizedContents,
          systemInstruction,
          maxOutputTokens,
          abortSignal: combinedSignal,
          onFirstChunk: () => {
            producedAnyText = true;
          }
        });
        return;
      } catch (err) {
        if (signal?.aborted && !state.timedOut) {
          yield {
            finishReason: "ABORTED",
            isIncomplete: true,
            aborted: true,
            modelUsed: primaryModel
          };
          return;
        }

        logProviderDebugFailure("stream_primary", err, primaryModel);
        lastPrimaryError = err;
        const canRetry =
          attempt < retryDelaysMs.length &&
          !producedAnyText &&
          !state.timedOut &&
          !combinedSignal.aborted &&
          isRetryableError(err);

        if (canRetry) {
          try {
            await sleepWithSignal(computeJitteredDelay(retryDelaysMs[attempt]), combinedSignal);
            continue;
          } catch (sleepErr) {
            if (signal?.aborted && !state.timedOut) {
              yield {
                finishReason: "ABORTED",
                isIncomplete: true,
                aborted: true,
                modelUsed: primaryModel
              };
              return;
            }
            throw mapGeminiError(sleepErr, {
              timedOut: state.timedOut,
              modelUsed: primaryModel,
              upstreamStatus: inferUpstreamStatus(err)
            });
          }
        }

        break;
      }
    }

    if (
      !producedAnyText &&
      !combinedSignal.aborted &&
      shouldFallbackToSecondary(lastPrimaryError, {
        primaryModel,
        fallbackModel,
        timedOut: state.timedOut,
        externalAborted: Boolean(signal?.aborted)
      })
    ) {
      try {
        yield* streamSingleModel({
          client,
          model: fallbackModel,
          contents: normalizedContents,
          systemInstruction,
          maxOutputTokens,
          abortSignal: combinedSignal,
          onFirstChunk: () => {
            producedAnyText = true;
          }
        });
        return;
      } catch (fallbackErr) {
        if (signal?.aborted && !state.timedOut) {
          yield {
            finishReason: "ABORTED",
            isIncomplete: true,
            aborted: true,
            modelUsed: fallbackModel
          };
          return;
        }
        logProviderDebugFailure("stream_fallback", fallbackErr, fallbackModel);
        throw mapGeminiError(fallbackErr, {
          timedOut: state.timedOut,
          modelUsed: fallbackModel
        });
      }
    }

    throw mapGeminiError(lastPrimaryError, {
      timedOut: state.timedOut,
      modelUsed: primaryModel
    });
  } finally {
    cleanup();
  }
}

/**
 * Executes a single non-streaming request against a specific model name.
 */
async function generateSingleModel({
  client,
  model,
  contents,
  systemInstruction,
  maxOutputTokens,
  responseMimeType,
  responseSchema,
  abortSignal
}) {
  const requestConfig = {
    systemInstruction,
    maxOutputTokens: maxOutputTokens || aiConfig.maxOutputTokens,
    abortSignal
  };
  if (responseMimeType) {
    requestConfig.responseMimeType = responseMimeType;
  }
  if (responseSchema) {
    requestConfig.responseSchema = responseSchema;
  }

  const response = await client.models.generateContent({
    model,
    contents,
    config: requestConfig
  });

  const finishReason = response?.candidates?.[0]?.finishReason || null;
  const promptFeedback = response?.promptFeedback || null;
  const text = extractAnswerText(response);
  const usage = extractUsage(response?.usageMetadata);

  if (isSafetyBlock(finishReason, promptFeedback) && !text) {
    throw new AiServiceError(422, "AI_BLOCKED", "I can't help with that request.", {
      modelUsed: model,
      upstreamStatus: 422
    });
  }

  if (finishReason === "MAX_TOKENS" && !text) {
    throw new AiServiceError(
      502,
      "AI_EMPTY",
      "The model ran out of output budget. Try a shorter question.",
      { modelUsed: model, upstreamStatus: 502 }
    );
  }

  if (!text) {
    throw new AiServiceError(
      502,
      "AI_FAILED",
      "The AI service returned an empty response. Please try again.",
      { modelUsed: model, upstreamStatus: 502 }
    );
  }

  return {
    text,
    usage,
    finishReason,
    isIncomplete: finishReason === "MAX_TOKENS",
    modelUsed: model
  };
}

/**
 * Non-streaming Gemini generation helper with jittered retries on the primary model
 * and automatic fallback to GEMINI_FALLBACK_MODEL on 503/429/404.
 */
async function generate({
  contents,
  systemInstruction,
  maxOutputTokens,
  responseMimeType,
  responseSchema,
  signal
}) {
  const client = getClient();
  const normalizedContents = buildGeminiContents(contents);
  const { primaryModel, fallbackModel } = buildModelExecutionPlan();
  const { signal: combinedSignal, state, cleanup } = createCombinedAbortSignal(
    signal,
    aiConfig.requestTimeoutMs
  );

  let lastPrimaryError = null;

  try {
    const maxPrimaryAttempts = 1 + retryDelaysMs.length;
    for (let attempt = 0; attempt < maxPrimaryAttempts; attempt += 1) {
      try {
        return await generateSingleModel({
          client,
          model: primaryModel,
          contents: normalizedContents,
          systemInstruction,
          maxOutputTokens,
          responseMimeType,
          responseSchema,
          abortSignal: combinedSignal
        });
      } catch (err) {
        if (signal?.aborted && !state.timedOut) {
          throw new AiServiceError(499, "AI_ABORTED", "Request was cancelled.", {
            modelUsed: primaryModel
          });
        }

        logProviderDebugFailure("generate_primary", err, primaryModel);
        lastPrimaryError = err;
        const canRetry =
          attempt < retryDelaysMs.length &&
          !state.timedOut &&
          !combinedSignal.aborted &&
          isRetryableError(err);

        if (canRetry) {
          try {
            await sleepWithSignal(computeJitteredDelay(retryDelaysMs[attempt]), combinedSignal);
            continue;
          } catch (sleepErr) {
            if (signal?.aborted && !state.timedOut) {
              throw new AiServiceError(499, "AI_ABORTED", "Request was cancelled.", {
                modelUsed: primaryModel
              });
            }
            throw mapGeminiError(sleepErr, {
              timedOut: state.timedOut,
              modelUsed: primaryModel,
              upstreamStatus: inferUpstreamStatus(err)
            });
          }
        }

        break;
      }
    }

    if (
      !combinedSignal.aborted &&
      shouldFallbackToSecondary(lastPrimaryError, {
        primaryModel,
        fallbackModel,
        timedOut: state.timedOut,
        externalAborted: Boolean(signal?.aborted)
      })
    ) {
      try {
        return await generateSingleModel({
          client,
          model: fallbackModel,
          contents: normalizedContents,
          systemInstruction,
          maxOutputTokens,
          responseMimeType,
          responseSchema,
          abortSignal: combinedSignal
        });
      } catch (fallbackErr) {
        if (signal?.aborted && !state.timedOut) {
          throw new AiServiceError(499, "AI_ABORTED", "Request was cancelled.", {
            modelUsed: fallbackModel
          });
        }
        logProviderDebugFailure("generate_fallback", fallbackErr, fallbackModel);
        throw mapGeminiError(fallbackErr, {
          timedOut: state.timedOut,
          modelUsed: fallbackModel
        });
      }
    }

    throw mapGeminiError(lastPrimaryError, {
      timedOut: state.timedOut,
      modelUsed: primaryModel
    });
  } finally {
    cleanup();
  }
}

module.exports = {
  AiServiceError,
  buildGeminiContents,
  extractAnswerText,
  extractUsage,
  mapGeminiError,
  extractProviderErrorDetails,
  isRetryableError,
  isTransientError: isRetryableError,
  generateStream,
  generate,
  setClientFactory,
  setRetryDelaysForTest
};
