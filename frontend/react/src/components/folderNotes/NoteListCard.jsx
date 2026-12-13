import AppLink from '../routing/AppLink';
import { timeAgo } from '../../utils/formatters';

/**
 * Presentational note card inside Folder Notes grid.
 * Renders strictly plain-text previews (never raw HTML) and opens the editor via AppLink.
 */
export default function NoteListCard({
  note,
  folderId,
  previewText,
  wordCount,
  isMenuOpen,
  onToggleMenu,
  onCloseMenu,
  onDuplicate,
  onDelete,
}) {
  const displayTitle = note.title || 'Untitled Note';
  const noteQuery = { id: note.id, folderId };

  return (
    <AppLink
      to="notes"
      query={noteQuery}
      className="note-card bg-surface-container-low/70 hover:bg-surface-container-high/90 border border-outline-variant/30 hover:border-primary/50 rounded-2xl p-4 flex flex-col justify-between min-h-[190px] transition-all duration-200 cursor-pointer group shadow-sm hover:shadow-xl hover:-translate-y-1 relative no-underline"
    >
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="w-9 h-9 rounded-xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0 group-hover:scale-105 transition-transform">
          <span className="material-symbols-outlined text-[18px]">description</span>
        </div>

        {/* Context Menu Trigger */}
        <div
          className="relative context-menu-container"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <button
            type="button"
            title="More options"
            aria-label={`More options for ${displayTitle}`}
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleMenu(note.id);
            }}
            className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">more_vert</span>
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-8 w-44 bg-surface-container-high/95 backdrop-blur-xl border border-outline-variant/40 rounded-xl shadow-2xl py-1 z-30 text-xs font-label-md"
            >
              <AppLink
                to="notes"
                query={noteQuery}
                role="menuitem"
                onClick={() => onCloseMenu()}
                className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-on-surface hover:bg-surface-variant/60 transition-colors no-underline"
              >
                <span className="material-symbols-outlined text-[16px]">edit_note</span>
                <span>Open in Editor</span>
              </AppLink>

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onCloseMenu();
                  onDuplicate(note);
                }}
                className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-on-surface hover:bg-surface-variant/60 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">content_copy</span>
                <span>Duplicate Note</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onCloseMenu();
                  onDelete(note);
                }}
                className="w-full text-left px-3.5 py-2 flex items-center gap-2 text-error hover:bg-error-container/20 transition-colors border-t border-outline-variant/20 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                <span>Delete Note</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Title & Excerpt */}
      <div className="flex-1 mb-3">
        <h3 className="font-headline-md text-sm md:text-base font-semibold text-on-surface group-hover:text-primary transition-colors line-clamp-1 mb-1.5">
          {displayTitle}
        </h3>
        <p className="text-xs text-on-surface-variant/80 line-clamp-3 leading-relaxed">
          {previewText}
        </p>
      </div>

      {/* Footer Metadata */}
      <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between text-[11px] font-code-sm text-on-surface-variant/60">
        <span className="flex items-center gap-1">
          <span className="material-symbols-outlined text-[13px]">schedule</span>
          <span>{timeAgo(note.updatedAt || note.createdAt)}</span>
        </span>
        <span className="flex items-center gap-1 text-primary group-hover:translate-x-0.5 transition-transform">
          <span>{wordCount} words</span>
          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
        </span>
      </div>
    </AppLink>
  );
}
