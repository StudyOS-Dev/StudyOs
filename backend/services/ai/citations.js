/**
 * Parses and validates inline citation markers ([C12], [C12][C14], [C12, C14], [F1])
 * against the per-request citationIndex. Never invents or keeps unknown citations.
 */

const CITATION_GROUP_RE = /\[((?:[CF]\d+)(?:\s*,\s*(?:[CF]\d+))*)\]/g;

function lookupCitation(citationIndex, id) {
  if (!citationIndex || !id) return null;
  if (citationIndex instanceof Map) {
    return citationIndex.get(id) || null;
  }
  return Object.prototype.hasOwnProperty.call(citationIndex, id)
    ? citationIndex[id]
    : null;
}

/**
 * Extracts unique citation metadata objects in order of first appearance in text.
 * Unknown citation IDs are ignored.
 */
function extractCitations(text, citationIndex) {
  if (!text || typeof text !== "string") return [];
  const seen = new Set();
  const result = [];
  const regex = new RegExp(CITATION_GROUP_RE.source, "g");
  let match;

  while ((match = regex.exec(text)) !== null) {
    const ids = match[1].split(/\s*,\s*/);
    for (const rawId of ids) {
      const id = rawId.trim();
      if (!id || seen.has(id)) continue;
      const meta = lookupCitation(citationIndex, id);
      if (meta) {
        seen.add(id);
        result.push({ ...meta });
      }
    }
  }

  return result;
}

/**
 * Removes citation markers whose IDs do not exist in citationIndex.
 * If a grouped marker like "[C1, C99]" contains one valid ID and one invalid ID,
 * only the valid ID "[C1]" is preserved.
 */
function stripUnknownMarkers(text, citationIndex) {
  if (!text || typeof text !== "string") return "";

  const replaced = text.replace(
    / ?\[((?:[CF]\d+)(?:\s*,\s*(?:[CF]\d+))*)\]/g,
    (fullMatch, inner) => {
      const hadLeadingSpace = fullMatch.startsWith(" ");
      const ids = inner.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
      const validIds = ids.filter((id) => Boolean(lookupCitation(citationIndex, id)));

      if (validIds.length === 0) {
        return "";
      }

      const formatted = `[${validIds.join(", ")}]`;
      return hadLeadingSpace ? ` ${formatted}` : formatted;
    }
  );

  return replaced.trim();
}

module.exports = {
  CITATION_GROUP_RE,
  extractCitations,
  stripUnknownMarkers
};
