const TARGET_CHUNK_CHARS = 4000;
const MAX_CHUNK_CHARS = 5000;
const OVERLAP_CHARS = 400;
const MAX_UNITS_PER_SPAN = 3;
const MIN_CHUNK_NON_WHITESPACE_CHARS = 20;

/**
 * Formats a human-readable citation label from a unit kind, range, and optional heading.
 */
function formatLocatorLabel(kind, start, end, heading) {
  if (kind === "page") {
    if (start === null) return "Page";
    return start === end ? `p. ${start}` : `pp. ${start}-${end}`;
  }
  if (kind === "slide") {
    if (start === null) return "Slide";
    return start === end ? `Slide ${start}` : `Slides ${start}-${end}`;
  }
  if (kind === "section") {
    return heading && heading.trim() ? heading.trim() : "Section";
  }
  return "Document";
}

/**
 * Counts non-whitespace characters so near-empty chunks can be discarded.
 */
function countNonWhitespace(text) {
  return text.replace(/\s+/g, "").length;
}

/**
 * Splits an oversized string into pieces <= maxChars, preferring paragraph boundaries,
 * then sentence boundaries, and hard-splitting only as a last resort.
 */
function splitOversizedSegments(text, maxChars) {
  const result = [];
  const paragraphs = text.split(/\n{2,}/);

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    if (trimmedPara.length <= maxChars) {
      result.push(trimmedPara);
      continue;
    }

    // Paragraph exceeds maxChars: split on sentence boundaries
    const sentences = trimmedPara.split(/(?<=[.!?])\s+|\n+/);
    let current = "";

    for (const sentence of sentences) {
      const s = sentence.trim();
      if (!s) continue;

      if (s.length > maxChars) {
        if (current) {
          result.push(current);
          current = "";
        }
        // Hard-split oversized sentence/token sequence
        for (let i = 0; i < s.length; i += TARGET_CHUNK_CHARS) {
          result.push(s.slice(i, i + TARGET_CHUNK_CHARS));
        }
        continue;
      }

      const candidate = current ? `${current} ${s}` : s;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) result.push(current);
        current = s;
      }
    }

    if (current) {
      result.push(current);
    }
  }

  return result;
}

/**
 * Computes a clean trailing overlap snippet (~OVERLAP_CHARS) snapped to a word boundary
 * when possible so split chunks keep local context.
 */
function getTrailingOverlap(text, overlapChars) {
  if (!text || text.length <= overlapChars) return text || "";
  const slice = text.slice(text.length - overlapChars);
  const firstSpace = slice.search(/\s+/);
  if (firstSpace > 0 && firstSpace < slice.length - 20) {
    return slice.slice(firstSpace).trimStart();
  }
  return slice.trimStart();
}

/**
 * Splits a single unit's text into one or more chunks within MAX_CHUNK_CHARS,
 * preserving OVERLAP_CHARS between consecutive chunks of that unit.
 */
