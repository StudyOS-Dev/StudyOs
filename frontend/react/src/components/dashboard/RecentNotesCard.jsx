import AppLink from '../routing/AppLink';
import { timeAgo } from '../../utils/formatters';

/**
 * Compact right-rail card showing up to 3 most recently edited notes with server-computed previews.
 */
export default function RecentNotesCard({ notes = [], loading = false }) {
  return (
    <div className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-headline-md text-lg font-semibold text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[20px]">edit_note</span>
          <span>Recent Notes</span>
        </h3>
        <AppLink
          to="notes"
          className="text-xs font-semibold text-primary hover:underline no-underline"
        >
          Open Editor →
        </AppLink>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-surface-variant/40 animate-pulse" />
          ))}
        </div>
      ) : notes.length === 0 ? (
        <p className="text-xs text-on-surface-variant leading-relaxed">
          No notes yet. Click{' '}
          <AppLink to="notes" className="text-primary font-semibold hover:underline no-underline">
            Smart Notes
          </AppLink>{' '}
          to start writing.
        </p>
      ) : (
        <div className="space-y-2.5">
          {notes.map((note) => (
            <AppLink
              key={note.id}
              to="notes"
              query={note.folderId ? { id: note.id, folderId: note.folderId } : { id: note.id }}
              className="block rounded-xl bg-surface-container/60 hover:bg-surface-container-high border border-outline-variant/25 hover:border-primary/40 p-3 transition-all group no-underline"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <h4 className="text-xs font-semibold text-on-surface group-hover:text-primary transition-colors truncate">
                  {note.title || 'Untitled Note'}
                </h4>
                <span className="text-[10px] text-on-surface-variant/70 shrink-0">
                  {timeAgo(note.updatedAt)}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant/85 line-clamp-1">
                {note.preview || 'Empty note'}
              </p>
            </AppLink>
          ))}
        </div>
      )}
    </div>
  );
}
