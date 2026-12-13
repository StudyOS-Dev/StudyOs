/**
 * Gemini connectivity & diagnostic verification script for StudyOS.
 * Usage:
 *   node scripts/check-gemini.js
 *   node scripts/check-gemini.js --stream
 *   node scripts/check-gemini.js --diagnose
 */

const fs = require("fs");
const path = require("path");

const ENV_PATH = path.resolve(__dirname, "..", ".env");
const envExists = fs.existsSync(ENV_PATH);
const preDotenvApiKey = process.env.GEMINI_API_KEY;

require("dotenv").config({ path: ENV_PATH });

const {
  aiConfig,
  fallbackModel,
  cleanEnvValue,
  isAiConfigured,
  redactApiKey
} = require("../config/ai");
const {
  generate,
  generateStream,
  mapGeminiError,
  extractProviderErrorDetails
} = require("../services/ai/gemini");

const TEST_PROMPT = "Reply with the single word: ok";
const PROXY_ENV_NAMES = [
  "HTTPS_PROXY",
  "HTTP_PROXY",
  "NO_PROXY",
  "https_proxy",
  "http_proxy",
  "no_proxy"
];

function redactText(text, extraKey = "") {
  let out = redactApiKey(text);
  if (extraKey && extraKey.length >= 6) {
    out = out.split(extraKey).join("[REDACTED_KEY]");
  }
  return out;
}

/**
 * Inspects raw key formatting from process.env and .env without ever exposing key characters.
 */
function inspectKeyHygiene() {
  const postDotenvRaw = typeof process.env.GEMINI_API_KEY === "string" ? process.env.GEMINI_API_KEY : "";
  let rawLineValue = "";

  if (preDotenvApiKey === undefined && envExists) {
    try {
      const lines = fs.readFileSync(ENV_PATH, "utf8").split("\n");
      const matchLine = lines.find((line) => /^\s*GEMINI_API_KEY\s*=/.test(line));
      if (matchLine) {
        const eqIdx = matchLine.indexOf("=");
        rawLineValue = matchLine.slice(eqIdx + 1);
      }
    } catch (_) {
      rawLineValue = "";
    }
  }

  const inspectionTarget = rawLineValue || postDotenvRaw;
  const cleanedKey = cleanEnvValue(aiConfig.geminiApiKey || postDotenvRaw);

  return {
    isSet: cleanedKey.length > 0,
    length: cleanedKey.length,
    startsWithAIza: cleanedKey.startsWith("AIza"),
    hasWhitespace:
      postDotenvRaw !== postDotenvRaw.trim() ||
      (rawLineValue.length > 0 && rawLineValue.replace(/\r$/, "") !== rawLineValue.replace(/\r$/, "").trim()),
    hasQuotes: /^['"]|['"]$/.test(inspectionTarget.replace(/\r$/, "").trim()),
    hasCarriageReturn: postDotenvRaw.includes("\r") || rawLineValue.includes("\r"),
    cleanedKey
  };
}

function getGenAiVersion() {
  try {
    const pkgPath = path.resolve(__dirname, "..", "node_modules", "@google", "genai", "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    return pkg.version || "unknown";
  } catch (_) {
    return "unknown";
  }
}

function getSetProxyEnvNames() {
  return PROXY_ENV_NAMES.filter((name) => {
    const val = process.env[name];
    return typeof val === "string" && val.trim().length > 0;
  });
}

function isNetworkFailureInfo(info) {
  if (!info || !info.networkError) return false;
  return /fetch failed|ENOTFOUND|ETIMEDOUT|ECONNREFUSED|ECONNRESET|EAI_AGAIN|UND_ERR_|network|socket/i.test(
    `${info.errorCode || ""} ${info.errorMessage || ""}`
  );
}

async function runRestListModels(apiKey) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models";
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(15000)
    });
    const rawBody = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch (_) {
      parsed = null;
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        errorBody: redactText(rawBody, apiKey),
        parsedError: parsed?.error || null
      };
    }

    const models = Array.isArray(parsed?.models) ? parsed.models : [];
    const targetFullName = `models/${aiConfig.geminiModel}`;
    const hasConfiguredModel = models.some((m) => m && m.name === targetFullName);
    const flashModels = models
      .filter((m) => {
        if (!m || typeof m.name !== "string") return false;
        const methods = Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods
          : [];
        return m.name.toLowerCase().includes("flash") && methods.includes("generateContent");
      })
      .map((m) => m.name.replace(/^models\//, ""))
      .slice(0, 10);

    return {
      ok: true,
      status: res.status,
      totalModels: models.length,
      hasConfiguredModel,
      flashModels
    };
  } catch (err) {
    const causeMsg = err?.cause?.message ? ` (${err.cause.message})` : "";
    return {
      ok: false,
      networkError: true,
      errorCode: err?.cause?.code || err?.code || err?.name || "FETCH_ERROR",
      errorMessage: redactText(`${err?.message || err}${causeMsg}`, apiKey)
    };
  }
}