function splitSingleUnitText(text) {
  const cleaned = (text || "").trim();
  if (!cleaned) return [];

  if (cleaned.length <= MAX_CHUNK_CHARS) {
    return [cleaned];
  }

  const segments = splitOversizedSegments(cleaned, MAX_CHUNK_CHARS);
  const chunks = [];
  let current = "";

  for (const seg of segments) {
    const separator = current ? "\n\n" : "";
    if ((current + separator + seg).length <= TARGET_CHUNK_CHARS) {
      current = current + separator + seg;
      continue;
    }

    if (current) {
      chunks.push(current);
      const overlap = getTrailingOverlap(current, OVERLAP_CHARS);
      if (overlap && (overlap + "\n\n" + seg).length <= MAX_CHUNK_CHARS) {
        current = `${overlap}\n\n${seg}`;
      } else {
        current = seg;
      }
    } else {
      current = seg;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Truncates extracted units to stay within maxTotalChars, adding a 'truncated' flag if cut.
 */
function applyCharacterCap(units, maxTotalChars) {
  if (!maxTotalChars || maxTotalChars <= 0) {
    return { units, truncated: false };
  }

  let remaining = maxTotalChars;
  const capped = [];
  let truncated = false;

  for (const unit of units) {
    if (remaining <= 0) {
      truncated = true;
      break;
    }
    const text = typeof unit.text === "string" ? unit.text : "";
    if (text.length <= remaining) {
      capped.push(unit);
      remaining -= text.length;
    } else {
      capped.push({ ...unit, text: text.slice(0, remaining) });
      remaining = 0;
      truncated = true;
      break;
    }
  }

  return { units: capped, truncated };
}

/**
 * Converts extractor units into citation-ready chunks with token estimates and locators.
 * Pure function with no database access.
 */
function chunkUnits(rawUnits, options = {}) {
  const maxTotalChars = options.maxTotalChars || 0;
  const { units, truncated } = applyCharacterCap(Array.isArray(rawUnits) ? rawUnits : [], maxTotalChars);

  const outputChunks = [];
  let pendingSpan = null; // Used to combine small adjacent page/slide units up to 3 units

  function flushSpan() {
    if (!pendingSpan) return;
    const combinedText = pendingSpan.texts.join("\n\n").trim();
    if (countNonWhitespace(combinedText) >= MIN_CHUNK_NON_WHITESPACE_CHARS) {
      const charCount = combinedText.length;
      outputChunks.push({
        text: combinedText,
        charCount,
        tokenEstimate: Math.ceil(charCount / 4),
        locator: {
          kind: pendingSpan.kind,
          start: pendingSpan.start,
          end: pendingSpan.end,
          label: formatLocatorLabel(pendingSpan.kind, pendingSpan.start, pendingSpan.end, pendingSpan.heading)
        }
      });
    }
    pendingSpan = null;
  }

  for (const unit of units) {
    const unitText = typeof unit.text === "string" ? unit.text.trim() : "";
    if (!unitText) continue;

    const kind = unit.kind || "file";
    const index = typeof unit.index === "number" ? unit.index : null;
    const heading = unit.heading || "";
    const isSpanMergeable = (kind === "page" || kind === "slide") && index !== null;

    if (isSpanMergeable && unitText.length <= TARGET_CHUNK_CHARS) {
      if (
        pendingSpan &&
        pendingSpan.kind === kind &&
        pendingSpan.count < MAX_UNITS_PER_SPAN &&
        (pendingSpan.charLen + 2 + unitText.length) <= TARGET_CHUNK_CHARS
      ) {
        pendingSpan.texts.push(unitText);
        pendingSpan.charLen += 2 + unitText.length;
        pendingSpan.end = index;
        pendingSpan.count += 1;
        continue;
      }

      flushSpan();
      pendingSpan = {
        kind,
        start: index,
        end: index,
        heading,
        count: 1,
        charLen: unitText.length,
        texts: [unitText]
      };
      continue;
    }

    // Non-mergeable or large unit: flush any pending span first, then split cleanly
    flushSpan();
    const parts = splitSingleUnitText(unitText);
    for (const part of parts) {
      if (countNonWhitespace(part) < MIN_CHUNK_NON_WHITESPACE_CHARS) continue;
      const charCount = part.length;
      outputChunks.push({
        text: part,
        charCount,
        tokenEstimate: Math.ceil(charCount / 4),
        locator: {
          kind,
          start: index,
          end: index,
          label: formatLocatorLabel(kind, index, index, heading)
        }
      });
    }
  }

  flushSpan();

  let totalCharCount = 0;
  let totalTokenEstimate = 0;
  const indexedChunks = outputChunks.map((chunk, idx) => {
    totalCharCount += chunk.charCount;
    totalTokenEstimate += chunk.tokenEstimate;
    return {
      chunkIndex: idx,
      ...chunk
    };
  });

  return {
    chunks: indexedChunks,
    charCount: totalCharCount,
    tokenEstimate: totalTokenEstimate,
    truncated
  };
}

module.exports = {
  chunkUnits,
  formatLocatorLabel,
  TARGET_CHUNK_CHARS,
  MAX_CHUNK_CHARS,
  OVERLAP_CHARS,
  MAX_UNITS_PER_SPAN,
  MIN_CHUNK_NON_WHITESPACE_CHARS
};
