import { useCallback, useEffect, useRef } from 'react';
import { fetchResourceBlob } from '../services/resourcesService';

const MAX_THUMBNAIL_CONCURRENCY = 3;

/**
 * Provides a page-scoped thumbnail Blob cache with concurrency-limited fetching
 * and automatic cleanup when the page unmounts.
 * Individual cards create and revoke their own Object URLs from the cached Blob
 * so card unmounts revoke URLs immediately without extra network fetches.
 */
export function useThumbnailBlobCache(folderId) {
  const blobCacheRef = useRef(new Map()); // resourceId -> Blob
  const inflightRef = useRef(new Map()); // resourceId -> Promise<Blob>
  const queueRef = useRef([]);
  const activeCountRef = useRef(0);
  const activeControllersRef = useRef(new Set());
  const mountedRef = useRef(true);

  const clearAll = useCallback(() => {
    for (const entry of queueRef.current) {
      entry.reject(new DOMException('Cancelled', 'AbortError'));
    }
    queueRef.current = [];
    for (const controller of activeControllersRef.current) {
      controller.abort();
    }
    activeControllersRef.current.clear();
    inflightRef.current.clear();
    blobCacheRef.current.clear();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearAll();
    };
  }, [clearAll]);

  // Clear cached blobs when switching folders
  useEffect(() => {
    clearAll();
  }, [folderId, clearAll]);

  const pumpQueue = useCallback(() => {
    while (activeCountRef.current < MAX_THUMBNAIL_CONCURRENCY && queueRef.current.length > 0) {
      const next = queueRef.current.shift();
      if (!next) break;
      activeCountRef.current += 1;

      const controller = new AbortController();
      activeControllersRef.current.add(controller);

      fetchResourceBlob(next.resourceId, { signal: controller.signal })
        .then((blob) => {
          if (mountedRef.current) {
            blobCacheRef.current.set(next.resourceId, blob);
          }
          next.resolve(blob);
        })
        .catch((err) => {
          next.reject(err);
        })
        .finally(() => {
          activeControllersRef.current.delete(controller);
          inflightRef.current.delete(next.resourceId);
          activeCountRef.current = Math.max(0, activeCountRef.current - 1);
          if (mountedRef.current) {
            pumpQueue();
          }
        });
    }
  }, []);

  const getThumbnailBlob = useCallback(
    (resourceId) => {
      if (!resourceId) return Promise.reject(new Error('Missing resource id'));

      const cached = blobCacheRef.current.get(resourceId);
      if (cached) {
        return Promise.resolve(cached);
      }

      const existing = inflightRef.current.get(resourceId);
      if (existing) {
        return existing;
      }

      const promise = new Promise((resolve, reject) => {
        queueRef.current.push({ resourceId, resolve, reject });
      });

      inflightRef.current.set(resourceId, promise);
      pumpQueue();
      return promise;
    },
    [pumpQueue]
  );

  const evictThumbnail = useCallback((resourceId) => {
    blobCacheRef.current.delete(resourceId);
  }, []);

  return { getThumbnailBlob, evictThumbnail };
}
