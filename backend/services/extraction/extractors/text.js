const fs = require("fs");
const path = require("path");

/**
 * Splits Markdown content into heading-delimited section units while ignoring
 * lines inside fenced code blocks (``` or ~~~).
 */
function splitMarkdownSections(markdownText, fallbackTitle = "Document") {
  const lines = markdownText.split("\n");
  const units = [];
  const headingStack = []; // [{ level, title }]
  let buffer = [];
  let currentHeading = fallbackTitle;
  let inFence = false;
  let fenceChar = "";
  let sectionIndex = 0;

  function flushSection() {
    const body = buffer.join("\n").trim();
    if (body.length > 0) {
      sectionIndex += 1;
      units.push({
        text: body,
        kind: "section",
        index: sectionIndex,
        heading: currentHeading
      });
    }
    buffer = [];
  }

  for (const line of lines) {
    const trimmed = line.trim();

    // Track fenced code blocks so `#` comments inside code are not treated as headings
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      buffer.push(line);
      continue;
    }

    if (!inFence) {
      const headingMatch = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (headingMatch) {
        flushSection();
        const level = headingMatch[1].length;
        const title = headingMatch[2].trim();

        while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= level) {
          headingStack.pop();
        }
        headingStack.push({ level, title });

        currentHeading = headingStack.map((h) => h.title).join(" > ");
        buffer.push(line);
        continue;
      }
    }

    buffer.push(line);
  }

  flushSection();

  if (units.length === 0 && markdownText.trim().length > 0) {
    units.push({
      text: markdownText.trim(),
      kind: "section",
      index: 1,
      heading: fallbackTitle
    });
  }

  return units;
}

/**
 * Extracts text from .txt and .md resources.
 * Rejects files containing NUL bytes as binary content and splits Markdown by headings.
 */
async function extract(input) {
  const readStart = Date.now();
  const buffer = input.buffer || (await fs.promises.readFile(input.filePath));
  const fileReadMs = input.buffer ? 0 : Date.now() - readStart;
  const parseStart = Date.now();

  // Reject binary payloads masquerading as text
  if (buffer.includes(0)) {
    return {
      status: "failed",
      statusReason: "Binary content",
      units: [],
      warnings: [],
      timings: { fileReadMs, parseMs: Date.now() - parseStart }
    };
  }

  let text = buffer.toString("utf8");
  // Strip UTF-8 BOM if present
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const ext = (input.ext || path.extname(input.name || input.filePath || "")).toLowerCase();
  const baseName = input.name || "Document";

  if (ext === ".md") {
    const units = splitMarkdownSections(text, baseName);
    return {
      units,
      warnings: [],
      timings: { fileReadMs, parseMs: Date.now() - parseStart }
    };
  }

  const trimmed = text.trim();
  return {
    units: trimmed ? [{ text: trimmed, kind: "file", index: null }] : [],
    warnings: [],
    timings: { fileReadMs, parseMs: Date.now() - parseStart }
  };
}

module.exports = {
  extract,
  splitMarkdownSections
};
