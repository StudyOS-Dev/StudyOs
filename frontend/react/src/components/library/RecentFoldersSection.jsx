import AppLink from '../routing/AppLink';

function getFolderTimestamp(folder) {
  if (!folder) return 0;
  const dateVal = folder.lastAccessedAt || folder.updatedAt || folder.createdAt;
  if (!dateVal) return 0;
  const time = new Date(dateVal).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function formatRecentAccess(dateInput) {
  if (!dateInput) return 'Opened just now';
  const date = new Date(dateInput);
  const diffMs = Date.now() - date.getTime();
  const seconds = Math.floor(diffMs / 1000);
  if (Number.isNaN(seconds) || seconds < 60) {
    return 'Opened just now';
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `Opened ${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Opened ${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) {
    return 'Opened yesterday';
  }
  if (days < 7) {
    return `Opened ${days}d ago`;
  }
  return `Opened ${date.toLocaleDateString()}`;
}

/**
 * Top-3 Recently Accessed folders strip sorted by lastAccessedAt || updatedAt || createdAt.
 * Hidden while loading, errored, or when user has 0 folders.
 */
export default function RecentFoldersSection({ folders, loading, loadError }) {
  if (loading || loadError || !Array.isArray(folders) || folders.length === 0) {
    return null;
  }

  const recentFolders = [...folders]
    .sort((a, b) => getFolderTimestamp(b) - getFolderTimestamp(a))
    .slice(0, 3);

  if (recentFolders.length === 0) return null;

  return (
    <section id="recently-accessed-section" className="mb-14">
      <div className="flex items-center justify-between mb-6">
        <h3 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[20px]">history</span>
          <span>Recently Accessed</span>
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {recentFolders.map((folder) => {
          const timestamp = folder.lastAccessedAt || folder.updatedAt || folder.createdAt;
          const timeText = formatRecentAccess(timestamp);

          return (
            <AppLink
              key={folder.id}
              to="folder"
              query={{ id: folder.id }}
              aria-label={`Open folder ${folder.name || 'Untitled'}`}
              className="bg-surface-container/60 backdrop-blur-md rounded-xl p-5 border border-outline-variant/30 hover:border-primary/40 hover:bg-surface-container transition-all cursor-pointer group flex items-center gap-4 relative focus:outline-none focus:ring-2 focus:ring-primary/60 no-underline"
            >
              <div className="w-12 h-12 rounded-lg bg-surface-variant flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform duration-300">
                <span className="material-symbols-outlined text-primary text-[24px]">
                  folder_open
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <h4
                  className="font-headline-md text-headline-md text-on-surface truncate group-hover:text-primary transition-colors mb-1"
                  title={folder.name}
                >
                  {folder.name}
                </h4>
                <p className="font-code-sm text-code-sm text-on-surface-variant/80 text-[12px] flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px]">schedule</span>
                  <span>{timeText}</span>
                </p>
              </div>
            </AppLink>
          );
        })}
      </div>
    </section>
  );
}