async function runRestGenerate(apiKey, model) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;
  const startMs = Date.now();

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: TEST_PROMPT }] }]
      }),
      signal: AbortSignal.timeout(20000)
    });

    const latencyMs = Date.now() - startMs;
    const rawBody = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch (_) {
      parsed = null;
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        latencyMs,
        errorBody: redactText(rawBody, apiKey),
        parsedError: parsed?.error || null
      };
    }

    const parts = parsed?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts.map((p) => (p && typeof p.text === "string" ? p.text : "")).join("").trim()
      : "";

    return {
      ok: true,
      status: res.status,
      latencyMs,
      text
    };
  } catch (err) {
    const causeMsg = err?.cause?.message ? ` (${err.cause.message})` : "";
    return {
      ok: false,
      networkError: true,
      latencyMs: Date.now() - startMs,
      errorCode: err?.cause?.code || err?.code || err?.name || "FETCH_ERROR",
      errorMessage: redactText(`${err?.message || err}${causeMsg}`, apiKey)
    };
  }
}

function classifyVerdict({ keyHygiene, step1, step2, step3 }) {
  if (!keyHygiene.isSet) {
    return `KEY_NOT_LOADED (GEMINI_API_KEY is missing or empty in ${ENV_PATH})`;
  }

  if (isNetworkFailureInfo(step1) || isNetworkFailureInfo(step2)) {
    const detail = step1?.errorMessage || step2?.errorMessage || "outbound fetch failed";
    return `NETWORK_BLOCKED (${detail})`;
  }

  const err1Text = `${step1?.errorBody || ""} ${step1?.parsedError?.message || ""}`;
  const err2Text = `${step2?.errorBody || ""} ${step2?.parsedError?.message || ""}`;
  const combinedErrText = `${err1Text} ${err2Text}`;

  if (
    step1?.status === 401 ||
    step2?.status === 401 ||
    ((step1?.status === 400 || step2?.status === 400) &&
      /API_KEY_INVALID|API key not valid/i.test(combinedErrText))
  ) {
    return "KEY_INVALID (Gemini API rejected GEMINI_API_KEY)";
  }

  if (step1?.status === 403 || step2?.status === 403) {
    return "API_NOT_ENABLED (HTTP 403: verify Generative Language API is enabled, billing, or region access)";
  }

  if (step2?.status === 404 || (step1?.ok && !step1.hasConfiguredModel)) {
    const suggestion = step1?.flashModels?.length
      ? ` Try GEMINI_MODEL=${step1.flashModels[0]}`
      : "";
    return `MODEL_NOT_FOUND (Configured model '${aiConfig.geminiModel}' was not found or unsupported.${suggestion})`;
  }

  if (step1?.status === 429 || step2?.status === 429) {
    return "QUOTA_OR_RATE_LIMIT (HTTP 429 from Gemini API: check free-tier quota, RPM/RPD, or billing)";
  }

  if (
    step1?.status === 503 ||
    step2?.status === 503 ||
    step3?.code === "AI_BUSY" ||
    step3?.upstreamStatus === 503
  ) {
    return "PROVIDER_OVERLOADED (Provider busy: wait and retry, or switch GEMINI_MODEL)";
  }

  if (step2?.ok && !step3?.ok) {
    return `SDK_OR_CODE_BUG (Raw REST succeeded, but services/ai/gemini.js failed: ${step3?.code || "UNKNOWN"})`;
  }

  if (step2?.ok && step3?.ok) {
    return "OK (Raw REST and @google/genai SDK both succeeded)";
  }

  return `UNKNOWN_FAILURE (REST status=${step2?.status ?? step1?.status ?? "none"}, SDK=${step3?.code || "none"})`;
}

