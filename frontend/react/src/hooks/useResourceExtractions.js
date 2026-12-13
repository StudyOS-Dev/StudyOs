import { useCallback, useEffect, useRef, useState } from 'react';
import { extractResource, listFolderExtractions } from '../services/extractionsService';

export const EXTRACTION_POLL_INTERVAL_MS = 3000;
export const EXTRACTION_MAX_POLLS = 20;

function buildExtractionMap(data) {
  const map = {};
  const list = Array.isArray(data?.extractions) ? data.extractions : [];
  for (const item of list) {
    if (item && item.sourceType === 'resource' && item.sourceId) {
      map[String(item.sourceId)] = item;
    }
  }
  return map;
}

function hasPendingExtractions(resources, extractionMap) {
  if (!Array.isArray(resources) || resources.length === 0) return false;
  return resources.some((res) => {
    const ext = extractionMap[String(res?._id || res?.id || '')];
    return ext && (ext.status === 'pending' || ext.status === 'processing');
  });
}

/**
 * Manages resource extraction status lookup, 3-second polling (capped at 20 polls),
 * stalled state detection, and manual extraction retries.
 */
export function useResourceExtractions(folderId, resources) {
  const [extractionMap, setExtractionMap] = useState({});
  const [pollCount, setPollCount] = useState(0);
  const [retryingIds, setRetryingIds] = useState(() => new Set());

  const mountedRef = useRef(true);
  const timerRef = useRef(null);
  const abortRef = useRef(null);
  const pollCountRef = useRef(0);
  const resourcesRef = useRef(resources);
  const extractionMapRef = useRef(extractionMap);

  resourcesRef.current = resources;
  extractionMapRef.current = extractionMap;

  const stopPolling = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const fetchLatest = useCallback(async () => {
    if (!folderId) return {};
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    const data = await listFolderExtractions(folderId, { signal: controller.signal });
    const nextMap = buildExtractionMap(data);
    if (mountedRef.current) {
      extractionMapRef.current = nextMap;
      setExtractionMap(nextMap);
    }
    return nextMap;
  }, [folderId]);

  const schedulePollRef = useRef(null);
  schedulePollRef.current = () => {
    if (!mountedRef.current || !folderId) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pollCountRef.current >= EXTRACTION_MAX_POLLS) return;
    if (!hasPendingExtractions(resourcesRef.current, extractionMapRef.current)) return;

    timerRef.current = setTimeout(async () => {
      timerRef.current = null;
      if (!mountedRef.current || !folderId) return;
      if (!hasPendingExtractions(resourcesRef.current, extractionMapRef.current)) return;
      if (pollCountRef.current >= EXTRACTION_MAX_POLLS) return;

      const nextCount = pollCountRef.current + 1;
      pollCountRef.current = nextCount;
      setPollCount(nextCount);

      try {
        await fetchLatest();
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Stop or continue? Legacy stops polling gracefully if repeated failure; keep clean on abort
      }

      if (
        mountedRef.current &&
        pollCountRef.current < EXTRACTION_MAX_POLLS &&
        hasPendingExtractions(resourcesRef.current, extractionMapRef.current)
      ) {
        schedulePollRef.current?.();
      }
    }, EXTRACTION_POLL_INTERVAL_MS);
  };

  const refreshExtractions = useCallback(
    async ({ resetPolls = false } = {}) => {
      if (!folderId) {
        setExtractionMap({});
        return {};
      }
      if (resetPolls) {
        pollCountRef.current = 0;
        setPollCount(0);
      }
      try {
        const nextMap = await fetchLatest();
        if (
          mountedRef.current &&
          pollCountRef.current < EXTRACTION_MAX_POLLS &&
          hasPendingExtractions(resourcesRef.current, nextMap)
        ) {
          schedulePollRef.current?.();
        }
        return nextMap;
      } catch (err) {
        if (err?.name !== 'AbortError') {
          return extractionMapRef.current;
        }
        return {};
      }
    },
    [folderId, fetchLatest]
  );

  // When resources list updates and contains pending/processing extractions, ensure polling is active
  useEffect(() => {
    if (
      folderId &&
      !timerRef.current &&
      pollCountRef.current < EXTRACTION_MAX_POLLS &&
      hasPendingExtractions(resources, extractionMap)
    ) {
      schedulePollRef.current?.();
    }
  }, [folderId, resources, extractionMap]);

  // Reset state when folder changes or unmount
  useEffect(() => {
    mountedRef.current = true;
    pollCountRef.current = 0;
    setPollCount(0);
    setExtractionMap({});
    setRetryingIds(new Set());

    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, [folderId, stopPolling]);

  const retryExtraction = useCallback(
    async (resourceId) => {
      const idStr = String(resourceId);
      setRetryingIds((prev) => {
        const next = new Set(prev);
        next.add(idStr);
        return next;
      });
      setExtractionMap((prev) => ({
        ...prev,
        [idStr]: { ...(prev[idStr] || {}), sourceId: idStr, status: 'pending' },
      }));

      try {
        await extractResource(idStr, { force: true });
        if (!mountedRef.current) return;
        pollCountRef.current = 0;
        setPollCount(0);
        await refreshExtractions({ resetPolls: true });
      } catch (err) {
        if (mountedRef.current) {
          await refreshExtractions();
        }
        throw err;
      } finally {
        if (mountedRef.current) {
          setRetryingIds((prev) => {
            const next = new Set(prev);
            next.delete(idStr);
            return next;
          });
        }
      }
    },
    [refreshExtractions]
  );

  return {
    extractionMap,
    pollCount,
    isStalled: pollCount >= EXTRACTION_MAX_POLLS,
    retryingIds,
    refreshExtractions,
    retryExtraction,
    stopPolling,
  };
}
