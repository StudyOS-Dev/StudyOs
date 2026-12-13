import React from 'react';
import AssistantContent from '../components/chat/AssistantContent';
import MessageNotices from '../components/chat/MessageNotices';
import SourcesFooter from '../components/chat/SourcesFooter';

const SAMPLE_CASES = [
  {
    id: 'markdown-tables-lists',
    title: 'Markdown, Nested Lists & GFM Table',
    content: [
      '### Key Study Summary',
      '',
      '1. **Core Concepts**',
      '   - Primary pathway: *Glycolysis*',
      '   - Energy yield:',
      '     - Net ATP: `2`',
      '     - NADH: `2`',
      '',
      '| Stage | Location | Output |',
      '| :--- | :--- | :--- |',
      '| Glycolysis | Cytosol | 2 Pyruvate |',
      '| Krebs Cycle | Matrix | 6 NADH, 2 FADH2 |',
    ].join('\n'),
    citations: [],
    notices: [],
  },
  {
    id: 'math-and-code',
    title: 'Inline/Display KaTeX & Code Containing $ / \\(',
    content: [
      'Inline math: \\(E = mc^2\\) and \\(\\frac{a}{b}\\).',
      '',
      'Display math with `$$...$$`:',
      '$$\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}$$',
      '',
      'Display math with `\\[...\\]`:',
      '\\[\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}\\]',
      '',
      'Inline code stays untouched: `$HOME` and `\\(not math\\)` and:',
      '',
      '```bash',
      'echo "Price is $100 and formula \\(x + y\\) is literal"',
      '```',
    ].join('\n'),
    citations: [],
    notices: [],
  },
  {
    id: 'citations-and-unknown',
    title: 'Known Citations [C1][C2], Unknown [C99], Notices & Sources Footer',
    content:
      'Photosynthesis converts light energy into chemical energy [C1][C2]. Unknown markers like [C99] or [F9] are dropped silently [C99]. Also check historical deck links:\n\n/flashcards.html?deck=507f1f77bcf86cd799439011',
    citations: [
      {
        id: 'C1',
        sourceType: 'resource',
        sourceId: 'res1',
        name: 'Biology_Lecture_3.pdf',
        label: 'p. 4',
      },
      {
        id: 'C2',
        sourceType: 'note',
        sourceId: 'note1',
        name: 'Cell Respiration Summary',
        label: 'Section 2',
      },
    ],
    notices: [
      {
        code: 'TRIMMED',
        message: 'Some attached chunks were omitted to stay within context budget.',
      },
    ],
  },
  {
    id: 'xss-probes',
    title: 'XSS Probes (Scripts, onerror, javascript: links, Malicious Filename)',
    content: [
      '<script>alert("xss1")</script>',
      '',
      '<img src="x" onerror="alert(\'xss2\')" />',
      '',
      '[Untrusted link](javascript:alert(1)) and [Safe external link](https://example.com)',
      '',
      '```html',
      '<script>alert("inside code fence")</script>',
      '<img src=x onerror=alert(1)>',
      '```',
      '',
      'Malicious source citation test: [C1].',
    ].join('\n'),
    citations: [
      {
        id: 'C1',
        sourceType: 'resource',
        sourceId: 'evil1',
        name: 'bad"file<name> & <b>bold</b>.pdf',
        label: 'p. 1 "test"',
      },
    ],
    notices: [
      {
        code: 'PROBE',
        message: '<img src=x onerror=alert(1)> notice text is plain text',
      },
    ],
  },
];

/**
 * Dev-only playground (/ __dev/chat-render) comparing raw markdown/XSS probes
 * side-by-side against sanitized rendered output. Excluded from production builds.
 */
export default function DevChatRenderPlayground() {
  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] p-6 space-y-6">
      <header className="max-w-6xl mx-auto border-b border-outline-variant/40 pb-4">
        <h1 className="font-display text-2xl font-bold text-[#b8c3ff]">
          Dev Chat Markdown / Math / XSS Playground
        </h1>
        <p className="text-xs text-on-surface-variant mt-1">
          Side-by-side verification of markdownRender, KaTeX auto-render, citations,
          SourcesFooter, MessageNotices, and XSS probes.
        </p>
      </header>

      <main className="max-w-6xl mx-auto space-y-6">
        {SAMPLE_CASES.map((sample) => (
          <section
            key={sample.id}
            className="glass-panel rounded-2xl p-5 border border-outline-variant/40 space-y-3"
          >
            <h2 className="font-display text-sm font-bold text-primary">
              {sample.title}
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant mb-1.5">
                  RAW TEXT
                </div>
                <pre className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/30 text-xs font-mono whitespace-pre-wrap break-words overflow-x-auto text-on-surface-variant">
                  {sample.content}
                </pre>
              </div>

              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant mb-1.5">
                  RENDERED
                </div>
                <div className="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl p-4 text-sm text-on-surface">
                  <AssistantContent
                    content={sample.content}
                    citations={sample.citations}
                    hideCitations={false}
                  />
                  <MessageNotices notices={sample.notices} />
                  <SourcesFooter citations={sample.citations} />
                </div>
              </div>
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