async function runDiagnose() {
  const keyHygiene = inspectKeyHygiene();
  const rawModel = typeof process.env.GEMINI_MODEL === "string" ? process.env.GEMINI_MODEL : "";
  const proxyNames = getSetProxyEnvNames();

  console.log("=== StudyOS Gemini Diagnostics ===");
  console.log(`cwd: ${process.cwd()}`);
  console.log(`envPath: ${ENV_PATH} (exists: ${envExists})`);
  console.log(
    `GEMINI_API_KEY: set=${keyHygiene.isSet}, length=${keyHygiene.length}, startsWithAIza=${keyHygiene.startsWithAIza}, hasWhitespace=${keyHygiene.hasWhitespace}, hasQuotes=${keyHygiene.hasQuotes}, hasCarriageReturn=${keyHygiene.hasCarriageReturn}`
  );
  console.log(
    `GEMINI_MODEL: ${aiConfig.geminiModel} (rawHasWhitespace=${rawModel !== rawModel.trim()})`
  );
  console.log(`GEMINI_FALLBACK_MODEL: ${fallbackModel || "(disabled)"}`);
  console.log(`Node: ${process.version} | @google/genai: ${getGenAiVersion()}`);
  console.log(
    `Proxy env vars set: ${proxyNames.length > 0 ? proxyNames.join(", ") : "none"}`
  );

  if (!keyHygiene.isSet) {
    console.log("STEP 1 (REST list models): skipped (no API key loaded)");
    console.log("STEP 2 (REST generateContent): skipped (no API key loaded)");
    console.log("STEP 3 (SDK services/ai/gemini.js): skipped (no API key loaded)");
    const verdict = classifyVerdict({ keyHygiene });
    console.log(`VERDICT: ${verdict}`);
    process.exit(1);
  }

  // STEP 1: Raw REST GET models
  const step1 = await runRestListModels(keyHygiene.cleanedKey);
  if (step1.ok) {
    console.log(
      `STEP 1 (REST list models): HTTP ${step1.status} | totalModels=${step1.totalModels} | hasConfiguredModel=${step1.hasConfiguredModel}`
    );
    console.log(
      `STEP 1 flash generateContent models (${step1.flashModels.length}): ${
        step1.flashModels.join(", ") || "none"
      }`
    );
  } else if (step1.networkError) {
    console.log(
      `STEP 1 (REST list models): NETWORK_ERROR (${step1.errorCode}) ${step1.errorMessage}`
    );
  } else {
    console.log(`STEP 1 (REST list models): HTTP ${step1.status} | body=${step1.errorBody}`);
  }

  // STEP 2: Raw REST generateContent
  const step2 = await runRestGenerate(keyHygiene.cleanedKey, aiConfig.geminiModel);
  if (step2.ok) {
    console.log(
      `STEP 2 (REST generateContent): HTTP ${step2.status} | latency=${step2.latencyMs}ms | response=${JSON.stringify(
        step2.text
      )}`
    );
  } else if (step2.networkError) {
    console.log(
      `STEP 2 (REST generateContent): NETWORK_ERROR (${step2.errorCode}) latency=${step2.latencyMs}ms | ${step2.errorMessage}`
    );
  } else {
    console.log(
      `STEP 2 (REST generateContent): HTTP ${step2.status} | latency=${step2.latencyMs}ms | body=${step2.errorBody}`
    );
  }

  // STEP 3: Existing gemini.js SDK path
  const sdkStartMs = Date.now();
  let step3;
  try {
    const result = await generate({
      contents: [{ role: "user", content: TEST_PROMPT }],
      systemInstruction: "You are a connectivity check. Reply concisely.",
      maxOutputTokens: 64
    });
    const latencyMs = Date.now() - sdkStartMs;
    step3 = {
      ok: true,
      latencyMs,
      modelUsed: result.modelUsed || aiConfig.geminiModel,
      finishReason: result.finishReason,
      usage: result.usage,
      text: String(result.text || "").trim()
    };
    console.log(
      `STEP 3 (SDK generate): OK | modelUsed=${step3.modelUsed} | latency=${step3.latencyMs}ms | finishReason=${
        step3.finishReason || "unknown"
      } | usage=${step3.usage ? JSON.stringify(step3.usage) : "unavailable"} | response=${JSON.stringify(
        step3.text
      )}`
    );
  } catch (err) {
    const latencyMs = Date.now() - sdkStartMs;
    const mapped = mapGeminiError(err);
    const details = extractProviderErrorDetails(err);
    step3 = {
      ok: false,
      latencyMs,
      code: mapped.code,
      status: mapped.status,
      upstreamStatus: mapped.upstreamStatus,
      modelUsed: mapped.modelUsed || aiConfig.geminiModel,
      providerDebug: redactText(mapped.providerDebug || details.providerMessage, keyHygiene.cleanedKey)
    };
    console.log(
      `STEP 3 (SDK generate): FAILED | code=${step3.code} | httpStatus=${
        step3.upstreamStatus ?? "unavailable"
      } | model=${step3.modelUsed} | latency=${step3.latencyMs}ms | message=${
        mapped.message
      } | provider=${step3.providerDebug}`
    );
  }

  const verdict = classifyVerdict({ keyHygiene, step1, step2, step3 });
  console.log(`VERDICT: ${verdict}`);
  process.exit(verdict.startsWith("OK") ? 0 : 1);
}

