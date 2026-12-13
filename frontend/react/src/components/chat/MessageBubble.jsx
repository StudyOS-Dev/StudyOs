import React, { memo } from 'react';
import { timeAgo } from '../../utils/formatters';
import AssistantContent from './AssistantContent';
import MessageNotices from './MessageNotices';
import SourcesFooter from './SourcesFooter';

/**
 * Renders either a plain-text user bubble or an assistant bubble with
 * markdown/KaTeX rendering, notices, sources footer, Simulated AI tag, and Stopped tag.
 */
function MessageBubble({
  message,
  streamingStatusText = '',
  hideCitations = false,
}) {
  const isUser = message?.role === 'user';

  if (isUser) {
    return (
      <div className="flex gap-3 max-w-[92%] md:max-w-[85%] self-end flex-row-reverse">
        <div className="w-7 h-7 rounded-full bg-surface-variant flex-shrink-0 flex items-center justify-center border border-outline-variant mt-0.5 text-on-surface shadow-sm">
          <span className="material-symbols-outlined text-[15px]">person</span>
        </div>
        <div className="bg-primary-container/20 border border-primary-container/35 rounded-2xl rounded-tr-sm p-3.5 text-xs md:text-sm text-on-background leading-relaxed shadow-sm">
          <p className="whitespace-pre-wrap">{message.content}</p>
          <span className="text-[10px] font-code-sm text-on-surface-variant/60 block text-right mt-1.5">
            {timeAgo(message.timestamp)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 max-w-[92%] md:max-w-[85%] self-start">
      <div className="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary shadow-sm">
        <span className="material-symbols-outlined text-[15px]">smart_toy</span>
      </div>

      <div className="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm p-3.5 text-xs md:text-sm text-on-surface leading-relaxed shadow-sm w-full min-w-0">
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          <span className="text-xs font-semibold text-primary">StudyOS Assistant</span>
          {Boolean(message.isSimulated) && (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-primary-container/20 text-primary border border-primary-container/30 uppercase">
              Simulated AI
            </span>
          )}
          {streamingStatusText && (
            <span className="text-[11px] font-code-sm text-on-surface-variant/75 animate-pulse">
              {streamingStatusText}
            </span>
          )}
        </div>

        <AssistantContent
          content={message.content}
          citations={message.citations}
          hideCitations={hideCitations}
        />

        <MessageNotices notices={message.notices} />

        {!hideCitations && <SourcesFooter citations={message.citations} />}

        <div className="flex items-center gap-2 mt-2">
          <span className="text-[10px] font-code-sm text-on-surface-variant/60">
            {timeAgo(message.timestamp)}
          </span>
          {Boolean(message.isIncomplete) && (
            <span className="text-[10px] font-code-sm px-1.5 py-0.5 rounded bg-surface-container-highest/60 text-on-surface-variant/75 border border-outline-variant/30">
              Stopped
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(MessageBubble);
