const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const MAX_PDF_PAGES = 500;
const LOW_TEXT_AVG_CHARS_PER_PAGE = 40;
const LOW_TEXT_TOTAL_CHARS = 100;

let pdfjsPromise = null;
let cachedStandardFontDataUrl = undefined;

function getStandardFontDataUrl() {
  if (cachedStandardFontDataUrl !== undefined) {
    return cachedStandardFontDataUrl;
  }
  try {
    const pkgDir = path.dirname(require.resolve("pdfjs-dist/package.json"));
    const fontsDir = path.join(pkgDir, "standard_fonts");
    if (fs.existsSync(fontsDir)) {
      cachedStandardFontDataUrl = pathToFileURL(fontsDir + path.sep).href;
      return cachedStandardFontDataUrl;
    }
  } catch (_) {
    // Optional; ignore if path cannot be resolved
  }
  cachedStandardFontDataUrl = null;
  return null;
}

/**
 * Lazily imports and caches the ESM pdfjs-dist legacy build inside CommonJS Node 24.
 */
async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").catch((err) => {
      pdfjsPromise = null;
      throw err;
    });
  }
  return pdfjsPromise;
}

/**
 * Joins pdfjs text content items into readable lines and paragraphs using EOL flags
 * and vertical baseline shifts.
 */