async function main() {
  if (process.argv.includes("--diagnose")) {
    await runDiagnose();
    return;
  }

  const isStreamMode = process.argv.includes("--stream");

  console.log(`GEMINI_API_KEY configured: ${isAiConfigured() ? "yes" : "no"}`);
  console.log(`GEMINI_MODEL: ${aiConfig.geminiModel}`);
  console.log(`GEMINI_FALLBACK_MODEL: ${fallbackModel || "(disabled)"}`);
  console.log(`Mode: ${isStreamMode ? "stream" : "generate"}`);

  if (!isAiConfigured()) {
    console.error("Error [AI_NOT_CONFIGURED]: GEMINI_API_KEY is not set in backend/.env.");
    process.exit(1);
  }

  const startMs = Date.now();

  try {
    if (isStreamMode) {
      let deltaCount = 0;
      let text = "";
      let usage;
      let finishReason = null;
      let modelUsed = aiConfig.geminiModel;

      for await (const part of generateStream({
        contents: [{ role: "user", content: TEST_PROMPT }],
        systemInstruction: "You are a connectivity check. Reply concisely.",
        maxOutputTokens: 64
      })) {
        if (part.text) {
          deltaCount += 1;
          text += part.text;
        } else {
          if (part.usage) usage = part.usage;
          if (part.finishReason) finishReason = part.finishReason;
          if (part.modelUsed) modelUsed = part.modelUsed;
        }
      }

      const latencyMs = Date.now() - startMs;
      console.log(`Model used: ${modelUsed}`);
      console.log(`Latency: ${latencyMs} ms`);
      console.log(`Deltas: ${deltaCount}`);
      console.log(`finishReason: ${finishReason || "unknown"}`);
      console.log(`Usage: ${usage ? JSON.stringify(usage) : "unavailable"}`);
      console.log(`Response: ${text.trim()}`);
    } else {
      const result = await generate({
        contents: [{ role: "user", content: TEST_PROMPT }],
        systemInstruction: "You are a connectivity check. Reply concisely.",
        maxOutputTokens: 64
      });

      const latencyMs = Date.now() - startMs;
      console.log(`Model used: ${result.modelUsed || aiConfig.geminiModel}`);
      console.log(`Latency: ${latencyMs} ms`);
      console.log(`finishReason: ${result.finishReason || "unknown"}`);
      console.log(`Usage: ${result.usage ? JSON.stringify(result.usage) : "unavailable"}`);
      console.log(`Response: ${String(result.text || "").trim()}`);
    }

    process.exit(0);
  } catch (err) {
    const mapped = mapGeminiError(err);
    const latencyMs = Date.now() - startMs;
    console.error(`Latency: ${latencyMs} ms`);
    console.error(`Model attempted: ${mapped.modelUsed || aiConfig.geminiModel}`);
    console.error(`HTTP upstream status: ${mapped.upstreamStatus ?? "unavailable"}`);
    console.error(`Error [${mapped.code}] (${mapped.status}): ${mapped.message}`);
    process.exit(1);
  }
}

main();
