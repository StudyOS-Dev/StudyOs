import React, { useEffect, useRef, useState } from 'react';
import AttachmentPills from './AttachmentPills';

const MAX_PROMPT_LENGTH = 8000;

/**
 * Chat composer docked at the bottom of the right canvas.
 * Supports auto-growing textarea (Enter sends, Shift+Enter newline),
 * context attachments trigger/pills, and Send <-> Stop swap during streaming.
 */
export default function Composer({
  attachments,
  isResponding,
  isStreamingActive,
  disabledNoConv,
  onSubmit,
  onStop,
  onOpenAttachments,
  onRemoveAttachment,
}) {
  const [text, setText] = useState('');
  const textareaRef = useRef(null);
  const wasRespondingRef = useRef(false);

  // Refocus textarea smoothly when an AI response completes
  useEffect(() => {
    if (wasRespondingRef.current && !isResponding) {
      textareaRef.current?.focus();
    }
    wasRespondingRef.current = isResponding;
  }, [isResponding]);

  const resizeTextarea = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  const handleChange = (e) => {
    setText(e.target.value);
    resizeTextarea(e.target);
  };

  const submitCurrent = () => {
    if (isResponding || disabledNoConv) return;
    if (!text.trim()) return;
    const promptToSend = text;
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSubmit?.(promptToSend);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCurrent();
    }
  };

  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const controlsDisabled = isResponding || disabledNoConv;

  const attachBtnClasses = hasAttachments
    ? 'bg-primary-container text-on-primary-container border border-primary shadow-sm'
    : 'bg-surface-variant/40 hover:bg-primary-container/20 text-on-surface-variant hover:text-primary border border-outline-variant/40 hover:border-primary/40';

  return (
    <div className="p-3 bg-surface/90 backdrop-blur-xl border-t border-outline-variant/30 shrink-0 z-10">
      <AttachmentPills
        attachments={attachments}
        disabled={controlsDisabled}
        onRemove={onRemoveAttachment}
        onOpenModal={onOpenAttachments}
      />

      <form onSubmit={handleFormSubmit} className="relative flex items-end">
        <button
          type="button"
          disabled={controlsDisabled}
          onClick={onOpenAttachments}
          title="Attach Notes & Resources as Context"
          aria-label="Attach Notes and Resources as Context"
          className={`mr-2 mb-0.5 p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50 disabled:pointer-events-none ${attachBtnClasses}`}
        >
          <span className="material-symbols-outlined text-[18px]">attach_file</span>
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={MAX_PROMPT_LENGTH}
          value={text}
          disabled={controlsDisabled}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Ask StudyOS AI about this folder or choose a prompt..."
          aria-label="Message StudyOS AI"
          className="w-full min-h-[40px] max-h-36 resize-none bg-surface-variant/40 border border-outline-variant/40 rounded-xl py-2.5 pl-4 pr-28 text-xs md:text-sm text-on-background focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors placeholder:text-on-surface-variant/50 overflow-y-auto disabled:opacity-60"
        />

        <div className="absolute right-2 bottom-1.5 flex items-center gap-1">
          {isStreamingActive ? (
            <button
              type="button"
              onClick={onStop}
              title="Stop response"
              className="p-1.5 px-3 bg-error-container/80 text-on-error-container hover:bg-error hover:text-on-error border border-error/40 active:scale-95 transition-all rounded-lg flex items-center justify-center font-semibold text-xs shadow-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px] mr-1">stop_circle</span>
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={controlsDisabled}
              title="Send message"
              className={`p-1.5 px-3 bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container active:scale-95 transition-all rounded-lg flex items-center justify-center font-semibold text-xs shadow-md cursor-pointer ${
                controlsDisabled ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <span className="material-symbols-outlined text-[16px] mr-1">send</span>
              <span>Send</span>
            </button>
          )}
        </div>
      </form>

      <div className="flex items-center justify-between mt-1.5 px-1 text-[10px] font-code-sm text-on-surface-variant/60">
        <span>StudyOS AI Assistant • Grounded in your attached notes &amp; files</span>
        <span>Press Enter to send • Shift+Enter for new line</span>
      </div>
    </div>
  );
}