function joinPdfTextItems(items) {
  if (!Array.isArray(items) || items.length === 0) return "";

  const lines = [];
  let currentLine = "";
  let prevY = null;

  for (const item of items) {
    if (!item || typeof item.str !== "string") continue;

    const str = item.str;
    const y = Array.isArray(item.transform) && item.transform.length >= 6 ? item.transform[5] : null;

    if (prevY !== null && y !== null) {
      const yDiff = Math.abs(y - prevY);
      if (yDiff > 2) {
        if (currentLine.trim().length > 0) {
          lines.push(currentLine.trimEnd());
        }
        // Larger vertical gap indicates a new paragraph
        if (yDiff > 18 && lines.length > 0 && lines[lines.length - 1] !== "") {
          lines.push("");
        }
        currentLine = "";
      }
    }

    if (currentLine.length > 0 && str.length > 0 && !currentLine.endsWith(" ") && !str.startsWith(" ")) {
      currentLine += " ";
    }
    currentLine += str;

    if (item.hasEOL) {
      if (currentLine.trim().length > 0) {
        lines.push(currentLine.trimEnd());
      }
      currentLine = "";
      prevY = null;
    } else if (y !== null) {
      prevY = y;
    }
  }

  if (currentLine.trim().length > 0) {
    lines.push(currentLine.trimEnd());
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Extracts per-page text from PDF files using pdfjs-dist.
 * Flags scanned/low-text PDFs while still preserving whatever text was found.
 */
async function extract(input) {
  const readStart = Date.now();
  const rawBuffer = input.buffer || (await fs.promises.readFile(input.filePath));
  const fileReadMs = input.buffer ? 0 : Date.now() - readStart;
  const data = new Uint8Array(rawBuffer);

  const parseStart = Date.now();
  const pdfjs = await getPdfJs();
  const standardFontDataUrl = getStandardFontDataUrl();

  let loadingTask = null;
  let doc = null;
  const signal = input.signal || null;

  const onAbort = () => {
    if (doc && typeof doc.destroy === "function") {
      Promise.resolve(doc.destroy()).catch(() => {});
    }
    if (loadingTask && typeof loadingTask.destroy === "function") {
      Promise.resolve(loadingTask.destroy()).catch(() => {});
    }
  };

  if (signal) {
    if (signal.aborted) {
      return {
        status: "failed",
        statusReason: "Timed out",
        units: [],
        pageCount: 0,
        warnings: [],
        timings: { fileReadMs, parseMs: Date.now() - parseStart }
      };
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    try {
      const getDocumentParams = {
        data,
        verbosity: 0,
        isEvalSupported: false,
        disableFontFace: true,
        useSystemFonts: true,
        useWorkerFetch: false
      };
      if (standardFontDataUrl) {
        getDocumentParams.standardFontDataUrl = standardFontDataUrl;
      }

      loadingTask = pdfjs.getDocument(getDocumentParams);
      doc = await loadingTask.promise;
    } catch (err) {
      const msg = err && err.message ? err.message : "";
      if (signal && signal.aborted) {
        return {
          status: "failed",
          statusReason: "Timed out",
          units: [],
          pageCount: 0,
          warnings: [],
          timings: { fileReadMs, parseMs: Date.now() - parseStart }
        };
      }
      if (err && (err.name === "PasswordException" || /password|encrypt/i.test(msg))) {
        return {
          status: "failed",
          statusReason: "PDF is password-protected or encrypted.",
          units: [],
          pageCount: 0,
          warnings: [],
          timings: { fileReadMs, parseMs: Date.now() - parseStart }
        };
      }
      return {
        status: "failed",
        statusReason: "PDF file appears corrupted or unreadable.",
        units: [],
        pageCount: 0,
        warnings: [],
        timings: { fileReadMs, parseMs: Date.now() - parseStart }
      };
    }

    const warnings = [];
    const totalPages = doc.numPages || 0;
    const pagesToProcess = Math.min(totalPages, MAX_PDF_PAGES);
    if (totalPages > MAX_PDF_PAGES) {
      warnings.push("truncated");
    }

    const units = [];
    let totalChars = 0;
    let emptyPages = 0;

    try {
      for (let pageNum = 1; pageNum <= pagesToProcess; pageNum++) {
        if (signal && signal.aborted) {
          return {
            status: "failed",
            statusReason: "Timed out",
            units: [],
            pageCount: totalPages,
            warnings,
            timings: { fileReadMs, parseMs: Date.now() - parseStart }
          };
        }

        const page = await doc.getPage(pageNum);
        const textContent = await page.getTextContent();
        const pageText = joinPdfTextItems(textContent.items);

        if (pageText.length === 0) {
          emptyPages += 1;
        } else {
          totalChars += pageText.length;
          units.push({
            text: pageText,
            kind: "page",
            index: pageNum
          });
        }
      }
    } catch (_pageErr) {
      return {
        status: "failed",
        statusReason: signal && signal.aborted ? "Timed out" : "Failed while reading PDF pages.",
        units: [],
        pageCount: totalPages,
        warnings,
        timings: { fileReadMs, parseMs: Date.now() - parseStart }
      };
    }

    if (emptyPages > 0 && emptyPages < pagesToProcess) {
      warnings.push("some_pages_empty");
    }

    const parseMs = Date.now() - parseStart;
    const avgCharsPerPage = pagesToProcess > 0 ? totalChars / pagesToProcess : 0;
    if (avgCharsPerPage < LOW_TEXT_AVG_CHARS_PER_PAGE || totalChars < LOW_TEXT_TOTAL_CHARS) {
      return {
        status: "low_text",
        statusReason: "Looks like a scanned PDF. No OCR yet.",
        units,
        pageCount: totalPages,
        warnings,
        timings: { fileReadMs, parseMs }
      };
    }

    return {
      units,
      pageCount: totalPages,
      warnings,
      timings: { fileReadMs, parseMs }
    };
  } finally {
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
    if (doc) {
      if (typeof doc.cleanup === "function") {
        try {
          await doc.cleanup();
        } catch (_) {}
      }
      if (typeof doc.destroy === "function") {
        try {
          await doc.destroy();
        } catch (_) {}
      }
    }
    if (loadingTask && typeof loadingTask.destroy === "function") {
      try {
        await loadingTask.destroy();
      } catch (_) {}
    }
  }
}

module.exports = {
  extract,
  joinPdfTextItems,
  MAX_PDF_PAGES
};
