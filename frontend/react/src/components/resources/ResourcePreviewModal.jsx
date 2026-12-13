import React, { useEffect, useState } from 'react';
import ModalDialog from '../common/ModalDialog';
import {
  fetchResourceBlob,
  fetchResourceText,
  formatFileSize,
  getDownloadUrl,
  getFileCategory,
} from '../../services/resourcesService';
import { timeAgo } from '../../utils/formatters';

const HEADER_ICONS = {
  image: 'image',
  pdf: 'picture_as_pdf',
  presentation: 'slideshow',
  markdown: 'article',
  text: 'description',
  other: 'description',
};

function getPresentationExtLabel(name = '') {
  const lower = String(name).toLowerCase();
  if (lower.endsWith('.pptx')) return '.pptx';
  if (lower.endsWith('.ppsx')) return '.ppsx';
  if (lower.endsWith('.ppt')) return '.ppt';
  return 'presentation';
}

/**
 * In-page modal for previewing PDFs, images, and plain-text/Markdown files,
 * plus clean download fallbacks for presentations and unsupported types.
 * Aborts in-flight fetches and revokes any Object URLs on close, item change, or unmount.
 */
export default function ResourcePreviewModal({ open, resource, onClose }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState(null);
  const [textContent, setTextContent] = useState(null);

  const resourceId = resource?._id || resource?.id || '';
  const category = resource ? getFileCategory(resource) : 'other';

  useEffect(() => {
    if (!open || !resource || !resourceId) {
      setLoading(false);
      setError('');
      setObjectUrl(null);
      setTextContent(null);
      return undefined;
    }

    if (category !== 'pdf' && category !== 'image' && category !== 'text' && category !== 'markdown') {
      setLoading(false);
      setError('');
      setObjectUrl(null);
      setTextContent(null);
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    let createdObjectUrl = null;

    setLoading(true);
    setError('');
    setObjectUrl(null);
    setTextContent(null);

    if (category === 'pdf' || category === 'image') {
      fetchResourceBlob(resourceId, { signal: controller.signal })
        .then((blob) => {
          if (cancelled) return;
          createdObjectUrl = URL.createObjectURL(blob);
          setObjectUrl(createdObjectUrl);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled || err?.name === 'AbortError') return;
          setError(err?.message || 'Unable to load file preview.');
          setLoading(false);
        });
    } else {
      fetchResourceText(resourceId, { signal: controller.signal })
        .then((text) => {
          if (cancelled) return;
          setTextContent(text);
          setLoading(false);
        })
        .catch((err) => {
          if (cancelled || err?.name === 'AbortError') return;
          setError(err?.message || 'Unable to parse text file preview.');
          setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      controller.abort();
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
      setObjectUrl(null);
      setTextContent(null);
    };
  }, [open, resource, resourceId, category]);

  const iconName = HEADER_ICONS[category] || 'description';
  const downloadHref = resourceId ? getDownloadUrl(resourceId) : '#';
  const fileName = resource?.name || 'Untitled Resource';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      size="xl"
      className="max-w-5xl"
    >
      {resource && (
        <div className="flex flex-col">
          {/* Custom Preview Header */}
          <div className="-mx-6 -mt-6 mb-5 px-6 py-4 border-b border-outline-variant/25 bg-surface-container-low/70 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-primary-container/20 text-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">{iconName}</span>
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-display font-bold text-on-surface truncate">
                  {fileName}
                </h3>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {resource.type || 'Document'} • {formatFileSize(resource.size)} • Uploaded{' '}
                  {timeAgo(resource.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={downloadHref}
                download={fileName}
                className="h-9 px-3 rounded-lg bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant/30 text-on-surface text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span className="hidden sm:inline">Download</span>
              </a>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview modal"
                className="w-9 h-9 rounded-lg hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
          </div>

          {/* Preview Body */}
          <div className="flex flex-col items-center justify-center min-h-[260px]">
            {loading && (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <span className="material-symbols-outlined text-[32px] text-primary animate-spin">
                  progress_activity
                </span>
                <p className="text-xs text-on-surface-variant">Loading preview...</p>
              </div>
            )}

            {!loading && error && (
              <div className="text-center py-10 max-w-md">
                <span className="material-symbols-outlined text-[40px] text-error mb-2">
                  broken_image
                </span>
                <p className="text-sm font-medium text-on-surface mb-1">Failed to load preview</p>
                <p className="text-xs text-on-surface-variant">{error}</p>
              </div>
            )}

            {!loading && !error && category === 'image' && objectUrl && (
              <img
                src={objectUrl}
                alt={fileName}
                className="max-w-full max-h-[68vh] object-contain rounded-lg shadow-xl border border-outline-variant/20"
              />
            )}

            {!loading && !error && category === 'pdf' && objectUrl && (
              <div className="w-full flex flex-col gap-3">
                <iframe
                  src={`${objectUrl}#toolbar=1`}
                  title={`PDF preview of ${fileName}`}
                  className="w-full h-[68vh] min-h-[420px] rounded-xl border border-outline-variant/20 bg-white"
                />
                <div className="text-center">
                  <a
                    href={objectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open PDF in separate tab</span>
                    <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                  </a>
                </div>
              </div>
            )}

            {!loading && !error && (category === 'text' || category === 'markdown') && textContent !== null && (
              <pre className="w-full max-h-[68vh] overflow-auto rounded-xl bg-surface-container-lowest/90 border border-outline-variant/20 p-5 text-xs sm:text-sm font-mono text-on-surface leading-relaxed whitespace-pre-wrap break-words select-text">
                {textContent}
              </pre>
            )}

            {!loading && !error && category === 'presentation' && (
              <div className="text-center py-12 max-w-md">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4">
                  <span className="material-symbols-outlined text-[32px]">slideshow</span>
                </div>
                <p className="text-sm font-semibold text-on-surface mb-1">{fileName}</p>
                <p className="text-xs text-on-surface-variant mb-5">
                  In-browser presentation preview is not currently supported for{' '}
                  {getPresentationExtLabel(fileName)} files. Download this presentation to view or
                  edit it in Microsoft PowerPoint, Apple Keynote, or Google Slides.
                </p>
                <a
                  href={downloadHref}
                  download={fileName}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container hover:bg-[#1e46e0] text-white text-xs font-semibold transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Download Presentation</span>
                </a>
              </div>
            )}

            {!loading && !error && category === 'other' && (
              <div className="text-center py-12 max-w-md">
                <span className="material-symbols-outlined text-[40px] text-on-surface-variant mb-2">
                  insert_drive_file
                </span>
                <p className="text-sm font-medium text-on-surface mb-1">{fileName}</p>
                <p className="text-xs text-on-surface-variant mb-4">
                  Direct preview is not available for this file type.
                </p>
                <a
                  href={downloadHref}
                  download={fileName}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container hover:bg-[#1e46e0] text-white text-xs font-semibold transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  <span>Download File</span>
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
