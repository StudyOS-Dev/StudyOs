import React from 'react';

/**
 * Renders the extraction status chip or retry button for a resource card.
 * All Tailwind classes are static strings so PurgeCSS / Tailwind JIT retains them.
 */
export default function ExtractionChip({
  resourceId,
  extraction,
  isStalled = false,
  isRetrying = false,
  onRetry,
}) {
  if (!extraction || !extraction.status) return null;

  const handleRetryClick = (e) => {
    e.stopPropagation();
    if (!isRetrying && onRetry) {
      onRetry(resourceId);
    }
  };

  if (extraction.status === 'pending' || extraction.status === 'processing') {
    if (isStalled && !isRetrying) {
      return (
        <button
          type="button"
          onClick={handleRetryClick}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 transition-colors"
          title="Extraction timed out while polling. Click to retry."
        >
          <span className="material-symbols-outlined text-[12px] leading-none">refresh</span>
          <span>Stalled. Retry</span>
        </button>
      );
    }

    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-primary-container/20 text-primary border border-primary-container/40"
        title="Preparing file for StudyOS AI..."
      >
        <span className="material-symbols-outlined text-[12px] leading-none animate-spin">sync</span>
        <span>Processing…</span>
      </span>
    );
  }

  if (extraction.status === 'ready') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
        title={`${extraction.chunkCount || 0} chunks ready for AI`}
      >
        <span className="material-symbols-outlined text-[12px] leading-none">auto_awesome</span>
        <span>AI-ready</span>
      </span>
    );
  }

  if (extraction.status === 'low_text') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30"
        title={
          extraction.statusReason ||
          'Very little selectable text found (may be scanned or image-heavy).'
        }
      >
        <span className="material-symbols-outlined text-[12px] leading-none">
          document_scanner
        </span>
        <span>Scanned? low text</span>
      </span>
    );
  }

  if (extraction.status === 'vision_only') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30"
        title="Image resource — analyzed visually when attached to AI chat."
      >
        <span className="material-symbols-outlined text-[12px] leading-none">image</span>
        <span>Image</span>
      </span>
    );
  }

  if (extraction.status === 'unsupported') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-container-highest text-on-surface-variant border border-outline-variant/40"
        title={extraction.statusReason || 'Format not supported for text extraction.'}
      >
        <span className="material-symbols-outlined text-[12px] leading-none">block</span>
        <span>Not supported</span>
      </span>
    );
  }

  if (extraction.status === 'failed') {
    return (
      <button
        type="button"
        disabled={isRetrying}
        onClick={handleRetryClick}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-error-container/30 hover:bg-error-container/50 text-error border border-error/40 transition-colors disabled:opacity-60"
        title={
          extraction.statusReason ||
          extraction.errorMessage ||
          'Text extraction failed. Click to retry.'
        }
      >
        <span className="material-symbols-outlined text-[12px] leading-none">refresh</span>
        <span>{isRetrying ? 'Retrying…' : 'Failed. Retry'}</span>
      </button>
    );
  }

  return null;
}
