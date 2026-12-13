/**
 * AI utility endpoints (Notes Writing Assistant).
 * Mounted under /api in server.js.
 */

const express = require("express");
const { z } = require("zod");

const { requireApiAuth } = require("../middleware/auth");
const { aiPerMinuteLimiter, aiPerDayLimiter } = require("../middleware/aiRateLimit");
const { aiConfig, isAiConfigured, isAiDebugEnabled } = require("../config/ai");
const { generate, AiServiceError } = require("../services/ai/gemini");
const { NOTES_SYSTEM_PROMPT } = require("../services/ai/prompts");

const router = express.Router();

const notesAssistSchema = z.object({
  action: z.enum(["improve", "grammar", "summarize", "explain", "continue"]),
  text: z
    .string()
    .max(20000, "Selected text cannot exceed 20,000 characters.")
    .refine((val) => val.trim().length > 0, "Text cannot be empty."),
  context: z.string().max(3000, "Context cannot exceed 3,000 characters.").optional()
});

/**
 * POST /api/ai/notes-assist
 * Transforms note selection/context into improved prose, grammar fixes, summaries,
 * explanations, or continuations without mutating the database.
 */
router.post(
  "/ai/notes-assist",
  requireApiAuth,
  aiPerMinuteLimiter,
  aiPerDayLimiter,
  async (req, res) => {
    const startMs = Date.now();
    const userId = String(req.session.user.id);

    const parsed = notesAssistSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: firstIssue?.message || "Invalid request payload."
      });
    }

    if (!isAiConfigured()) {
      return res.status(503).json({
        code: "AI_NOT_CONFIGURED",
        message: "AI features are not configured on this server."
      });
    }

    const { action, text, context } = parsed.data;
    const abortController = new AbortController();

    const onClose = () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    };
    res.on("close", onClose);

    try {
      let userPrompt = `<selection>\n${text}\n</selection>`;
      if (context && context.trim().length > 0) {
        userPrompt += `\n\n<context>\n${context}\n</context>`;
      }

      const result = await generate({
        contents: [{ role: "user", content: userPrompt }],
        systemInstruction: NOTES_SYSTEM_PROMPT(action),
        maxOutputTokens: 4096,
        signal: abortController.signal
      });

      const modelUsed = result.modelUsed || aiConfig.geminiModel;

      console.log(
        JSON.stringify({
          event: "ai_notes_assist",
          userId,
          action,
          model: modelUsed,
          promptTokens: result.usage?.promptTokens ?? 0,
          outputTokens: result.usage?.outputTokens ?? 0,
          latencyMs: Date.now() - startMs,
          status: "ok"
        })
      );

      return res.status(200).json({
        result: result.text,
        action,
        modelUsed,
        usage: result.usage
      });
    } catch (err) {
      if (abortController.signal.aborted && res.writableEnded) {
        return;
      }

      const mapped =
        err instanceof AiServiceError
          ? err
          : new AiServiceError(
              502,
              "AI_FAILED",
              "The AI service failed to process your note. Please try again."
            );

      console.log(
        JSON.stringify({
          event: "ai_notes_assist",
          userId,
          action,
          model: mapped.modelUsed || aiConfig.geminiModel,
          upstreamStatus: mapped.upstreamStatus ?? null,
          latencyMs: Date.now() - startMs,
          status: mapped.code
        })
      );

      if (!res.headersSent) {
        const errorBody = {
          code: mapped.code,
          message: mapped.message
        };
        if (isAiDebugEnabled() && mapped.providerDebug) {
          errorBody.debug = mapped.providerDebug;
        }
        return res.status(mapped.status).json(errorBody);
      }
    } finally {
      res.removeListener("close", onClose);
    }
  }
);

module.exports = router;
