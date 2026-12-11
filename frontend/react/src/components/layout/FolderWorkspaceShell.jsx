import { useEffect, useRef, useState } from 'react';
import AppLink from '../routing/AppLink';
import HeaderUserProfile from './HeaderUserProfile';
import { getFolder, touchFolderAccess } from '../../services/foldersService';

const TAB_TITLE_PREFIX = {
  chat: '',
  notes: 'Folder Notes — ',
  resources: 'Folder Resources — ',
  flashcards: 'Flashcards — ',
};

/**
 * Shared Folder Workspace shell porting frontend/js/folder-nav.js.
 * Loads the folder, updates last-access telemetry once, and renders the 4 workspace tabs.
 */
export default function FolderWorkspaceShell({
  folderId,
  activeTab = 'chat',
  onFolderLoaded,
  children,
}) {
  const [folder, setFolder] = useState(null);
  const [loading, setLoading] = useState(Boolean(folderId));
  const [loadError, setLoadError] = useState('');
  const touchedFolderIdRef = useRef(null);
  const onFolderLoadedRef = useRef(onFolderLoaded);

  useEffect(() => {
    onFolderLoadedRef.current = onFolderLoaded;
  }, [onFolderLoaded]);

  useEffect(() => {
    let active = true;

    if (!folderId) {
      setFolder(null);
      setLoading(false);
      setLoadError('');
      document.title = 'StudyOS — Folder Not Found';
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setLoadError('');

    getFolder(folderId)
      .then((found) => {
        if (!active) return;
        setFolder(found);
        setLoading(false);

        if (found) {
          const prefix = TAB_TITLE_PREFIX[activeTab] || '';
          document.title = `StudyOS — ${prefix}${found.name} Workspace`;
          if (touchedFolderIdRef.current !== found.id) {
            touchedFolderIdRef.current = found.id;
            touchFolderAccess(found.id);
          }
          onFolderLoadedRef.current?.(found);
        } else {
          document.title = 'StudyOS — Folder Not Found';
        }
      })
      .catch((err) => {
        if (!active) return;
        setFolder(null);
        setLoading(false);
        setLoadError(err.message || 'Unable to load folder.');
        document.title = 'StudyOS — Folder Not Found';
      });

    return () => {
      active = false;
    };
  }, [folderId, activeTab]);

  const tabClass = (isActive) =>
    isActive
      ? 'px-2.5 sm:px-3 py-1 text-xs font-label-md rounded-lg transition-all flex items-center gap-1.5 bg-primary-container/20 text-primary border border-primary-container/30 shadow-sm font-medium'
      : 'px-2.5 sm:px-3 py-1 text-xs font-label-md rounded-lg transition-all flex items-center gap-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/40';

  if (loading) {
    return (
      <div className="bg-background text-on-background font-body-md min-h-screen h-screen w-full flex flex-col overflow-hidden neural-grid">
        <header className="bg-surface/80 backdrop-blur-xl border-b border-outline-variant/30 shadow-[0_4px_25px_rgba(0,0,0,0.25)] flex justify-between items-center px-4 md:px-6 h-14 shrink-0 z-40">
          <div className="flex items-center gap-3">
            <div className="w-16 h-6 rounded-lg bg-surface-variant/50 animate-pulse" />
            <div className="w-36 h-5 rounded-lg bg-surface-variant/40 animate-pulse" />
          </div>
          <div className="hidden sm:flex items-center gap-2 bg-surface-container-low/80 border border-outline-variant/30 p-1 rounded-xl">
            <div className="w-20 h-6 rounded-lg bg-surface-variant/40 animate-pulse" />
            <div className="w-16 h-6 rounded-lg bg-surface-variant/40 animate-pulse" />
            <div className="w-20 h-6 rounded-lg bg-surface-variant/40 animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-surface-variant/50 animate-pulse" />
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#2e5bff] border-t-transparent animate-spin" />
            <p className="text-xs text-on-surface-variant">Loading folder workspace...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!folder) {
    return (
      <div className="bg-background text-on-background font-body-md min-h-screen h-screen w-full flex flex-col overflow-hidden neural-grid">
        <header className="bg-surface/80 backdrop-blur-xl border-b border-error/30 shadow-[0_4px_25px_rgba(0,0,0,0.25)] flex justify-between items-center px-4 md:px-6 h-14 shrink-0 z-40">
          <div className="flex items-center gap-3">
            <AppLink
              to="library"
              className="text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 flex items-center gap-1.5 text-xs font-label-md px-2.5 py-1.5 rounded-lg hover:bg-surface-variant/40 group"
            >
              <span className="material-symbols-outlined text-[18px] group-hover:-translate-x-0.5 transition-transform">
                arrow_back
              </span>
              <span>Library</span>
            </AppLink>
            <span className="text-outline-variant/50">/</span>
            <div className="flex items-center gap-1.5 text-error text-xs font-label-md font-semibold">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>Folder Not Found</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AppLink
              to="library"
              className="px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all text-xs font-label-md flex items-center gap-1.5 shadow-md"
            >
              <span className="material-symbols-outlined text-[16px]">folder</span>
              <span>Go to Library</span>
            </AppLink>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 w-full max-w-[1600px] mx-auto flex flex-col">
          <div className="w-full max-w-xl mx-auto my-12 p-6 rounded-2xl bg-surface-container-high/90 border border-error/40 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-error-container/30 border border-error/50 flex items-center justify-center text-error mx-auto mb-3">
              <span className="material-symbols-outlined text-[28px]">folder_off</span>
            </div>
            <h2 className="font-headline-md text-base font-bold text-on-surface mb-2">
              Folder Not Found
            </h2>
            <p className="text-xs text-on-surface-variant leading-relaxed mb-5">
              {loadError ||
                'The requested folder does not exist or may have been deleted. Please choose an existing folder from your library.'}
            </p>
            <AppLink
              to="library"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all text-xs font-label-md shadow-md"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Return to Library</span>
            </AppLink>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-background text-on-background font-body-md min-h-screen h-screen w-full flex flex-col overflow-hidden neural-grid selection:bg-primary-container selection:text-on-primary-container">
      <header className="bg-surface/80 backdrop-blur-xl border-b border-outline-variant/30 shadow-[0_4px_25px_rgba(0,0,0,0.25)] flex justify-between items-center px-4 md:px-6 h-14 shrink-0 z-40">
        {/* Left: Navigation & Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <AppLink
            to="library"
            className="text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 flex items-center gap-1.5 text-xs font-label-md px-2.5 py-1.5 rounded-lg hover:bg-surface-variant/40 group"
            title="Return to Library"
          >
            <span className="material-symbols-outlined text-[18px] group-hover:-translate-x-0.5 transition-transform">
              arrow_back
            </span>
            <span className="hidden sm:inline">Library</span>
          </AppLink>
          <span className="text-outline-variant/50 hidden sm:inline">/</span>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-[15px]">folder_open</span>
            </div>
            <h1 className="font-headline-md text-sm md:text-base font-semibold text-on-surface truncate max-w-[160px] sm:max-w-[220px] md:max-w-[280px]">
              {folder.name}
            </h1>
          </div>
        </div>

        {/* Center: Shared Workspace Navigation Tabs */}
        <nav
          aria-label="Folder Workspace"
          className="flex items-center gap-1 bg-surface-container-low/80 border border-outline-variant/30 p-1 rounded-xl shadow-inner"
        >
          <AppLink
            to="folder"
            query={{ id: folder.id }}
            className={tabClass(activeTab === 'chat')}
            title="AI Chat Workspace"
          >
            <span className="material-symbols-outlined text-[14px]">smart_toy</span>
            <span>AI Chat</span>
          </AppLink>

          <AppLink
            to="folderNotes"
            query={{ id: folder.id }}
            className={tabClass(activeTab === 'notes')}
            title="Folder Notes Workspace"
          >
            <span className="material-symbols-outlined text-[14px]">description</span>
            <span>Notes</span>
          </AppLink>

          <AppLink
            to="folderResources"
            query={{ id: folder.id }}
            className={tabClass(activeTab === 'resources')}
            title="Folder Resources Workspace"
          >
            <span className="material-symbols-outlined text-[14px]">folder_shared</span>
            <span>Resources</span>
          </AppLink>

          <AppLink
            to="flashcards"
            query={{ folderId: folder.id }}
            className={`hidden sm:flex ${tabClass(activeTab === 'flashcards')}`}
            title="Open Flashcards Library"
          >
            <span className="material-symbols-outlined text-[14px]">style</span>
            <span className="hidden lg:inline">Flashcards</span>
          </AppLink>
        </nav>

        {/* Right: Dashboard Link & User Profile */}
        <div className="flex items-center gap-2 md:gap-3">
          <AppLink
            to="dashboard"
            className="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-lg hover:bg-surface-variant/40 active:scale-95 flex items-center justify-center"
            title="Return to Dashboard"
          >
            <span className="material-symbols-outlined text-[20px]">dashboard</span>
          </AppLink>
          <div className="ml-1">
            <HeaderUserProfile compact />
          </div>
        </div>
      </header>

      {children}
    </div>
  );
}
