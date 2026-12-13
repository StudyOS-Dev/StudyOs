import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createConversation,
  deleteConversation,
  getConversationById,
  getConversationsByFolder,
  renameConversation,
  updateAttachments,
} from '../services/chatService';

/**
 * Manages conversation list, selection, cached message history, rename/delete/create,
 * and attachment persistence scoped to the active folder.
 * Cleanup-safe under React StrictMode and rapid folder/conversation switches.
 */
export function useConversations(folderId, { initialConvId = null, onError } = {}) {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [loadingList, setLoadingList] = useState(Boolean(folderId));
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Full conversation objects keyed by id so switching back avoids redundant fetches
  const cacheRef = useRef(new Map());
  const selectionSeqRef = useRef(0);
  const fetchConvControllerRef = useRef(null);
  const mountedRef = useRef(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Force re-evaluation of cached activeConversation snapshot when messages update in cache
  const [cacheVersion, setCacheVersion] = useState(0);

  const bumpCache = useCallback(() => {
    setCacheVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (fetchConvControllerRef.current) {
        fetchConvControllerRef.current.abort();
        fetchConvControllerRef.current = null;
      }
    };
  }, []);

  const selectConversation = useCallback(
    async (convId, { force = false } = {}) => {
      if (!convId) {
        setActiveConversationId(null);
        return null;
      }

      const seq = ++selectionSeqRef.current;
      if (fetchConvControllerRef.current) {
        fetchConvControllerRef.current.abort();
      }

      setActiveConversationId(convId);

      const cached = cacheRef.current.get(convId);
      const hasFullHistory =
        cached &&
        !cached.needsReload &&
        Array.isArray(cached.messages) &&
        cached.messages.length >= (cached.messageCount || 0) &&
        (cached.messageCount === 0 || cached.messages.length > 0);

      if (!force && hasFullHistory) {
        setLoadingMessages(false);
        return cached;
      }

      const controller = new AbortController();
      fetchConvControllerRef.current = controller;
      setLoadingMessages(true);

      try {
        const fullConv = await getConversationById(convId, { signal: controller.signal });
        if (!mountedRef.current || seq !== selectionSeqRef.current) return null;

        if (fullConv) {
          cacheRef.current.set(convId, fullConv);
          setConversations((prev) =>
            prev.map((c) =>
              c.id === convId
                ? {
                    ...c,
                    title: fullConv.title,
                    titleManuallySet: fullConv.titleManuallySet,
                    messageCount: fullConv.messageCount,
                    attachments: fullConv.attachments,
                    updatedAt: fullConv.updatedAt,
                  }
                : c
            )
          );
          bumpCache();
        }
        setLoadingMessages(false);
        return fullConv;
      } catch (err) {
        if (err?.name === 'AbortError') return null;
        if (mountedRef.current && seq === selectionSeqRef.current) {
          setLoadingMessages(false);
          onErrorRef.current?.(err?.message || 'Failed to load conversation history');
        }
        return null;
      } finally {
        if (fetchConvControllerRef.current === controller) {
          fetchConvControllerRef.current = null;
        }
      }
    },
    [bumpCache]
  );

  // Initial load for folderId (StrictMode-safe via AbortController before auto-creating initial chat)
  useEffect(() => {
    cacheRef.current.clear();
    selectionSeqRef.current += 1;
    if (fetchConvControllerRef.current) {
      fetchConvControllerRef.current.abort();
      fetchConvControllerRef.current = null;
    }

    if (!folderId) {
      setConversations([]);
      setActiveConversationId(null);
      setLoadingList(false);
      setLoadingMessages(false);
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoadingList(true);
    setConversations([]);
    setActiveConversationId(null);

    (async () => {
      try {
        let list = await getConversationsByFolder(folderId, { signal: controller.signal });
        if (cancelled || controller.signal.aborted || !mountedRef.current) return;

        if (list.length === 0) {
          const initialConv = await createConversation(folderId);
          if (cancelled || controller.signal.aborted || !mountedRef.current) return;
          list = [initialConv];
        }

        list.forEach((conv) => {
          cacheRef.current.set(conv.id, conv);
        });
        setConversations(list);
        setLoadingList(false);

        const preferred =
          (initialConvId && list.find((c) => c.id === initialConvId)) || list[0];
        const firstId = preferred?.id || null;
        if (firstId) {
          await selectConversation(firstId);
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError' || !mountedRef.current) return;
        setLoadingList(false);
        onErrorRef.current?.(err?.message || 'Failed to load conversations from server');
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [folderId, selectConversation]);

  const activeConversation = useMemo(() => {
    if (!activeConversationId) return null;
    const summary = conversations.find((c) => c.id === activeConversationId);
    const cached = cacheRef.current.get(activeConversationId);
    if (cached && summary) {
      return {
        ...cached,
        title: summary.title ?? cached.title,
        titleManuallySet: summary.titleManuallySet ?? cached.titleManuallySet,
        messageCount: summary.messageCount ?? cached.messageCount,
        attachments: summary.attachments ?? cached.attachments,
        updatedAt: summary.updatedAt ?? cached.updatedAt,
      };
    }
    return cached || summary || null;
  }, [activeConversationId, conversations, cacheVersion]);

  const createNewConversation = useCallback(async () => {
    if (!folderId) return null;
    const created = await createConversation(folderId);
    if (!mountedRef.current) return null;

    cacheRef.current.set(created.id, created);
    setConversations((prev) => [created, ...prev]);
    bumpCache();
    await selectConversation(created.id);
    return created;
  }, [folderId, bumpCache, selectConversation]);

  const renameActiveOrTargetConversation = useCallback(
    async (convId, newTitle) => {
      const updated = await renameConversation(convId, newTitle);
      if (!mountedRef.current) return updated;

      const existing = cacheRef.current.get(convId);
      cacheRef.current.set(convId, {
        ...(existing || {}),
        ...updated,
        messages: existing?.messages || updated.messages || [],
      });

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: updated.title,
                titleManuallySet: true,
                updatedAt: updated.updatedAt,
              }
            : c
        )
      );
      bumpCache();
      return updated;
    },
    [bumpCache]
  );

  const deleteTargetConversation = useCallback(
    async (convId) => {
      await deleteConversation(convId);
      if (!mountedRef.current) return;

      cacheRef.current.delete(convId);

      let remaining = [];
      setConversations((prev) => {
        remaining = prev.filter((c) => c.id !== convId);
        return remaining;
      });

      if (activeConversationId === convId) {
        if (remaining.length > 0) {
          await selectConversation(remaining[0].id);
        } else if (folderId) {
          const freshConv = await createConversation(folderId);
          if (!mountedRef.current) return;
          cacheRef.current.set(freshConv.id, freshConv);
          setConversations([freshConv]);
          bumpCache();
          await selectConversation(freshConv.id);
        }
      }
    },
    [activeConversationId, folderId, bumpCache, selectConversation]
  );

  const saveConversationAttachments = useCallback(
    async (convId, attachments) => {
      const updated = await updateAttachments(convId, attachments);
      if (!mountedRef.current) return updated;

      const existing = cacheRef.current.get(convId);
      cacheRef.current.set(convId, {
        ...(existing || {}),
        ...updated,
        messages: existing?.messages || updated.messages || [],
      });

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                attachments: updated.attachments,
                updatedAt: updated.updatedAt,
              }
            : c
        )
      );
      bumpCache();
      return updated;
    },
    [bumpCache]
  );

  /**
   * Forces next selection of convId to re-fetch messages from server
   * (used when stopping or switching away mid-stream so partial DB state matches).
   */
  const invalidateConversationMessages = useCallback(
    (convId) => {
      if (!convId) return;
      const existing = cacheRef.current.get(convId);
      if (existing) {
        cacheRef.current.set(convId, {
          ...existing,
          needsReload: true,
        });
      }
    },
    []
  );

  /**
   * Appends confirmed messages and metadata (title, messageCount, updatedAt) to both
   * cache and sidebar list.
   */
  const applyConversationMessages = useCallback(
    (convId, { newMessages = [], title, messageCount, updatedAt } = {}) => {
      if (!convId || !mountedRef.current) return;
      const existing = cacheRef.current.get(convId) || { id: convId, messages: [] };
      const currentMsgs = Array.isArray(existing.messages) ? [...existing.messages] : [];

      for (const msg of newMessages) {
        if (msg && (!msg.id || !currentMsgs.some((m) => m.id === msg.id))) {
          currentMsgs.push(msg);
        }
      }

      const nextTitle = title || existing.title || 'New Chat';
      const nextCount =
        typeof messageCount === 'number'
          ? messageCount
          : Math.max(existing.messageCount || 0, currentMsgs.length);
      const nextUpdatedAt = updatedAt || existing.updatedAt;

      cacheRef.current.set(convId, {
        ...existing,
        title: nextTitle,
        messageCount: nextCount,
        updatedAt: nextUpdatedAt,
        messages: currentMsgs,
      });

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: nextTitle,
                messageCount: nextCount,
                updatedAt: nextUpdatedAt,
              }
            : c
        )
      );
      bumpCache();
    },
    [bumpCache]
  );

  return {
    conversations,
    activeConversation,
    activeConversationId,
    loadingList,
    loadingMessages,
    selectConversation,
    createNewConversation,
    renameConversation: renameActiveOrTargetConversation,
    deleteConversation: deleteTargetConversation,
    saveAttachments: saveConversationAttachments,
    invalidateConversationMessages,
    applyConversationMessages,
  };
}
