import { marked } from 'marked';
import DOMPurify from 'dompurify';
import renderMathInElement from 'katex/contrib/auto-render';
import 'katex/dist/katex.min.css';

const CODE_SEGMENT_RE = /(`{3,}[^\n]*\n[\s\S]*?(?:`{3,}|$)|`+[^`\n]+`+)/g;
const MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;
const CITATION_GROUP_RE = /\[((?:[CF]\d+)(?:\s*,\s*(?:[CF]\d+))*)\]/g;
const FLASHCARD_DECK_LINK_RE = /\/flashcards\.html\?deck=([a-f0-9]{24})/gi;
const STRICT_OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

let purifyHookRegistered = false;

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ensurePurifyHook() {
  if (purifyHookRegistered || typeof DOMPurify?.addHook !== 'function') return;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node && node.tagName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  purifyHookRegistered = true;
}

function buildCitationLookup(citations) {
  const map = new Map();
  if (!Array.isArray(citations)) return map;
  for (const item of citations) {
    if (item && item.id) {
      map.set(String(item.id), item);
    }
  }
  return map;
}

function formatCiteLabel(cite) {
  const name = cite.name ? String(cite.name) : 'Source';
  const label = cite.label ? String(cite.label) : '';
  return label ? `${name}, ${label}` : name;
}

/**
 * Renders assistant Markdown + KaTeX delimiters + citation markers ([C12]/[F1])
 * + validated flashcard deck deep links into DOMPurify-sanitized HTML.
 *
 * @param {string} text
 * @param {{ citations?: Array, hideCitations?: boolean }} [options]
 * @returns {string}
 */
export function render(text, options = {}) {
  const raw = typeof text === 'string' ? text : String(text ?? '');
  if (!raw) return '';

  const resolvedOpts = Array.isArray(options)
    ? { citations: options, hideCitations: false }
    : options || {};
  const hideCitations = Boolean(resolvedOpts.hideCitations);
  const citationMap = buildCitationLookup(resolvedOpts.citations);
  const mathStore = [];

  // 1. Split into code vs non-code segments so code spans/blocks stay untouched
  const segments = raw.split(CODE_SEGMENT_RE);
  const transformedSegments = segments.map((segment, idx) => {
    if (idx % 2 === 1) {
      return segment;
    }

    // 2. Extract math delimiters outside code and store HTML-escaped originals
    let out = segment.replace(MATH_RE, (match) => {
      let normalized = match;
      if (normalized.startsWith('\\[') && normalized.endsWith('\\]')) {
        normalized = `$$${normalized.slice(2, -2)}$$`;
      }
      const phIndex = mathStore.length;
      mathStore.push(escapeHtml(normalized));
      return `KTXPH${phIndex}KTX`;
    });

    // 3. Replace citation markers [C12] / [C12, C14] / [F1] with safe placeholders
    out = out.replace(CITATION_GROUP_RE, (_full, inner) => {
      if (hideCitations) return '';
      const ids = inner
        .split(/\s*,\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      return ids.map((id) => `CITEPH${id}CITE`).join(' ');
    });

    // Preserve validated flashcard deck deep links outside code blocks
    out = out.replace(FLASHCARD_DECK_LINK_RE, (_full, deckId) => {
      return `DECKPH${String(deckId).toLowerCase()}DECK`;
    });

    return out;
  });

  const preparedMarkdown = transformedSegments.join('');

  // 4. Parse Markdown (escaping raw inline HTML) + sanitize with DOMPurify
  const renderer = new marked.Renderer();
  renderer.html = (token) => {
    const rawHtml =
      typeof token === 'string' ? token : (token && (token.raw || token.text)) || '';
    return escapeHtml(rawHtml);
  };

  let html = marked.parse(preparedMarkdown, {
    gfm: true,
    breaks: true,
    renderer,
  });

  ensurePurifyHook();
  html = DOMPurify.sanitize(html, {
    FORBID_TAGS: [
      'script',
      'style',
      'iframe',
      'object',
      'embed',
      'form',
      'input',
      'textarea',
      'select',
      'button',
    ],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
  });

  // 5. Re-insert escaped math originals, citation chips, and validated deck links
  html = html.replace(/KTXPH(\d+)KTX/g, (_m, idxStr) => {
    const index = Number.parseInt(idxStr, 10);
    return Number.isFinite(index) && index >= 0 && index < mathStore.length
      ? mathStore[index]
      : '';
  });

  html = html.replace(/CITEPH([CF]\d+)CITE/g, (_m, id) => {
    if (hideCitations) return '';
    const cite = citationMap.get(id);
    if (!cite) return '';
    const labelText = escapeHtml(formatCiteLabel(cite));
    const safeId = escapeHtml(id);
    return `<button type="button" class="cite-chip" data-cite-id="${safeId}" title="${labelText}">${labelText}</button>`;
  });

  html = html.replace(/DECKPH([a-f0-9]{24})DECK/gi, (_m, deckId) => {
    if (!STRICT_OBJECT_ID_RE.test(deckId)) return '';
    const safeId = escapeHtml(deckId.toLowerCase());
    return `<a href="/flashcards/study/${safeId}" data-deck-id="${safeId}" class="inline-flex items-center gap-1 mt-1 px-3 py-1.5 rounded-xl bg-primary-container text-on-primary-container font-semibold text-xs hover:brightness-110 transition-all no-underline shadow-sm"><span class="material-symbols-outlined text-[15px]" aria-hidden="true">style</span><span>Open Flashcard Deck</span></a>`;
  });

  return html;
}

/**
 * Runs KaTeX auto-render on a rendered assistant message element.
 * Swallows partial-formula errors during streaming.
 */
export function typeset(element) {
  if (!element || typeof renderMathInElement !== 'function') return;
  try {
    renderMathInElement(element, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  } catch {
    // Leave delimiters intact when formulas are incomplete mid-stream
  }
}
