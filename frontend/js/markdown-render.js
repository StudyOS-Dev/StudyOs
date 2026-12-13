/**
 * StudyOS Safe Markdown + Citation + KaTeX Renderer
 * Exposes window.StudyOSMarkdown (and module.exports for Node unit tests).
 */
(function (root) {
    'use strict';

    const CODE_SEGMENT_RE = /(`{3,}[^\n]*\n[\s\S]*?(?:`{3,}|$)|`+[^`\n]+`+)/g;
    const MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;
    const CITATION_GROUP_RE = /\[((?:[CF]\d+)(?:\s*,\s*(?:[CF]\d+))*)\]/g;

    let purifyHookRegistered = false;

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getMarked() {
        if (typeof root !== 'undefined' && root.marked) return root.marked;
        if (typeof globalThis !== 'undefined' && globalThis.marked) return globalThis.marked;
        return null;
    }

    function getDOMPurify() {
        if (typeof root !== 'undefined' && root.DOMPurify) return root.DOMPurify;
        if (typeof globalThis !== 'undefined' && globalThis.DOMPurify) return globalThis.DOMPurify;
        return null;
    }

    function ensurePurifyHook(DOMPurify) {
        if (!DOMPurify || typeof DOMPurify.addHook !== 'function' || purifyHookRegistered) return;
        DOMPurify.addHook('afterSanitizeAttributes', function (node) {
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
     * Renders Markdown + KaTeX delimiters + citation markers into sanitized HTML.
     *
     * @param {string} text
     * @param {Array} [citations]
     * @param {{ hideCitations?: boolean }} [options]
     * @returns {string}
     */
    function render(text, citations = [], options = {}) {
        const raw = typeof text === 'string' ? text : String(text ?? '');
        if (!raw) return '';

        const hideCitations = Boolean(options && options.hideCitations);
        const citationMap = buildCitationLookup(citations);
        const mathStore = [];

        // 1. Split into code vs non-code segments so code spans/blocks are untouched
        const segments = raw.split(CODE_SEGMENT_RE);
        const transformedSegments = segments.map((segment, idx) => {
            // Odd indices are captured code segments
            if (idx % 2 === 1) {
                return segment;
            }

            // 2. Extract math delimiters outside code and store HTML-escaped originals
            let out = segment.replace(MATH_RE, (match) => {
                let normalized = match;
                if (normalized.startsWith('\\[') && normalized.endsWith('\\]')) {
                    normalized = '$$' + normalized.slice(2, -2) + '$$';
                }
                const phIndex = mathStore.length;
                mathStore.push(escapeHtml(normalized));
                return `KTXPH${phIndex}KTX`;
            });

            // 3. Replace citation markers [C12] / [C12, C14] / [F1] with safe placeholders
            out = out.replace(CITATION_GROUP_RE, (_full, inner) => {
                if (hideCitations) return '';
                const ids = inner.split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
                return ids.map((id) => `CITEPH${id}CITE`).join(' ');
            });

            return out;
        });

        const preparedMarkdown = transformedSegments.join('');

        // 4. Parse Markdown (disallowing raw HTML passthrough) + sanitize with DOMPurify
        const markedLib = getMarked();
        const DOMPurify = getDOMPurify();

        let html;
        if (markedLib && typeof markedLib.parse === 'function') {
            const renderer = typeof markedLib.Renderer === 'function' ? new markedLib.Renderer() : {};
            renderer.html = function (token) {
                const rawHtml = typeof token === 'string' ? token : (token && (token.raw || token.text)) || '';
                return escapeHtml(rawHtml);
            };
            html = markedLib.parse(preparedMarkdown, {
                gfm: true,
                breaks: true,
                renderer
            });
        } else {
            html = `<p>${escapeHtml(preparedMarkdown).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>`;
        }

        if (DOMPurify && typeof DOMPurify.sanitize === 'function') {
            ensurePurifyHook(DOMPurify);
            html = DOMPurify.sanitize(html, {
                FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'select', 'button'],
                FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus']
            });
        }

        // 5. Re-insert escaped math originals and citation chip buttons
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

        return html;
    }

    /**
     * Runs KaTeX auto-render on a rendered message element.
     */
    function typeset(element) {
        if (!element) return;
        const katexRender = (typeof root !== 'undefined' && root.renderMathInElement)
            || (typeof globalThis !== 'undefined' && globalThis.renderMathInElement);
        if (typeof katexRender !== 'function') return;

        try {
            katexRender(element, {
                delimiters: [
                    { left: '$$', right: '$$', display: true },
                    { left: '\\(', right: '\\)', display: false }
                ],
                throwOnError: false
            });
        } catch (_err) {
            // Leave plain delimiters intact if KaTeX fails on partial formulas
        }
    }

    const api = {
        render,
        typeset,
        escapeHtml
    };

    if (typeof root !== 'undefined') {
        root.StudyOSMarkdown = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
