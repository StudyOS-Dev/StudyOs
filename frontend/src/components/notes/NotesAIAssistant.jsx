import { useState } from 'react';
import {
  Sparkles,
  Bot,
  X,
  PenLine,
  SpellCheck,
  FileText,
  Brain,
  ArrowRight,
  Copy,
  Check,
} from 'lucide-react';
import { stripHtmlToText } from '../../utils/sanitize';

export default function NotesAIAssistant({
  editorRef,
  onSaveSelection,
  onInsertText,
  onNotify,
}) {
  const [open, setOpen] = useState(false);
  const [contextLabel, setContextLabel] = useState('Using entire document');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState('');
  const [copied, setCopied] = useState(false);

  const handleToggle = () => {
    onSaveSelection?.();
    const sel = window.getSelection()?.toString().trim() || '';
    const words = sel ? sel.split(/\s+/).length : 0;
    setContextLabel(words > 0 ? `Using selection (${words} words)` : 'Using entire document');
    setOpen((v) => !v);
  };

  const runAction = (action) => {
    let text = window.getSelection()?.toString().trim() || '';
    if (!text && editorRef.current) {
      text = stripHtmlToText(editorRef.current.innerHTML);
    }

    if (!text) {
      onNotify?.('Please write or select some text first.', 'warning');
      return;
    }

    setLoading(true);
    setResponse('');
    setTimeout(() => {
      let result = '';
      switch (action) {
        case 'improve':
          result =
            text.replace(/\bvery\b\s+/gi, '').replace(/\breally\b\s+/gi, '') +
            '\n\n💡 [Simulated Suggestion]: Clearer sentence structure and active voice applied.';
          break;
        case 'grammar':
          result = text.charAt(0).toUpperCase() + text.slice(1);
          if (!/[.!?]$/.test(result)) result += '.';
          result += '\n\n✅ [Simulated Check]: Punctuation, capitalization, and syntax reviewed.';
          break;
        case 'summarize':
          result = `📌 Key Summary Points:\n• Core concept: ${text.slice(0, 90)}${text.length > 90 ? '...' : ''}\n• High-priority revision takeaway.`;
          break;
        case 'explain':
          result = `🧠 Conceptual Breakdown:\n"${text.slice(0, 70)}${text.length > 70 ? '...' : ''}" connects core definitions with practical study examples for stronger active recall.`;
          break;
        case 'continue':
          result = `${text} Furthermore, breaking down the underlying principles reinforces long-term recall.`;
          break;
        default:
          result = 'Ready for AI writing assistance.';
      }
      setResponse(result);
      setLoading(false);
    }, 450);
  };

  const handleCopy = async () => {
    if (!response) return;
    try {
      await navigator.clipboard.writeText(response);
      setCopied(true);
      onNotify?.('Copied to clipboard!', 'info');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      onNotify?.('Unable to copy to clipboard.', 'error');
    }
  };

  const handleInsert = () => {
    if (!response) return;
    onInsertText?.(response);
    setOpen(false);
    onNotify?.('Inserted into note!', 'success');
  };

  return (
    <div className="fixed bottom-6 right-6 z-40">
      <button
        type="button"
        onClick={handleToggle}
        className="relative group bg-[#222a3d] hover:bg-[#2d3449] text-[#dae2fd] border border-[#b8c3ff]/30 rounded-full px-4 py-3 flex items-center gap-2.5 shadow-[0_0_25px_rgba(46,91,255,0.35)] transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer"
      >
        <div className="ai-shimmer-border" />
        <Sparkles className="w-5 h-5 text-[#b8c3ff] transition-transform group-hover:rotate-12" aria-hidden="true" />
        <span className="text-xs font-semibold tracking-wide">AI Assistant</span>
      </button>

      {open && (
        <div className="absolute bottom-14 right-0 w-[330px] md:w-[380px] bg-[#222a3d]/95 backdrop-blur-2xl border border-[#b8c3ff]/30 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-5 text-[#dae2fd] z-50">
          <div className="flex items-center justify-between pb-3 border-b border-[#434656]/30 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#2e5bff]/20 flex items-center justify-center text-[#b8c3ff] border border-[#b8c3ff]/30">
                <Bot className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h4 className="font-display text-xs font-semibold text-[#dae2fd]">
                  StudyOS Writing Assistant
                </h4>
                <span className="text-[10px] text-[#b8c3ff] block">
                  Simulated Study Helper
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="text-[#c4c5d9] hover:text-white p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="bg-[#131b2e] border border-[#434656]/30 rounded-xl p-2.5 mb-3 flex items-center justify-between text-xs">
            <span className="text-[#c4c5d9]">Context Scope:</span>
            <span className="text-[#b8c3ff] font-medium">{contextLabel}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3">
            <button
              type="button"
              onClick={() => runAction('improve')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <PenLine className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Improve writing</span>
            </button>
            <button
              type="button"
              onClick={() => runAction('grammar')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <SpellCheck className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Fix grammar</span>
            </button>
            <button
              type="button"
              onClick={() => runAction('summarize')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Summarize</span>
            </button>
            <button
              type="button"
              onClick={() => runAction('explain')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Brain className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Explain concept</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => runAction('continue')}
            className="w-full bg-[#2d3449]/35 hover:bg-[#2d3449] border border-[#434656]/35 rounded-xl p-2 text-xs font-semibold transition-all flex items-center justify-center gap-2 mb-3 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>Continue writing from cursor</span>
          </button>

          {(loading || response) && (
            <div className="bg-[#131b2e] border border-[#434656]/35 rounded-xl p-3 text-xs leading-relaxed max-h-48 overflow-y-auto mb-3">
              {loading ? (
                <span className="text-[#b8c3ff] animate-pulse">
                  Thinking... generating suggestions
                </span>
              ) : (
                <>
                  <div className="whitespace-pre-line text-[#dae2fd]">{response}</div>
                  <div className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-[#434656]/25">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#2d3449] text-[#dae2fd] hover:bg-[#434656] transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleInsert}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#b8c3ff] text-[#002388] hover:bg-[#2e5bff] hover:text-white transition-colors cursor-pointer"
                    >
                      Insert into Note
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          <p className="text-[10px] text-[#8e90a2] text-center">
            Simulated study assistant mode.
          </p>
        </div>
      )}
    </div>
  );
}
