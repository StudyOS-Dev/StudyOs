import React, { memo } from 'react';

export function getResourceAttachmentIcon(filename = '') {
  const parts = String(filename).split('.');
  const ext = parts.length > 1 ? `.${parts.pop().toLowerCase()}` : '';
  if (ext === '.pdf') return 'picture_as_pdf';
  if (ext === '.txt' || ext === '.md') return 'article';
  if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') return 'image';
  if (ext === '.pptx' || ext === '.ppt' || ext === '.ppsx') return 'slideshow';
  return 'attach_file';
}

/**
 * Renders attached Note and Resource pills above the composer with one-click removal.
 */
function AttachmentPills({
  attachments,
  disabled = false,
  onRemove,
  onOpenModal,
}) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return null;
  }

  return (
    <div className="mb-2 flex items-center gap-1.5 flex-wrap">
      <span className="text-[11px] font-code-sm text-on-surface-variant/70 flex items-center gap-1 shrink-0 mr-1">
        <span className="material-symbols-outlined text-[13px] text-primary">tune</span>
        <span>Context ({attachments.length}):</span>
      </span>

      {attachments.map((att) => {
        const isNote = att.type === 'note';
        const iconName = isNote ? 'description' : getResourceAttachmentIcon(att.name);
        const pillClasses = isNote
          ? 'bg-primary-container/20 text-primary border border-primary-container/40'
          : 'bg-surface-variant/60 text-on-surface border border-outline-variant/40';

        return (
          <span
            key={`${att.type}:${att.itemId}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-label-md transition-all ${pillClasses}`}
          >
            <span className="material-symbols-outlined text-[14px] shrink-0">
              {iconName}
            </span>
            <span
              className="max-w-[130px] sm:max-w-[160px] truncate"
              title={att.name}
            >
              {att.name}
            </span>
            <span className="text-[9px] font-mono uppercase px-1 py-0.5 rounded bg-surface/50 opacity-70">
              {isNote ? 'Note' : 'File'}
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onRemove(att.itemId, att.type)}
              className="text-on-surface-variant hover:text-error transition-colors p-0.5 rounded cursor-pointer ml-0.5 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Remove attachment"
              aria-label={`Remove ${att.name}`}
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </span>
        );
      })}

      <button
        type="button"
        disabled={disabled}
        onClick={onOpenModal}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-code-sm text-primary hover:bg-primary-container/20 border border-dashed border-primary/40 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <span className="material-symbols-outlined text-[13px]">add</span>
        <span>Add More</span>
      </button>
    </div>
  );
}

export default memo(AttachmentPills);
