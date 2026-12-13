/**
 * Pure keyword relevance scoring and multi-source budget allocation for chunks.
 * Designed to be deterministic and unit-testable with zero DB dependencies.
 */

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "could", "did", "do", "does", "doing", "done", "for", "from", "had",
  "has", "have", "having", "he", "her", "here", "hers", "him", "his", "how",
  "i", "if", "in", "into", "is", "it", "its", "just", "me", "more", "most",
  "my", "no", "not", "of", "on", "or", "our", "ours", "out", "over", "she",
  "should", "so", "some", "such", "than", "that", "the", "their", "theirs",
  "them", "then", "there", "these", "they", "this", "those", "through", "to",
  "too", "under", "up", "very", "was", "we", "were", "what", "when", "where",
  "which", "while", "who", "whom", "why", "will", "with", "would", "you",
  "your", "yours", "about", "explain", "tell", "give", "please", "summarize"
]);

/**
 * Tokenizes text into normalized non-stopword terms for keyword overlap scoring.
 */
function tokenize(text) {
  if (!text || typeof text !== "string") return [];
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return matches.filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

/**
 * Estimates tokens for a chunk when tokenEstimate is missing.
 */
function getChunkTokens(chunk) {
  if (Number.isFinite(chunk?.tokenEstimate) && chunk.tokenEstimate > 0) {
    return chunk.tokenEstimate;
  }
  const len = typeof chunk?.text === "string" ? chunk.text.length : 0;
  return Math.max(1, Math.ceil(len / 4));
}

/**
 * Computes smoothed inverse document frequency across all candidate chunks
 * so rare matching terms contribute more than common terms.
 */
function computeIdf(chunks) {
  const docFreq = new Map();
  const totalDocs = chunks.length || 1;

  for (const chunk of chunks) {
    const uniqueTokens = new Set(tokenize(chunk.text));
    for (const token of uniqueTokens) {
      docFreq.set(token, (docFreq.get(token) || 0) + 1);
    }
  }

  const idf = new Map();
  for (const [token, df] of docFreq.entries()) {
    idf.set(token, Math.log(1 + totalDocs / (1 + df)));
  }
  return idf;
}

/**
 * Scores a single chunk against unique question terms and precomputed IDF weights.
 */
function scoreChunk(chunk, questionTerms, idf) {
  const chunkTokens = tokenize(chunk.text);
  const chunkTermCounts = new Map();
  for (const tok of chunkTokens) {
    chunkTermCounts.set(tok, (chunkTermCounts.get(tok) || 0) + 1);
  }

  let score = 0;
  for (const qTerm of questionTerms) {
    const tf = chunkTermCounts.get(qTerm) || 0;
    if (tf > 0) {
      const weight = idf.get(qTerm) ?? 1.0;
      // Diminishing returns for repeated occurrences of the same term
      score += weight * (1 + Math.log(tf));
    }
  }

  // Bonus for matching section/slide/page locator labels
  const locatorTokens = new Set(tokenize(chunk.locator?.label || ""));
  for (const qTerm of questionTerms) {
    if (locatorTokens.has(qTerm)) {
      score += 0.75;
    }
  }

  // Small bonus for the first chunk of a source (intro/overview context)
  if (chunk.chunkIndex === 0) {
    score += 0.5;
  }

  return score;
}

/**
 * Selects chunks across multiple sources within maxTokens using round-robin
 * by best relevance score, then restores original chunkIndex order per source.
 *
 * @param {Array<{sourceType: string, sourceId: string, name: string, chunks: Array}>} sourceGroups
 * @param {string} question
 * @param {number} maxTokens
 * @returns {{ selectedBySource: Array, trimmed: boolean, totalSelectedTokens: number }}
 */
function selectChunksWithinBudget(sourceGroups, question, maxTokens) {
  const budget = Math.max(1, Number(maxTokens) || 60000);
  const allChunks = [];
  let totalTokens = 0;

  for (const group of sourceGroups) {
    for (const chunk of group.chunks || []) {
      allChunks.push(chunk);
      totalTokens += getChunkTokens(chunk);
    }
  }

  if (totalTokens <= budget) {
    return {
      selectedBySource: sourceGroups.map((group) => ({
        ...group,
        chunks: [...(group.chunks || [])].sort((a, b) => a.chunkIndex - b.chunkIndex)
      })),
      trimmed: false,
      totalSelectedTokens: totalTokens
    };
  }

  const questionTerms = Array.from(new Set(tokenize(question)));
  const idf = computeIdf(allChunks);

  // Rank each source's chunks from highest relevance to lowest
  const queues = sourceGroups.map((group) => {
    const scored = (group.chunks || []).map((chunk) => ({
      ...chunk,
      _score: scoreChunk(chunk, questionTerms, idf),
      _tokens: getChunkTokens(chunk)
    }));
    scored.sort((a, b) => {
      if (b._score !== a._score) return b._score - a._score;
      return a.chunkIndex - b.chunkIndex;
    });
    return {
      group,
      candidates: scored,
      cursor: 0,
      picked: []
    };
  });

  let remainingTokens = budget;
  let pickedAnyInPass = true;

  // Round-robin across sources so one huge PDF cannot starve other attachments
  while (pickedAnyInPass && remainingTokens > 0) {
    pickedAnyInPass = false;
    for (const q of queues) {
      while (q.cursor < q.candidates.length) {
        const candidate = q.candidates[q.cursor];
        q.cursor += 1;
        if (candidate._tokens <= remainingTokens) {
          q.picked.push(candidate);
          remainingTokens -= candidate._tokens;
          pickedAnyInPass = true;
          break;
        }
      }
    }
  }

  const selectedBySource = queues
    .filter((q) => q.picked.length > 0)
    .map((q) => {
      const sorted = q.picked
        .sort((a, b) => a.chunkIndex - b.chunkIndex)
        .map(({ _score, _tokens, ...clean }) => clean);
      return {
        ...q.group,
        chunks: sorted
      };
    });

  return {
    selectedBySource,
    trimmed: true,
    totalSelectedTokens: budget - remainingTokens
  };
}

module.exports = {
  STOPWORDS,
  tokenize,
  getChunkTokens,
  computeIdf,
  scoreChunk,
  selectChunksWithinBudget
};
