import React, { useEffect, useRef, useState } from 'react';

/**
 * Lazy-loads an image thumbnail when entering/approaching the viewport using
 * the shared concurrency-limited Blob cache, and creates/revokes its Object URL
 * cleanly across mounts/unmounts.
 */
export default function ResourceThumbnail({ resource, getThumbnailBlob }) {
  const containerRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [objectUrl, setObjectUrl] = useState(null);
  const [hasError, setHasError] = useState(false);

  const resourceId = resource?._id || resource?.id || '';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [resourceId]);

  useEffect(() => {
    if (!isVisible || !resourceId || !getThumbnailBlob) return undefined;

    let cancelled = false;
    let createdUrl = null;
    setHasError(false);

    getThumbnailBlob(resourceId)
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled || err?.name === 'AbortError') return;
        setHasError(true);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
      setObjectUrl(null);
    };
  }, [isVisible, resourceId, getThumbnailBlob]);

  return (
    <div
      ref={containerRef}
      className="h-32 bg-surface-container-lowest/90 border-b border-outline-variant/20 overflow-hidden relative flex items-center justify-center"
    >
      {objectUrl && !hasError ? (
        <img
          src={objectUrl}
          alt={resource?.name || 'Resource thumbnail'}
          onError={() => setHasError(true)}
          className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
        />
      ) : (
        <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-300 flex items-center justify-center">
          <span className="material-symbols-outlined text-[26px]">image</span>
        </div>
      )}

      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white uppercase backdrop-blur-sm">
        IMG
      </span>
    </div>
  );
}
