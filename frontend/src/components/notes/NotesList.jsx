import { FileText } from 'lucide-react';
import NoteCard from './NoteCard';

export default function NotesList({ notes, activeNoteId, onSelectNote, onCreateNote }) {
  if (notes.length === 0) {
    return (
      <div className="p-6 text-center text-[#c4c5d9] flex flex-col items-center justify-center space-y-3">
        <FileText className="w-10 h-10 text-[#8e90a2]" aria-hidden="true" />
        <p className="text-sm">No notes found.</p>
        <button
          type="button"
          onClick={onCreateNote}
          className="px-3 py-1.5 bg-[#b8c3ff] text-[#002388] rounded-lg text-xs font-semibold hover:bg-[#2e5bff] hover:text-white transition-colors cursor-pointer"
        >
          Create your first note
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          isActive={note.id === activeNoteId}
          onSelect={onSelectNote}
        />
      ))}
    </div>
  );
}
