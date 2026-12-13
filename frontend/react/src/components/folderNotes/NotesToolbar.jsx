/**
 * Header, search input, sort dropdown, and Create Note button for Folder Notes.
 */
export default function NotesToolbar({
  totalCount,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  onCreateNote,
  creating,
}) {
  return (
    <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 shrink-0">
      <div>
        <div className="flex items-center gap-2.5 mb-1">
          <h2 className="font-headline-lg text-2xl md:text-3xl font-bold text-on-surface">
            Folder Notes
          </h2>
          <span
            id="notes-count-badge"
            className="px-2.5 py-0.5 rounded-full text-xs font-code-sm bg-primary-container/15 text-primary border border-primary-container/30"
          >
            {totalCount} Note{totalCount !== 1 ? 's' : ''}
          </span>
        </div>
        <p className="text-xs md:text-sm text-on-surface-variant">
          Browse, search, and manage all structured study notes in this folder.
        </p>
      </div>

      {/* Action Controls: Search, Sort, Create Note */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 sm:flex-initial">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
            search
          </span>
          <input
            id="search-notes-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes..."
            aria-label="Search notes"
            className="w-full sm:w-56 bg-surface-container-low border border-outline-variant/30 rounded-xl pl-9 pr-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all"
          />
        </div>

        <div className="relative">
          <select
            id="sort-notes-select"
            aria-label="Sort notes"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="form-select bg-surface-container-low border border-outline-variant/30 rounded-xl pl-3 pr-8 py-2 text-xs text-on-surface focus:border-primary focus:outline-none focus:ring-0 cursor-pointer"
          >
            <option value="recent">Recently Updated</option>
            <option value="newest">Created (Newest)</option>
            <option value="title">Title (A–Z)</option>
          </select>
        </div>

        <button
          id="create-note-btn"
          type="button"
          disabled={creating}
          onClick={onCreateNote}
          className="px-4 py-2 rounded-xl bg-primary-container text-on-primary-container hover:brightness-110 active:scale-95 transition-all text-xs font-label-md font-semibold flex items-center gap-1.5 shadow-[0_0_15px_rgba(46,91,255,0.3)] shrink-0 cursor-pointer disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>{creating ? 'Creating...' : 'Create Note'}</span>
        </button>
      </div>
    </section>
  );
}
