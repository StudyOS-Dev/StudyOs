/**
 * Empty state displayed when a folder has zero matching notes.
 */
export default function FolderNotesEmptyState({ onCreateNote, creating }) {
  return (
    <div
      id="notes-empty"
      className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center"
    >
      <div className="w-16 h-16 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-center justify-center text-on-surface-variant mb-4 shadow-inner">
        <span className="material-symbols-outlined text-[32px] text-primary">description</span>
      </div>
      <h3 className="font-headline-md text-lg font-bold text-on-surface mb-2">
        No notes in this folder yet
      </h3>
      <p className="text-xs text-on-surface-variant max-w-sm mb-6 leading-relaxed">
        Create structured lecture summaries, derivation steps, or study notes for this subject.
      </p>
      <button
        id="empty-create-note-btn"
        type="button"
        disabled={creating}
        onClick={onCreateNote}
        className="px-5 py-2.5 rounded-xl bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all text-xs font-label-md font-semibold flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        <span>{creating ? 'Creating...' : 'Create Your First Note'}</span>
      </button>
    </div>
  );
}
