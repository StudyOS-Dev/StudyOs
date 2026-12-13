import FolderCard from './FolderCard';

export default function FolderGrid({
  folders,
  totalFoldersCount,
  searchTerm,
  loading,
  loadError,
  onRetry,
  onAddClick,
  onRename,
  onDelete,
}) {
  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-headline-lg text-headline-lg text-on-surface">All Folders</h3>
        {/* // PLACEHOLDER: static legacy content, wire to real data later */}
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Grid view"
            className="p-2 bg-surface-variant/50 text-primary rounded-lg border border-outline-variant/30 hover:bg-surface-variant transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">grid_view</span>
          </button>
          <button
            type="button"
            aria-label="List view"
            className="p-2 bg-transparent text-on-surface-variant rounded-lg border border-transparent hover:bg-surface-variant/50 hover:text-on-surface transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">view_list</span>
          </button>
        </div>
      </div>

      <div
        id="folders-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
      >
        <button
          id="add-folder-card"
          type="button"
          onClick={onAddClick}
          className="bg-surface-container-low/50 rounded-2xl p-6 border-2 border-dashed border-outline-variant/40 flex flex-col items-center justify-center min-h-[180px] cursor-pointer group transition-all duration-300 hover:border-primary/50 hover:bg-surface-container-high/80 hover:shadow-[0_0_20px_rgba(46,91,255,0.1)] relative overflow-hidden"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
          <div className="w-14 h-14 rounded-full bg-surface-variant/50 border border-outline-variant/30 flex items-center justify-center group-hover:scale-110 group-hover:bg-primary-container/20 group-hover:border-primary/30 transition-all duration-300 mb-4 relative z-10">
            <span className="material-symbols-outlined text-primary text-[32px]">add</span>
          </div>
          <span className="font-label-md text-label-md text-on-surface-variant group-hover:text-primary transition-colors relative z-10">
            Add New Folder
          </span>
        </button>

        {loading && (
          <div className="col-span-full py-12 flex flex-col items-center justify-center text-on-surface-variant">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs font-label-md">Loading folders from MongoDB...</p>
          </div>
        )}

        {!loading && loadError && (
          <div className="col-span-full p-6 rounded-2xl bg-error-container/20 border border-error/40 text-center">
            <span className="material-symbols-outlined text-error text-[28px] mb-2">
              cloud_off
            </span>
            <p className="text-xs text-error font-semibold mb-3">{loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-lg bg-surface-variant hover:bg-surface-variant/80 text-on-surface text-xs font-label-md transition-colors cursor-pointer"
            >
              Retry Loading
            </button>
          </div>
        )}

        {!loading &&
          !loadError &&
          folders.map((folder) => (
            <FolderCard
              key={folder.id}
              folder={folder}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))}

        {!loading &&
          !loadError &&
          folders.length === 0 &&
          totalFoldersCount > 0 &&
          searchTerm && (
            <div className="col-span-full py-8 text-center text-xs text-on-surface-variant">
              No folders matching &quot;{searchTerm}&quot;.
            </div>
          )}
      </div>
    </section>
  );
}
