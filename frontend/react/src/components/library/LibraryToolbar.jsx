/**
 * Hero heading, real-time folder search input, and legacy filter chips for Library.
 */
export default function LibraryToolbar({ searchTerm, onSearchChange }) {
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
              placeholder="Find specific subjects or documents..."
              aria-label="Find specific subjects or documents"
              className="w-full bg-transparent border-none py-2 text-on-surface font-body-md text-body-md placeholder-on-surface-variant/50 focus:outline-none focus:ring-0"
            />
          </div>
        </div>

        {/* // PLACEHOLDER: static legacy content, wire to real data later */}
        <div className="flex items-center gap-3 overflow-x-auto pb-2 sm:pb-0 w-full sm:w-auto">
          <button
            type="button"
            className="px-5 py-2 rounded-full bg-primary-container text-on-primary-container font-label-md text-label-md border border-primary/30 shadow-[0_0_10px_rgba(46,91,255,0.2)] flex-shrink-0 transition-all hover:scale-105 cursor-pointer"
          >
            All
          </button>
          <button
            type="button"
            className="px-5 py-2 rounded-full bg-surface-variant/50 text-on-surface-variant font-label-md text-label-md border border-outline-variant/30 hover:bg-surface-variant hover:text-on-surface transition-all flex-shrink-0 hover:scale-105 cursor-pointer"
          >
            Notes
          </button>
          <button
            type="button"
            className="px-5 py-2 rounded-full bg-surface-variant/50 text-on-surface-variant font-label-md text-label-md border border-outline-variant/30 hover:bg-surface-variant hover:text-on-surface transition-all flex-shrink-0 hover:scale-105 cursor-pointer"
          >
            Flashcards
          </button>
        </div>
      </div>
    </section>
  );
}
