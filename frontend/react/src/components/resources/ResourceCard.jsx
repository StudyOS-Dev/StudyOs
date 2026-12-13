import React from 'react';
import { formatFileSize, getDownloadUrl, getFileCategory } from '../../services/resourcesService';
import { timeAgo } from '../../utils/formatters';
import ExtractionChip from './ExtractionChip';
import ResourceThumbnail from './ResourceThumbnail';

const CATEGORY_VISUALS = {
  pdf: {
    icon: 'picture_as_pdf',
    wrapperClass: 'bg-error-container/20 text-error',
    badgeClass: 'bg-error-container/20 text-error',
    defaultBadge: 'PDF',
  },
  presentation: {
    icon: 'slideshow',
    wrapperClass: 'bg-amber-500/20 text-amber-400',
    badgeClass: 'bg-amber-500/20 text-amber-400',
    defaultBadge: 'SLIDES',
  },
  markdown: {
    icon: 'article',
    wrapperClass: 'bg-tertiary-fixed/20 text-tertiary',
    badgeClass: 'bg-tertiary-fixed/20 text-tertiary',
    defaultBadge: 'MD',
  },
  text: {
    icon: 'description',
    wrapperClass: 'bg-surface-container-highest text-on-surface-variant',
    badgeClass: 'bg-surface-container-highest text-on-surface-variant',
    defaultBadge: 'TXT',
  },
  other: {
    icon: 'description',
    wrapperClass: 'bg-surface-container-highest text-on-surface-variant',
    badgeClass: 'bg-surface-container-highest text-on-surface-variant',
    defaultBadge: 'FILE',
  },
};

function getPresentationBadge(name = '') {
  const lower = String(name).toLowerCase();
  if (lower.endsWith('.pptx')) return 'PPTX';
  if (lower.endsWith('.ppsx')) return 'PPSX';
  if (lower.endsWith('.ppt')) return 'PPT';
  return 'SLIDES';
}

/**
 * Displays a single uploaded resource card with thumbnail/category header,
 * size + age metadata, extraction status chip, and preview/download/delete actions.
 */
export default function ResourceCard({
  resource,
  extraction,
  isStalled = false,
  isRetrying = false,
  onRetryExtraction,
  onPreview,
  onDelete,
  getThumbnailBlob,
}) {
  const resourceId = resource?._id || resource?.id || '';
  const category = getFileCategory(resource);
  const visuals = CATEGORY_VISUALS[category] || CATEGORY_VISUALS.other;
  const badgeLabel =
    category === 'presentation' ? getPresentationBadge(resource?.name) : visuals.defaultBadge;

  const handleCardKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPreview?.(resource);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Preview ${resource?.name || 'resource'}`}
      onClick={() => onPreview?.(resource)}
      onKeyDown={handleCardKeyDown}
      className="group bg-surface-container/80 hover:bg-surface-container-high border border-outline-variant/25 hover:border-primary/40 rounded-xl overflow-hidden transition-all duration-200 flex flex-col justify-between shadow-lg hover:shadow-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
    >
      <div>
        {category === 'image' ? (
          <ResourceThumbnail resource={resource} getThumbnailBlob={getThumbnailBlob} />
        ) : (
          <div className="h-28 bg-surface-container-lowest/70 border-b border-outline-variant/20 flex items-center justify-center relative">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform ${visuals.wrapperClass}`}
            >
              <span className="material-symbols-outlined text-[26px]">{visuals.icon}</span>
            </div>
            <span
              className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-mono uppercase ${visuals.badgeClass}`}
            >
              {badgeLabel}
            </span>
          </div>
        )}

        <div className="p-4 pb-3">
          <h4
            className="text-sm font-semibold text-on-surface line-clamp-1 break-all group-hover:text-primary transition-colors"
            title={resource?.name || 'Untitled Resource'}
          >
            {resource?.name || 'Untitled Resource'}
          </h4>
          <p className="text-[11px] text-on-surface-variant mt-1 flex items-center gap-1.5">
            <span>{formatFileSize(resource?.size)}</span>
            <span>•</span>
            <span>{timeAgo(resource?.createdAt)}</span>
          </p>
          <div className="mt-2 min-h-[22px] flex items-center">
            <ExtractionChip
              resourceId={resourceId}
              extraction={extraction}
              isStalled={isStalled}
              isRetrying={isRetrying}
              onRetry={onRetryExtraction}
            />
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 bg-surface-container-low/50 border-t border-outline-variant/15 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreview?.(resource);
          }}
          className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[15px]">visibility</span>
          <span>Preview</span>
        </button>

        <div className="flex items-center gap-1">
          <a
            href={getDownloadUrl(resourceId)}
            download={resource?.name || 'download'}
            onClick={(e) => e.stopPropagation()}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest transition-colors"
            title="Download file"
            aria-label={`Download ${resource?.name || 'resource'}`}
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
          </a>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete?.(resource);
            }}
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/20 transition-colors"
            title="Delete resource"
            aria-label={`Delete ${resource?.name || 'resource'}`}
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </div>
    </div>
  );
}
