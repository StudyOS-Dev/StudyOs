const crypto = require("crypto");
const { convert } = require("html-to-text");

const MIN_NOTE_TEXT_CHARS = 20;

/**
 * Strips inline images and embedded data: URIs BEFORE HTML parsing so large pasted
 * base64 images never consume parser memory or blow up extracted text.
 */
function stripImagesAndDataUris(html) {
  if (!html || typeof html !== "string") return "";
  return html
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/data:[^"')\s>]+/gi, "");
}

/**
 * Converts HTML note content into clean plaintext/Markdown-friendly text,
 * preserving KaTeX delimiters (\( ... \), $$ ... $$) and prepending the note title.
 */
async function extract(input) {
  const title = typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Untitled Note";
  const rawHtml = typeof input.content === "string" ? input.content : "";

  const cleanedHtml = stripImagesAndDataUris(rawHtml);

  const bodyText = convert(cleanedHtml, {
    wordwrap: false,
    selectors: [
      { selector: "img", format: "skip" },
      { selector: "table", format: "dataTable" },
      { selector: "h1", options: { uppercase: false } },
      { selector: "h2", options: { uppercase: false } },
      { selector: "h3", options: { uppercase: false } },
      { selector: "h4", options: { uppercase: false } },
      { selector: "h5", options: { uppercase: false } },
      { selector: "h6", options: { uppercase: false } }
    ]
  })
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const finalText = bodyText ? `${title}\n\n${bodyText}` : title;
  const fingerprint = crypto.createHash("sha256").update(finalText).digest("hex");

  if (finalText.trim().length < MIN_NOTE_TEXT_CHARS) {
    return {
      status: "low_text",
      statusReason: "Note is empty",
      units: [],
      fingerprint,
      warnings: []
    };
  }

  return {
    units: [
      {
        text: finalText,
        kind: "section",
        index: 1,
        heading: title
      }
    ],
    fingerprint,
    warnings: []
  };
}

module.exports = {
  extract,
  stripImagesAndDataUris,
  MIN_NOTE_TEXT_CHARS
};
