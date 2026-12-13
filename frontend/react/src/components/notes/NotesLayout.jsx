import { useEffect, useRef, useState } from 'react';
import {
  PanelLeftOpen,
  Folder,
  CheckCircle2,
  Save,
  MoreVertical,
  Copy,
  FolderInput,
  FolderPlus,
  Download,
  Code,
  Trash2,
  X,
} from 'lucide-react';
import CreateNoteButton from './CreateNoteButton';
import HeaderUserProfile from '../layout/HeaderUserProfile';
import AppLink from '../routing/AppLink';
import { getRouteHref } from '../../config/routes';

export default function NotesLayout({
  noteTitle,
  navigationFolder,
  saveStatus,
  onToggleDrawer,
  onManualSave,
  onCreateNote,
  onDuplicate,
  onOpenMove,
  onOpenConvert,
  onExportTxt,
  onExportMd,
  onOpenDelete,
  onNavigateBack,
  sidebar,
  toolbar,
  editor,
  aiAssistant,
  modals,
  toast,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const backRouteName = navigationFolder ? 'folderNotes' : 'library';
  const backQuery = navigationFolder ? { id: navigationFolder.id } : undefined;
  const backHref = getRouteHref(backRouteName, backQuery);
  const backTitle = navigationFolder ? 'Back to Folder Notes' : 'Back to Library';

  return (
    <div className="bg-[#0b1326] text-[#dae2fd] min-h-screen h-screen flex flex-col overflow-hidden">
      {/* Top Navigation Header (aligns height h-16 with StudyOS global header) */}
      <header className="h-16 border-b border-[#434656]/30 bg-[#0b1326]/90 backdrop-blur-md px-4 md:px-6 flex items-center justify-between shrink-0 z-40">
        {/* Left: Drawer Toggle & Breadcrumbs */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggleDrawer}
            title="Toggle Notes Sidebar"
            aria-label="Toggle Notes Sidebar"
            className="p-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-xl transition-colors flex items-center justify-center cursor-pointer"
          >
            <PanelLeftOpen className="w-5 h-5" aria-hidden="true" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs md:text-sm font-semibold text-[#c4c5d9] min-w-0">
            {navigationFolder ? (
              <AppLink
                to="folderNotes"
                query={{ id: navigationFolder.id }}
                onClick={(e) => onNavigateBack?.(e, backHref)}
                className="flex items-center gap-1.5 hover:text-[#b8c3ff] transition-colors shrink-0"
              >
                <Folder className="w-4 h-4" aria-hidden="true" />
                <span className="truncate max-w-[120px]">{navigationFolder.name}</span>
              </AppLink>
            ) : (
              <AppLink
                to="library"
                onClick={(e) => onNavigateBack?.(e, backHref)}
                className="hover:text-[#b8c3ff] transition-colors shrink-0"
              >
                Library
              </AppLink>
            )}
            <span className="text-[#8e90a2]">/</span>
            <h1 className="text-[#dae2fd] font-semibold truncate max-w-[140px] md:max-w-[260px] text-xs md:text-sm">
              {noteTitle || 'Untitled Note'}
            </h1>
          </nav>
        </div>

        {/* Right: Save Status, Actions & Top-Right User Profile */}
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-[#c4c5d9]/80 mr-1">
            {saveStatus === 'Saving' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-amber-400 hidden sm:inline">Saving...</span>
              </>
            ) : saveStatus === 'Unsaved' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-[#8e90a2]" />
                <span className="text-[#c4c5d9] hidden sm:inline">Unsaved</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-green-400" aria-hidden="true" />
                <span className="hidden sm:inline">Saved</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onManualSave}
            title="Save changes (Ctrl+S)"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2d3449]/50 hover:bg-[#2d3449] text-[#dae2fd] border border-[#434656]/40 text-xs font-semibold transition-all active:scale-95 cursor-pointer"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>Save</span>
          </button>

          <CreateNoteButton onClick={onCreateNote} />

          {/* Overflow Menu */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title="More Note Options"
              aria-label="More Note Options"
              aria-expanded={menuOpen}
              className="p-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-[#222a3d]/95 backdrop-blur-xl border border-[#434656]/45 rounded-xl shadow-2xl py-1.5 z-50 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDuplicate();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
                >
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Duplicate Note</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenMove();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
                >
                  <FolderInput className="w-4 h-4" aria-hidden="true" />
                  <span>Move to Folder...</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenConvert();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#b8c3ff] hover:bg-[#2e5bff]/15 transition-colors border-t border-b border-[#434656]/25 my-1 cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <div className="flex flex-col">
                    <span>Convert to Folder</span>
                    <span className="text-[10px] text-[#c4c5d9] font-normal">
                      Turn note into a full folder
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportTxt();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Export as Text</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportMd();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors cursor-pointer"
                >
                  <Code className="w-4 h-4" aria-hidden="true" />
                  <span>Export as Markdown</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenDelete();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center gap-2.5 text-[#ffb4ab] hover:bg-[#93000a]/25 transition-colors border-t border-[#434656]/25 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Delete Note</span>
                </button>
              </div>
            )}
          </div>

          <AppLink
            to={backRouteName}
            query={backQuery}
            onClick={(e) => onNavigateBack?.(e, backHref)}
            title={backTitle}
            aria-label={backTitle}
            className="p-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-lg transition-colors flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </AppLink>

          <div className="pl-1 border-l border-[#434656]/30">
            <HeaderUserProfile compact />
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden relative">
        {sidebar}
        <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#0b1326]">
          {toolbar}
          {editor}
        </main>
      </div>

      {aiAssistant}
      {modals}

      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className="fixed bottom-6 left-6 z-50 bg-[#222a3d]/95 backdrop-blur-xl border border-[#2e5bff]/40 rounded-xl px-4 py-2.5 text-xs text-[#dae2fd] shadow-2xl flex items-center gap-2 max-w-sm"
        >
          <span>{toast.message}</span>
          {toast.linkTo ? (
            <AppLink
              to={toast.linkTo}
              query={toast.linkQuery}
              className="underline font-semibold text-[#b8c3ff] ml-1 shrink-0"
            >
              {toast.linkLabel}
            </AppLink>
          ) : (
            toast.linkHref && (
              <a
                href={toast.linkHref}
                className="underline font-semibold text-[#b8c3ff] ml-1 shrink-0"
              >
                {toast.linkLabel}
              </a>
            )
          )}
        </div>
      )}
    </div>
  );
}
