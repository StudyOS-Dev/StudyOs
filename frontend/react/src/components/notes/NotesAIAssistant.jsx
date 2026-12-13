import { useEffect, useRef, useState } from 'react';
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
import { apiRequest } from '../../services/api';
import { stripHtmlToText } from '../../utils/sanitize';

const MAX_SELECTION_CHARS = 20000;
const MAX_CONTINUE_CONTEXT_CHARS = 1500;

function escapeHtmlText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely converts plain AI output (with optional "- " lists and blank-line paragraphs)
 * into sanitized HTML without interpreting raw HTML tags and while preserving math delimiters.
 */
export function plainTextToSafeHtml(plainText) {
  const normalized = String(plainText ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  const blocks = normalized.split(/\n{2,}/);
  const htmlBlocks = [];

  for (const block of blocks) {
    const lines = block.split('\n');
    let i = 0;

    while (i < lines.length) {
      if (lines[i].startsWith('- ')) {
        const listItems = [];
        while (i < lines.length && lines[i].startsWith('- ')) {
          listItems.push(`<li>${escapeHtmlText(lines[i].slice(2).trim())}</li>`);
          i += 1;
        }
        htmlBlocks.push(`<ul>${listItems.join('')}</ul>`);
      } else {
        const paraLines = [];
        while (i < lines.length && !lines[i].startsWith('- ')) {
          paraLines.push(escapeHtmlText(lines[i]));
          i += 1;
        }
        const joined = paraLines.join('<br>');
        if (joined.trim()) {
          htmlBlocks.push(`<p>${joined}</p>`);
        }
      }
    }
  }

  return htmlBlocks.join('');
}

export default function NotesAIAssistant({
  editorRef,
  onSaveSelection,
  onInsertText,
  onInsertHtml,
  onNotify,
}) {
  const [open, setOpen] = useState(false);
  const [contextLabel, setContextLabel] = useState('Using entire document');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState('');
  const [errorState, setErrorState] = useState(null);
  const [copied, setCopied] = useState(false);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleToggle = () => {
    onSaveSelection?.();
    const sel = window.getSelection()?.toString().trim() || '';
    const words = sel ? sel.split(/\s+/).length : 0;
    setContextLabel(words > 0 ? `Using selection (${words} words)` : 'Using entire document');
    setOpen((v) => {
      if (v) {
        abortControllerRef.current?.abort();
      }
      return !v;
    });
  };

  const handleCancelRequest = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
  };

  const runAction = async (action) => {
    if (loading) return;

    const sel = window.getSelection();
    let text = sel?.toString().trim() || '';
    let context = '';

    if (
      action === 'continue' &&
      editorRef.current &&
      sel &&
      sel.rangeCount > 0 &&
      editorRef.current.contains(sel.anchorNode)
    ) {
      try {
        const preRange = document.createRange();
        preRange.selectNodeContents(editorRef.current);
        preRange.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
        const preText = (preRange.toString() || '').trim();
        if (preText) {
          context = preText.slice(-MAX_CONTINUE_CONTEXT_CHARS);
        }
      } catch {
        context = '';
      }
    }

    if (!text && editorRef.current) {
      text = stripHtmlToText(editorRef.current.innerHTML);
    }

    if (!text) {
      onNotify?.('Please write or select some text first.', 'warning');
      return;
    }

    if (text.length > MAX_SELECTION_CHARS) {
      text = action === 'continue'
        ? text.slice(-MAX_SELECTION_CHARS)
        : text.slice(0, MAX_SELECTION_CHARS);
      onNotify?.('Text exceeded 20,000 characters and was truncated.', 'warning');
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setLoading(true);
    setResponse('');
    setErrorState(null);

    try {
      const payload = { action, text };
      if (action === 'continue' && context) {
        payload.context = context;
      }

      const data = await apiRequest('/api/ai/notes-assist', {
        method: 'POST',
        body: payload,
        signal: controller.signal,
      });

      setResponse(data?.result || '');
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      const code = err?.data?.code;
      let msg = err?.message || 'Failed to run AI writing assistant.';
      if (code === 'AI_BUSY') {
        msg = err?.message || 'Gemini is busy right now. Please try again in a moment.';
      } else if (code === 'AI_NOT_CONFIGURED') {
        msg = 'AI assistant is not configured on the server yet.';
      } else if (code === 'RATE_LIMITED' && err?.data?.retryAfterSeconds) {
        msg = `Rate limit reached. Try again in ${err.data.retryAfterSeconds}s.`;
      }
      setErrorState({ message: msg, action });
      onNotify?.(msg, 'error');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLoading(false);
    }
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
    if (typeof onInsertHtml === 'function') {
      const safeHtml = plainTextToSafeHtml(response);
      onInsertHtml(safeHtml);
    } else {
      onInsertText?.(response);
    }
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
                  Gemini Writing Helper
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                handleCancelRequest();
                setOpen(false);
              }}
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
              disabled={loading}
              onClick={() => runAction('improve')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 disabled:opacity-50 disabled:cursor-not-allowed border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <PenLine className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Improve writing</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runAction('grammar')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 disabled:opacity-50 disabled:cursor-not-allowed border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <SpellCheck className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Fix grammar</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runAction('summarize')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 disabled:opacity-50 disabled:cursor-not-allowed border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Summarize</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => runAction('explain')}
              className="bg-[#2d3449]/50 hover:bg-[#2e5bff]/20 hover:border-[#b8c3ff]/40 disabled:opacity-50 disabled:cursor-not-allowed border border-[#434656]/30 rounded-xl p-2.5 text-left text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer"
            >
              <Brain className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Explain concept</span>
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => runAction('continue')}
            className="w-full bg-[#2d3449]/35 hover:bg-[#2d3449] disabled:opacity-50 disabled:cursor-not-allowed border border-[#434656]/35 rounded-xl p-2 text-xs font-semibold transition-all flex items-center justify-center gap-2 mb-3 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
            <span>Continue writing from cursor</span>
          </button>

          {(loading || errorState || response) && (
            <div className="bg-[#131b2e] border border-[#434656]/35 rounded-xl p-3 text-xs leading-relaxed max-h-48 overflow-y-auto mb-3">
              {loading ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#b8c3ff] animate-pulse">
                    Thinking... generating suggestions
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelRequest}
                    className="px-2 py-0.5 rounded bg-[#2d3449] hover:bg-[#434656] text-[11px] font-semibold text-[#dae2fd] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : errorState ? (
                <div className="flex items-center justify-between gap-2 text-[#ffb4ab]">
                  <span>{errorState.message}</span>
                  <button
                    type="button"
                    onClick={() => runAction(errorState.action)}
                    className="shrink-0 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#93000a]/60 hover:bg-[#93000a] text-[#ffdad6] transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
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
            Powered by Gemini AI • Suggestions insert safely as formatted text.
          </p>
        </div>
      )}
    </div>
  );
}
