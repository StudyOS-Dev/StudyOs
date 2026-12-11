import AppLink from '../routing/AppLink';
import { getFolderTheme } from '../../utils/folderThemes';

/**
 * Displays up to 4 most recently updated/created folders on Dashboard.
 * Preserves legacy dashboard.js sort order (updatedAt || createdAt descending) and empty copy.
 */
export default function LatestFoldersSection({ folders, loading }) {
  const theme = getFolderTheme('primary');

  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">folder_open</span>
          <span>Latest Folders</span>
        </h2>
        {/* // PLACEHOLDER: static legacy content, wire to real data later */}
        <button
          type="button"
          className="text-primary hover:text-primary-fixed-dim font-label-md text-label-md transition-colors flex items-center gap-1 cursor-pointer"
        >
          <span>View All</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-label="Loading folders">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="bg-surface-container-low/60 border border-outline-variant/30 rounded-xl p-6 h-44 animate-pulse"
            >
              <div className="w-12 h-12 rounded-lg bg-surface-variant mb-4" />
              <div className="h-5 w-1/2 rounded bg-surface-variant mb-2" />
              <div className="h-3 w-3/4 rounded bg-surface-variant/60" />
            </div>
          ))}
        </div>
      ) : folders.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <p className="text-on-surface-variant text-sm">
            No folders yet. Head to your Library to create one.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {folders.map((folder) => (
            <AppLink
              key={folder.id}
              to="folder"
              query={{ id: folder.id }}
              className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6 hover:border-primary/60 hover:bg-surface-container-low transition-all cursor-pointer group flex flex-col h-full relative overflow-hidden duration-300 hover:z-10 hover:scale-[1.02] hover:shadow-[0_0_30px_rgba(46,91,255,0.5)] no-underline"
            >
              <div
                className={`absolute top-0 right-0 w-16 h-16 ${theme.cornerAccent} rounded-bl-3xl -z-10 transition-colors`}
              />

              <div
                className={`w-12 h-12 rounded-lg ${theme.iconBg} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}
              >
                <span className="material-symbols-outlined">folder</span>
              </div>

              <h3 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-1">
                {folder.name}
              </h3>

              <p className="font-body-md text-body-md text-on-surface-variant text-sm mb-4 flex-1">
                {folder.description || ''}
              </p>

              <div className="flex items-center justify-between mt-auto pt-4 border-t border-outline-variant/20">
                <span className="font-label-md text-label-md text-on-surface-variant text-xs">
                  {folder.itemCount || 0} Items
                </span>

                <span className="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors text-[20px]">
                  more_horiz
                </span>
              </div>
            </AppLink>
          ))}
        </div>
      )}
    </section>
  );
}
