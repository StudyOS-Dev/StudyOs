/**
 * Hero heading, real-time folder search input, and folder sort selector for Library.
 */
export default function LibraryToolbar({
  searchTerm,
  onSearchChange,
  sortBy = 'recent',
  onSortChange,
}) {
  return (
    <section className="mb-12">
      <h2 className="font-display-lg text-display-lg text-on-surface mb-6 drop-shadow-md">
        Your Library
      </h2>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
        {/* Contextual Library Search */}
        <div className="relative w-full max-w-lg group">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-primary to-inverse-primary rounded-xl blur opacity-20 group-hover:opacity-40 transition duration-500" />
          <div className="relative flex items-center bg-surface-container-high rounded-xl border border-outline-variant/30 focus-within:border-primary/80 focus-within:shadow-[0_0_20px_rgba(46,91,255,0.2)] transition-all overflow-hidden p-1">
            <span className="material-symbols-outlined text-primary ml-3 mr-2">
              travel_explore
            </span>
            <input
              id="folder-search"
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Find specific folders or subjects..."
              aria-label="Find specific folders or subjects"
              className="w-full bg-transparent border-none py-2 text-on-surface font-body-md text-body-md placeholder-on-surface-variant/50 focus:outline-none focus:ring-0"
            />
          </div>
        </div>

        {/* Folder Sort Controls */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <label
            htmlFor="library-sort"
            className="text-xs font-label-md text-on-surface-variant flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[18px] text-primary">sort</span>
            <span>Sort:</span>
          </label>
          <select
            id="library-sort"
            value={sortBy}
            onChange={(e) => onSortChange?.(e.target.value)}
            className="bg-surface-container-high border border-outline-variant/40 rounded-xl px-3.5 py-2 text-xs font-label-md text-on-surface focus:border-primary focus:outline-none cursor-pointer"
          >
            <option value="recent">Recently Viewed</option>
            <option value="updated">Recently Modified</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>
    </section>
  );
}
