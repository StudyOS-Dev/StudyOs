import { ChevronLeft, FileText, Folder, Layers, LayoutDashboard, Search } from 'lucide-react';
import AppLink from '../routing/AppLink';
import NotesList from './NotesList';
import CreateNoteButton from './CreateNoteButton';

export default function NotesSidebar({
  open,
  notes,
  activeNoteId,
  searchQuery,
  onSearchChange,
  onSelectNote,
  onCreateNote,
  onClose,
}) {
  return (
    <>
      {open && (
        <div
          className="lg:hidden fixed inset-0 top-14 bg-black/50 backdrop-blur-xs z-20"
          onClick={onClose}
        />
      )}

      <aside
        aria-label="Notes Drawer"
        className={`w-[280px] md:w-[320px] bg-[#222a3d]/95 backdrop-blur-xl border-r border-[#434656]/30 flex flex-col h-full absolute inset-y-0 left-0 z-30 transition-transform duration-300 ease-out shadow-2xl ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-[#434656]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#b8c3ff]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[#dae2fd]">
              Your Notes
            </h3>
          </div>
          <div className="flex items-center gap-1">
            <CreateNoteButton variant="icon" onClick={onCreateNote} />
            <button
              type="button"
              onClick={onClose}
              title="Close Panel"
              aria-label="Close notes panel"
              className="p-1.5 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-[#434656]/20">
          <div className="relative">
            <label htmlFor="notes-drawer-search" className="sr-only">
              Search notes
            </label>
            <Search
              className="w-4 h-4 text-[#c4c5d9] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="notes-drawer-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search notes..."
              className="w-full bg-[#131b2e] border border-[#434656]/35 rounded-lg pl-9 pr-3 py-1.5 text-xs text-[#dae2fd] placeholder:text-[#8e90a2]/60 focus:border-[#b8c3ff] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <NotesList
            notes={notes}
            activeNoteId={activeNoteId}
            onSelectNote={onSelectNote}
            onCreateNote={onCreateNote}
          />
        </div>

        <div className="p-3 border-t border-[#434656]/25 text-xs font-semibold flex items-center justify-between bg-[#171f33]/70">
          <AppLink
            to="dashboard"
            className="text-[#c4c5d9] hover:text-[#b8c3ff] transition-colors flex items-center gap-1"
          >
            <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Dashboard</span>
          </AppLink>
          <AppLink
            to="library"
            className="text-[#c4c5d9] hover:text-[#b8c3ff] transition-colors flex items-center gap-1"
          >
            <Folder className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Library</span>
          </AppLink>
          <AppLink
            to="flashcards"
            className="text-[#c4c5d9] hover:text-[#b8c3ff] transition-colors flex items-center gap-1"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Flashcards</span>
          </AppLink>
        </div>
      </aside>
    </>
  );
}
