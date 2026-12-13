import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addMessage,
  isFlashcardGenerationPrompt,
  mapFriendlyAiError,
  respond,
} from '../services/chatService';
import { generateFlashcardDeck } from '../services/flashcardService';

const THROTTLE_MS = 80;

/**
 * Manages AI response streaming (SSE + throttled rAF rendering), Stop/Retry handling,
 * mid-stream conversation switch cancellation, and the legacy flashcard-from-chat flow.
 */
export function useChatStream({
  folderId,
  activeConversationId,
  applyConversationMessages,
  invalidateConversationMessages,
  toast,
}) {
  const navigate = useNavigate();

  const [isResponding, setIsResponding] = useState(false);
  const [isStreamingActive, setIsStreamingActive] = useState(false);
  const [streamingBubble, setStreamingBubble] = useState(null);
  const [optimisticUserMsg, setOptimisticUserMsg] = useState(null);
  const [typingIndicatorText, setTypingIndicatorText] = useState('');
  const [errorBanner, setErrorBanner] = useState(null);
  const [flashcardErrorText, setFlashcardErrorText] = useState('');

  // Mutable refs so streaming callbacks never capture stale closures
  const mountedRef = useRef(true);
  const activeConvIdRef = useRef(activeConversationId);
  activeConvIdRef.current = activeConversationId;

  const isRespondingRef = useRef(false);
  const streamRequestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);
  const rafIdRef = useRef(null);
  const delayTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);
  const lastRenderAtRef = useRef(0);

  const streamTextRef = useRef('');
  const streamNoticesRef = useRef([]);
  const streamStatusTextRef = useRef('Thinking…');
  const finishedRef = useRef(false);
  const userStoppedRef = useRef(false);
  const streamTargetConvIdRef = useRef(null);

  const cancelScheduledRender = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (delayTimerRef.current !== null) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
  }, []);

  const abortActiveStream = useCallback(
    ({ invalidate = true } = {}) => {
      cancelScheduledRender();
      const targetId = streamTargetConvIdRef.current;
      if (abortControllerRef.current && !finishedRef.current) {
        abortControllerRef.current.abort();
      }
      if (invalidate && targetId && !finishedRef.current) {
        invalidateConversationMessages?.(targetId);
      }
      streamTargetConvIdRef.current = null;
      setStreamingBubble(null);
      setOptimisticUserMsg(null);
      setTypingIndicatorText('');
      setIsStreamingActive(false);
    },
    [cancelScheduledRender, invalidateConversationMessages]
  );

  // Abort active stream if the active conversation changes mid-stream
  useEffect(() => {
    if (
      streamTargetConvIdRef.current &&
      streamTargetConvIdRef.current !== activeConversationId
    ) {
      abortActiveStream({ invalidate: true });
    }
    setErrorBanner(null);
    setFlashcardErrorText('');
  }, [activeConversationId, abortActiveStream]);

  // Cleanup all timers, rAF, and in-flight streams on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelScheduledRender();
      if (redirectTimerRef.current !== null) {
        clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [cancelScheduledRender]);

  const stopStream = useCallback(() => {
    if (!abortControllerRef.current || finishedRef.current) return;
    userStoppedRef.current = true;
    abortControllerRef.current.abort();
  }, []);

  const submitMessage = useCallback(
    async (rawText) => {
      const targetConvId = activeConvIdRef.current;
      if (!rawText || !rawText.trim() || isRespondingRef.current || !targetConvId) {
        return false;
      }

      const cleanText = rawText.trim();
      if (cleanText.length > 8000) {
        toast?.error('Message content cannot exceed 8,000 characters.');
        return false;
      }

      const requestSeq = ++streamRequestSeqRef.current;
      isRespondingRef.current = true;
      setIsResponding(true);
      setErrorBanner(null);
      setFlashcardErrorText('');

      // Branch A: Legacy Flashcard-from-chat flow
      if (isFlashcardGenerationPrompt(cleanText)) {
        setIsStreamingActive(false);
        try {
          const userMsgResult = await addMessage(targetConvId, 'user', cleanText);
          if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) {
            return true;
          }

          applyConversationMessages(targetConvId, {
            newMessages: [userMsgResult],
            title: userMsgResult.conversationTitle,
            updatedAt: userMsgResult.timestamp,
          });

          if (activeConvIdRef.current === targetConvId) {
            setTypingIndicatorText('Creating your flashcards...');
          }

          const genData = await generateFlashcardDeck({
            conversationId: targetConvId,
            folderId,
            prompt: cleanText,
          });
          if (!mountedRef.current) return true;

          const createdDeck = genData?.deck || genData;
          if (activeConvIdRef.current === targetConvId) {
            setTypingIndicatorText('');
          }

          const deckId = String(createdDeck?.id || '');
          const deckLink = `/flashcards.html?deck=${encodeURIComponent(deckId)}`;
          const modeNote = createdDeck?.isSimulated
            ? ' (synthesized using StudyOS simulated card generator from your conversation context)'
            : '';
          const summaryMsg =
            `Created flashcard deck **"${createdDeck.title}"** (${createdDeck.cardCount} cards • ${createdDeck.subject})${modeNote}.\n\n` +
            `${deckLink}`;

          const assistantMsgResult = await addMessage(
            targetConvId,
            'assistant',
            summaryMsg,
            Boolean(createdDeck?.isSimulated)
          );
          if (!mountedRef.current) return true;

          applyConversationMessages(targetConvId, {
            newMessages: [assistantMsgResult],
            updatedAt: assistantMsgResult.timestamp,
          });

          toast?.success(
            `Created "${createdDeck.title}" (${createdDeck.cardCount} cards). Opening study mode...`
          );

          redirectTimerRef.current = setTimeout(() => {
            redirectTimerRef.current = null;
            if (!mountedRef.current) return;
            navigate(`/flashcards/study/${encodeURIComponent(deckId)}`);
          }, 450);
        } catch (err) {
          if (!mountedRef.current) return true;
          setTypingIndicatorText('');
          const errMsg = err?.message || 'Please try again.';
          if (activeConvIdRef.current === targetConvId) {
            setFlashcardErrorText(`Error processing message: ${errMsg}`);
          }
          toast?.error(err?.message || 'Failed to generate flashcards');
        } finally {
          if (mountedRef.current && requestSeq === streamRequestSeqRef.current) {
            isRespondingRef.current = false;
            setIsResponding(false);
          }
        }
        return true;
      }

      // Branch B: Real Gemini SSE Streaming Chat
      const controller = new AbortController();
      abortControllerRef.current = controller;
      streamTargetConvIdRef.current = targetConvId;
      streamTextRef.current = '';
      streamNoticesRef.current = [];
      streamStatusTextRef.current = 'Thinking…';
      finishedRef.current = false;
      userStoppedRef.current = false;
      lastRenderAtRef.current = 0;

      const userTimestamp = new Date().toISOString();
      const tempUserMsg = {
        id: `optimistic-user-${requestSeq}`,
        role: 'user',
        content: cleanText,
        timestamp: userTimestamp,
      };

      setIsStreamingActive(true);
      setOptimisticUserMsg({ conversationId: targetConvId, message: tempUserMsg });
      setStreamingBubble({
        conversationId: targetConvId,
        content: '',
        notices: [],
        statusText: 'Thinking…',
        timestamp: userTimestamp,
        isIncomplete: false,
      });

      const flushStreamRender = () => {
        rafIdRef.current = null;
        delayTimerRef.current = null;
        if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;
        if (activeConvIdRef.current !== targetConvId) return;

        lastRenderAtRef.current = performance.now();
        const textNow = streamTextRef.current;
        setStreamingBubble({
          conversationId: targetConvId,
          content: textNow,
          notices: streamNoticesRef.current,
          statusText: textNow ? '' : streamStatusTextRef.current,
          timestamp: new Date().toISOString(),
          isIncomplete: false,
        });
      };

      const scheduleStreamRender = () => {
        if (rafIdRef.current !== null || delayTimerRef.current !== null) return;
        const elapsed = performance.now() - lastRenderAtRef.current;
        if (elapsed >= THROTTLE_MS) {
          rafIdRef.current = requestAnimationFrame(flushStreamRender);
        } else {
          const waitMs = Math.max(16, THROTTLE_MS - elapsed);
          delayTimerRef.current = setTimeout(() => {
            delayTimerRef.current = null;
            if (mountedRef.current) {
              rafIdRef.current = requestAnimationFrame(flushStreamRender);
            }
          }, waitMs);
        }
      };

      try {
        await respond(targetConvId, cleanText, {
          signal: controller.signal,
          onStatus: (payload) => {
            if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;
            const nextStatus =
              payload?.stage === 'reading_sources'
                ? 'Reading attached sources…'
                : 'Thinking…';
            streamStatusTextRef.current = nextStatus;
            if (!streamTextRef.current && activeConvIdRef.current === targetConvId) {
              setStreamingBubble((prev) =>
                prev && prev.conversationId === targetConvId
                  ? { ...prev, statusText: nextStatus }
                  : prev
              );
            }
          },
          onMeta: (payload) => {
            if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;
            const nextNotices = Array.isArray(payload?.notices) ? payload.notices : [];
            streamNoticesRef.current = nextNotices;
            if (activeConvIdRef.current === targetConvId) {
              setStreamingBubble((prev) =>
                prev && prev.conversationId === targetConvId
                  ? {
                      ...prev,
                      notices: nextNotices,
                      statusText: streamTextRef.current ? '' : streamStatusTextRef.current,
                    }
                  : prev
              );
            }
          },
          onDelta: (payload) => {
            if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;
            if (payload && payload.text) {
              streamTextRef.current += payload.text;
              scheduleStreamRender();
            }
          },
          onDone: (payload) => {
            finishedRef.current = true;
            cancelScheduledRender();
            if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;

            const newMessages = [];
            if (payload?.userMessage) newMessages.push(payload.userMessage);
            if (payload?.message) newMessages.push(payload.message);

            applyConversationMessages(targetConvId, {
              newMessages,
              title: payload?.conversation?.title,
              messageCount: payload?.conversation?.messageCount,
              updatedAt: payload?.message?.timestamp,
            });

            streamTargetConvIdRef.current = null;
            setOptimisticUserMsg(null);
            setStreamingBubble(null);
          },
          onError: (errPayload) => {
            finishedRef.current = true;
            cancelScheduledRender();
            if (!mountedRef.current || requestSeq !== streamRequestSeqRef.current) return;

            const friendlyMsg = mapFriendlyAiError(errPayload);
            const partialText = streamTextRef.current;

            if (partialText) {
              // Preserve partial text labeled Stopped matching legacy behavior
              applyConversationMessages(targetConvId, {
                newMessages: [
                  tempUserMsg,
                  {
                    id: `partial-assistant-${requestSeq}`,
                    role: 'assistant',
                    content: partialText,
                    notices: streamNoticesRef.current,
                    citations: [],
                    isIncomplete: true,
                    timestamp: new Date().toISOString(),
                  },
                ],
              });
              invalidateConversationMessages?.(targetConvId);
            }

            streamTargetConvIdRef.current = null;
            setOptimisticUserMsg(null);
            setStreamingBubble(null);

            if (activeConvIdRef.current === targetConvId) {
              setErrorBanner({
                conversationId: targetConvId,
                message: friendlyMsg,
                retryPrompt: cleanText,
              });
            }
            toast?.error(friendlyMsg);
          },
        });

        // Handle user clicking Stop or switching conversation mid-stream
        if (
          mountedRef.current &&
          requestSeq === streamRequestSeqRef.current &&
          (userStoppedRef.current || controller.signal.aborted) &&
          !finishedRef.current
        ) {
          cancelScheduledRender();
          invalidateConversationMessages?.(targetConvId);

          const partialText = streamTextRef.current;
          if (partialText && activeConvIdRef.current === targetConvId) {
            applyConversationMessages(targetConvId, {
              newMessages: [
                tempUserMsg,
                {
                  id: `stopped-assistant-${requestSeq}`,
                  role: 'assistant',
                  content: partialText,
                  notices: streamNoticesRef.current,
                  citations: [],
                  isIncomplete: true,
                  timestamp: new Date().toISOString(),
                },
              ],
            });
          }

          streamTargetConvIdRef.current = null;
          setOptimisticUserMsg(null);
          setStreamingBubble(null);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        if (mountedRef.current && requestSeq === streamRequestSeqRef.current) {
          cancelScheduledRender();
          isRespondingRef.current = false;
          setIsResponding(false);
          setIsStreamingActive(false);
        }
      }

      return true;
    },
    [
      folderId,
      applyConversationMessages,
      invalidateConversationMessages,
      cancelScheduledRender,
      navigate,
      toast,
    ]
  );

  const retryErrorPrompt = useCallback(() => {
    if (!errorBanner?.retryPrompt || isRespondingRef.current) return;
    const promptToRetry = errorBanner.retryPrompt;
    setErrorBanner(null);
    submitMessage(promptToRetry);
  }, [errorBanner, submitMessage]);

  return {
    isResponding,
    isStreamingActive,
    streamingBubble,
    optimisticUserMsg,
    typingIndicatorText,
    errorBanner,
    flashcardErrorText,
    submitMessage,
    stopStream,
    abortActiveStream,
    retryErrorPrompt,
  };
}
