import FolderCard from './FolderCard';
import AppLink from '../routing/AppLink';

export default function FolderGrid({
  folders,
  totalFoldersCount,
  searchTerm,
  viewMode = 'grid',
  onViewModeChange,
  loading,
  loadError,
  onRetry,
  onAddClick,
  onRename,
  onDelete,
}) {
  const isList = viewMode === 'list';

  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h3 className="font-headline-lg text-headline-lg text-on-surface">All Folders</h3>
          {!loading && !loadError && (
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high border border-outline-variant/30 text-xs font-code-sm text-on-surface-variant">
              {folders.length}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Grid view"
            aria-pressed={!isList}
            onClick={() => onViewModeChange?.('grid')}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              !isList
                ? 'bg-surface-variant/50 text-primary border-outline-variant/30'
                : 'bg-transparent text-on-surface-variant border-transparent hover:bg-surface-variant/50 hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">grid_view</span>
          </button>
          <button
            type="button"
            aria-label="List view"
            aria-pressed={isList}
            onClick={() => onViewModeChange?.('list')}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              isList
                ? 'bg-surface-variant/50 text-primary border-outline-variant/30'
                : 'bg-transparent text-on-surface-variant border-transparent hover:bg-surface-variant/50 hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">view_list</span>
          </button>
        </div>
      </div>

      <div
        id="folders-grid"
        className={
          isList
            ? 'flex flex-col gap-3'
            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6'
        }
      >
        <button
          id="add-folder-card"
          type="button"
          onClick={onAddClick}
          className={
            isList
              ? 'bg-surface-container-low/50 rounded-2xl px-5 py-4 border-2 border-dashed border-outline-variant/40 flex items-center gap-4 cursor-pointer group transition-all duration-200 hover:border-primary/50 hover:bg-surface-container-high/80'
              : 'bg-surface-container-low/50 rounded-2xl p-6 border-2 border-dashed border-outline-variant/40 flex flex-col items-center justify-center min-h-[180px] cursor-pointer group transition-all duration-300 hover:border-primary/50 hover:bg-surface-container-high/80 hover:shadow-[0_0_20px_rgba(46,91,255,0.1)] relative overflow-hidden'
          }
        >
          <div
            className={
              isList
                ? 'w-10 h-10 rounded-xl bg-surface-variant/50 border border-outline-variant/30 flex items-center justify-center group-hover:bg-primary-container/20 group-hover:border-primary/30 transition-all'
                : 'w-14 h-14 rounded-full bg-surface-variant/50 border border-outline-variant/30 flex items-center justify-center group-hover:scale-110 group-hover:bg-primary-container/20 group-hover:border-primary/30 transition-all duration-300 mb-4 relative z-10'
            }
          >
            <span
              className={`material-symbols-outlined text-primary ${isList ? 'text-[22px]' : 'text-[32px]'}`}
            >
              add
            </span>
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
          folders.map((folder) =>
            isList ? (
              <AppLink
                key={folder.id}
                to="folder"
                query={{ id: folder.id }}
                className="folder-card bg-surface-container-high/80 rounded-2xl px-5 py-4 border border-outline-variant/40 flex items-center justify-between gap-4 hover:border-primary/50 hover:bg-surface-container-high transition-all group no-underline"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-primary-container/15 border border-primary-container/35 flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined text-[22px]">folder</span>
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-headline-md text-base font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                      {folder.name}
                    </h4>
                    <p className="text-xs text-on-surface-variant font-code-sm">
                      {folder.itemCount || 0} {folder.itemCount === 1 ? 'Item' : 'Items'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Rename Folder"
                    aria-label={`Rename ${folder.name}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRename(folder);
                    }}
                    className="text-on-surface-variant hover:text-primary p-2 rounded-lg hover:bg-surface-variant/50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">edit</span>
                  </button>
                  <button
                    type="button"
                    title="Delete Folder"
                    aria-label={`Delete ${folder.name}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onDelete(folder);
                    }}
                    className="text-on-surface-variant hover:text-error p-2 rounded-lg hover:bg-surface-variant/50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
              </AppLink>
            ) : (
              <FolderCard
                key={folder.id}
                folder={folder}
                onRename={onRename}
                onDelete={onDelete}
              />
            )
          )}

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
