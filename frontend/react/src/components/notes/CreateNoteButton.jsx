import { Plus } from 'lucide-react';

export default function CreateNoteButton({ onClick, variant = 'header', disabled = false }) {
  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title="Create Note"
        aria-label="Create new note"
        className="p-1.5 text-[#b8c3ff] hover:bg-[#b8c3ff]/10 rounded-md transition-colors cursor-pointer disabled:opacity-50"
      >
        <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="Create New Note"
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b8c3ff] text-[#002388] hover:bg-[#2e5bff] hover:text-[#efefff] text-xs font-semibold transition-all shadow-[0_0_12px_rgba(46,91,255,0.25)] active:scale-95 cursor-pointer disabled:opacity-50"
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      <span className="hidden md:inline">New Note</span>
    </button>
  );
}
