import { Folder } from 'lucide-react';
import { stripHtmlToText } from '../../utils/sanitize';
import { timeAgo } from '../../utils/formatters';

export default function NoteCard({ note, isActive, onSelect }) {
  const rawSnippet =
    typeof note.preview === 'string' ? note.preview : stripHtmlToText(note.content || '');
  const snippet = rawSnippet.slice(0, 65) || 'No additional text';

  return (
    <button
      type="button"
      onClick={() => onSelect(note)}
      className={`w-full text-left p-3.5 rounded-xl border transition-all duration-200 group cursor-pointer ${
        isActive
          ? 'bg-[#2e5bff]/20 border-[#2e5bff]/50 shadow-[0_0_15px_rgba(46,91,255,0.15)]'
          : 'bg-[#131b2e]/40 border-[#434656]/25 hover:border-[#434656]/60 hover:bg-[#2d3449]/40'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <h4 className="font-display text-sm font-semibold text-[#dae2fd] truncate group-hover:text-[#b8c3ff] transition-colors">
          {note.title || 'Untitled Note'}
        </h4>
        {isActive && (
          <span
            aria-label="Active note"
            className="w-2 h-2 rounded-full bg-[#b8c3ff] shrink-0 mt-1.5 shadow-[0_0_6px_rgba(184,195,255,0.8)]"
          />
        )}
      </div>

      <p className="text-xs text-[#c4c5d9]/80 line-clamp-2 mb-2 leading-relaxed">
        {snippet}
      </p>

      <div className="flex items-center justify-between text-[11px] text-[#c4c5d9]/60">
        <span>{timeAgo(note.updatedAt)}</span>
        {note.folderId ? (
          <span className="flex items-center gap-1 text-[#b8c3ff]">
            <Folder className="w-3 h-3" aria-hidden="true" />
            Filed
          </span>
        ) : (
          <span>Unfiled</span>
        )}
      </div>
    </button>
  );
}
