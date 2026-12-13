import React, { useEffect, useLayoutEffect, useRef } from 'react';
import ChatEmptyState from './ChatEmptyState';
import ErrorRetryBanner from './ErrorRetryBanner';
import MessageBubble from './MessageBubble';

const NEAR_BOTTOM_PX = 96;

/**
 * Scrollable conversation message list with near-bottom auto-scroll lock,
 * live streaming bubble support, flashcard typing indicator, and error retry banner.
 */
export default function MessageList({
  conversationId,
  folderName,
  messages,
  loadingMessages,
  isStreamingActive,
  optimisticUserMsg,
  streamingBubble,
  typingIndicatorText,
  errorBanner,
  flashcardErrorText,
  onSelectPrompt,
  onRetryError,
}) {
  const scrollContainerRef = useRef(null);
  const wasNearBottomRef = useRef(true);
  const prevConvIdRef = useRef(conversationId);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    wasNearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  // Always jump to bottom on conversation switch or user send
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (prevConvIdRef.current !== conversationId) {
      prevConvIdRef.current = conversationId;
      wasNearBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
    }
  }, [conversationId, loadingMessages]);

  // Force bottom scroll when user sends a new optimistic prompt
  const showOptimistic =
    optimisticUserMsg && optimisticUserMsg.conversationId === conversationId;
  const showStreaming =
    streamingBubble && streamingBubble.conversationId === conversationId;
  const showBanner = errorBanner && errorBanner.conversationId === conversationId;

  useEffect(() => {
    if (showOptimistic || typingIndicatorText) {
      wasNearBottomRef.current = true;
    }
  }, [showOptimistic, typingIndicatorText]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !wasNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [
    messages,
    showOptimistic,
    streamingBubble?.content,
    streamingBubble?.statusText,
    streamingBubble?.notices,
    typingIndicatorText,
    showBanner,
    flashcardErrorText,
  ]);

  const hasAnyVisibleItems =
    (Array.isArray(messages) && messages.length > 0) ||
    showOptimistic ||
    showStreaming ||
    Boolean(typingIndicatorText) ||
    showBanner ||
    Boolean(flashcardErrorText);

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      role="log"
      aria-live={isStreamingActive ? 'off' : 'polite'}
      aria-label="Chat messages"
      className="flex-1 min-h-0 p-4 md:p-5 overflow-y-auto flex flex-col gap-4 z-10 relative"
    >
      {loadingMessages ? (
        <div className="my-auto flex flex-col items-center justify-center gap-3 py-12">
          <span className="material-symbols-outlined text-[28px] text-primary animate-spin">
            progress_activity
          </span>
          <p className="text-xs text-on-surface-variant">Loading conversation...</p>
        </div>
      ) : !hasAnyVisibleItems ? (
        <ChatEmptyState folderName={folderName} onSelectPrompt={onSelectPrompt} />
      ) : (
        <>
          {messages.map((msg, index) => (
            <MessageBubble
              key={msg.id || `${msg.role}-${msg.timestamp || index}`}
              message={msg}
              hideCitations={false}
            />
          ))}

          {showOptimistic && optimisticUserMsg.message && (
            <MessageBubble
              key={optimisticUserMsg.message.id}
              message={optimisticUserMsg.message}
              hideCitations={false}
            />
          )}

          {showStreaming && (
            <MessageBubble
              key={`stream-${conversationId}`}
              message={{
                role: 'assistant',
                content: streamingBubble.content,
                notices: streamingBubble.notices,
                timestamp: streamingBubble.timestamp,
                isIncomplete: streamingBubble.isIncomplete,
                isSimulated: false,
              }}
              streamingStatusText={streamingBubble.statusText}
              hideCitations
            />
          )}

          {typingIndicatorText && (
            <div className="flex gap-3 max-w-[85%] self-start">
              <div className="w-7 h-7 rounded-full bg-primary-container/20 flex-shrink-0 flex items-center justify-center border border-primary-container/50 mt-0.5 text-primary shadow-sm">
                <span className="material-symbols-outlined text-[15px]">smart_toy</span>
              </div>
              <div className="bg-surface-variant/40 border border-outline-variant/30 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5 text-on-surface-variant">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0.4s]" />
                <span className="text-[11px] font-code-sm text-on-surface-variant/70 ml-2">
                  {typingIndicatorText}
                </span>
              </div>
            </div>
          )}

          {flashcardErrorText && (
            <div
              role="alert"
              className="text-center p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-2"
            >
              {flashcardErrorText}
            </div>
          )}

          {showBanner && (
            <ErrorRetryBanner message={errorBanner.message} onRetry={onRetryError} />
          )}
        </>
      )}
    </div>
  );
}
