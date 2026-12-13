import { useNavigate } from 'react-router-dom';
import AppLink from '../routing/AppLink';
import { getRouteHref } from '../../config/routes';
import { getFolderTheme } from '../../utils/folderThemes';
import { timeAgo } from '../../utils/formatters';

function formatFolderBreakdown(folder) {
  const parts = [];
  if (folder.noteCount > 0) parts.push(`${folder.noteCount} ${folder.noteCount === 1 ? 'note' : 'notes'}`);
  if (folder.resourceCount > 0) parts.push(`${folder.resourceCount} ${folder.resourceCount === 1 ? 'file' : 'files'}`);
  if (folder.chatCount > 0) parts.push(`${folder.chatCount} ${folder.chatCount === 1 ? 'chat' : 'chats'}`);
  return parts.length > 0 ? parts.join(' • ') : 'Ready for notes, files & AI chat';
}

/**
 * Displays up to 4 most recently viewed/accessed folders on Dashboard
 * with real item breakdowns and quick links into Notes, Resources, or Flashcards.
 */
export default function LatestFoldersSection({ folders, loading }) {
  const navigate = useNavigate();
  const theme = getFolderTheme('primary');

  const jumpToTab = (e, routeName, folderId) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(getRouteHref(routeName, { id: folderId }));
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">history</span>
          <span>Recently Viewed Folders</span>
        </h2>
        <AppLink
          to="library"
          className="text-primary hover:text-primary-fixed-dim font-label-md text-label-md transition-colors flex items-center gap-1 cursor-pointer no-underline"
        >
          <span>View All</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </AppLink>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Loading folders">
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
        <div className="bg-surface-container-low/60 border border-dashed border-outline-variant/40 rounded-2xl p-8 text-center space-y-3">
          <p className="text-on-surface-variant text-sm">
            No folders yet. Create your first subject folder to organize notes, resources, and AI chats.
          </p>
          <AppLink
            to="library"
            query={{ create: 1 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold hover:brightness-110 transition-all no-underline"
          >
            <span className="material-symbols-outlined text-[16px]">create_new_folder</span>
            <span>Create Folder</span>
          </AppLink>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {folders.map((folder) => (
            <AppLink
              key={folder.id}
              to="folder"
              query={{ id: folder.id }}
              className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-5 hover:border-primary/60 hover:bg-surface-container-low transition-all cursor-pointer group flex flex-col h-full relative overflow-hidden duration-300 hover:z-10 hover:scale-[1.01] hover:shadow-[0_0_30px_rgba(46,91,255,0.28)] no-underline"
            >
              <div
                className={`absolute top-0 right-0 w-16 h-16 ${theme.cornerAccent} rounded-bl-3xl -z-10 transition-colors`}
              />

              <div className="flex items-start justify-between gap-3 mb-3">
                <div
                  className={`w-11 h-11 rounded-lg ${theme.iconBg} flex items-center justify-center group-hover:scale-110 transition-transform`}
                >
                  <span className="material-symbols-outlined">folder_open</span>
                </div>
                <span className="text-[11px] font-code-sm text-on-surface-variant/75">
                  {timeAgo(folder.lastAccessedAt || folder.updatedAt || folder.createdAt)}
                </span>
              </div>

              <h3 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-1 truncate group-hover:text-primary transition-colors">
                {folder.name}
              </h3>

              <p className="font-body-md text-body-md text-on-surface-variant text-xs mb-4 flex-1">
                {formatFolderBreakdown(folder)}
              </p>

              <div className="flex items-center justify-between gap-2 mt-auto pt-3 border-t border-outline-variant/20">
                <span className="font-label-md text-label-md text-on-surface-variant text-xs">
                  {folder.itemCount || 0} {folder.itemCount === 1 ? 'Item' : 'Items'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Open Folder Notes"
                    onClick={(e) => jumpToTab(e, 'folderNotes', folder.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-primary hover:bg-surface-variant/60 transition-colors cursor-pointer"
                  >
                    Notes
                  </button>
                  <button
                    type="button"
                    title="Open Folder Resources"
                    onClick={(e) => jumpToTab(e, 'folderResources', folder.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-primary hover:bg-surface-variant/60 transition-colors cursor-pointer"
                  >
                    Files
                  </button>
                  <button
                    type="button"
                    title="Open Folder Flashcards"
                    onClick={(e) => jumpToTab(e, 'folderFlashcards', folder.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium text-on-surface-variant hover:text-primary hover:bg-surface-variant/60 transition-colors cursor-pointer"
                  >
                    Cards
                  </button>
                </div>
              </div>
            </AppLink>
          ))}
        </div>
      )}
    </section>
  );
}
