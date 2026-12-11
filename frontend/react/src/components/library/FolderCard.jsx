import AppLink from '../routing/AppLink';
import { getFolderTheme } from '../../utils/folderThemes';

function formatModifiedAgo(dateInput) {
  if (!dateInput) return 'just now';
  const date = new Date(dateInput);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(seconds) || seconds < 60) {
    return 'just now';
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes} minute${minutes !== 1 ? 's' : ''} ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours !== 1 ? 's' : ''} ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 30) {
    return `${days} day${days !== 1 ? 's' : ''} ago`;
  }
  return date.toLocaleDateString();
}

export default function FolderCard({ folder, onRename, onDelete }) {
  const theme = getFolderTheme('primary');
  const timeDisplay = formatModifiedAgo(folder.updatedAt || folder.createdAt);

  return (
    <AppLink
      to="folder"
      query={{ id: folder.id }}
      className="folder-card bg-surface-container-high/80 rounded-2xl p-6 border border-outline-variant/40 flex flex-col justify-between min-h-[180px] cursor-pointer group transition-all duration-300 hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_15px_40px_rgba(46,91,255,0.15)] hover:border-primary/50 relative overflow-hidden no-underline"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

      <div className="flex justify-between items-start mb-4 relative z-10">
        <div
          className={`w-14 h-14 rounded-xl border flex items-center justify-center transition-colors shadow-inner ${theme.libraryIconBox}`}
        >
          <span className={`material-symbols-outlined text-[28px] ${theme.libraryIconText}`}>
            folder
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Rename Folder"
            aria-label={`Rename ${folder.name}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRename(folder);
            }}
            className="text-on-surface-variant hover:text-primary p-1.5 rounded-md hover:bg-surface-variant/50 transition-colors cursor-pointer"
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
            className="text-on-surface-variant hover:text-error p-1.5 rounded-md hover:bg-surface-variant/50 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>
      </div>

      <div className="relative z-10 mt-auto">
        <h4
          className="font-headline-md text-headline-md text-on-surface mb-1 group-hover:text-primary-fixed transition-colors truncate"
          title={folder.name}
        >
          {folder.name}
        </h4>
        <div className="flex justify-between items-center mt-3">
          <span className="px-2.5 py-1 bg-surface-variant/70 text-on-surface-variant rounded font-code-sm text-code-sm border border-outline-variant/20">
            {folder.itemCount || 0} Items
          </span>
          <span className="font-code-sm text-code-sm text-on-surface-variant/70 text-[11px]">
            Mod: {timeDisplay}
          </span>
        </div>
      </div>
    </AppLink>
  );
}
