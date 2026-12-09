import {
  Play,
  Pencil,
  Trash2,
  Layers,
  Calendar,
  MessageSquare,
  FolderOpen,
  RotateCcw,
} from 'lucide-react';
import { getDeckTheme } from '../../utils/themes';
import { formatShortDate } from '../../utils/formatters';

export default function DeckCard({ deck, onStudy, onRename, onDelete }) {
  const theme = getDeckTheme(deck.colorTheme);
  const progress = deck.progressPercent || 0;
  const known = deck.knownCount || 0;
  const needsPractice = deck.needsPracticeCount || 0;
  const total = deck.cardCount || 0;

  return (
    <article
      className={`deck-card-interactive group relative rounded-3xl bg-[#131b2e]/90 border border-[#434656]/35 hover:border-[#b8c3ff]/45 overflow-hidden flex flex-col justify-between p-5 shadow-xl ${theme.hoverGlow}`}
    >
      {/* Top Colorful Accent Banner */}
      <div
        className={`relative h-28 -mx-5 -mt-5 mb-4 px-5 pt-4 pb-3 bg-gradient-to-br ${theme.cardGradient} overflow-hidden flex flex-col justify-between`}
      >
        <div
          aria-hidden="true"
          className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-white/15 blur-[2px] transition-transform duration-500 group-hover:scale-110"
        />
        <div
          aria-hidden="true"
          className="absolute right-8 bottom-2 w-12 h-12 rounded-2xl rotate-12 bg-white/15 backdrop-blur-sm transition-transform duration-500 group-hover:rotate-45"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-black/25 text-white backdrop-blur-md border border-white/20">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            {deck.subject || 'General'}
          </span>

          <div className="relative z-20 flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRename(deck);
              }}
              aria-label={`Rename ${deck.title}`}
              className="p-2 rounded-xl bg-black/25 hover:bg-black/45 text-white/90 hover:text-white transition-colors backdrop-blur-md cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(deck);
              }}
              aria-label={`Delete ${deck.title}`}
              className="p-2 rounded-xl bg-black/25 hover:bg-[#e11d48] text-white/90 hover:text-white transition-colors backdrop-blur-md cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative z-10 flex items-end justify-between text-white">
          <span className="text-xs font-semibold bg-white/20 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
            {total} {total === 1 ? 'card' : 'cards'}
          </span>
          {needsPractice > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-black/30 text-amber-200 px-2.5 py-0.5 rounded-full border border-amber-300/30">
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              {needsPractice} to review
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="flex-1 flex flex-col">
        <button
          type="button"
          onClick={() => onStudy(deck.id)}
          className="text-left group/title cursor-pointer focus-visible:outline-none"
        >
          <h2 className="font-display text-lg font-bold text-[#dae2fd] group-hover/title:text-[#b8c3ff] transition-colors line-clamp-2 mb-2">
            {deck.title}
          </h2>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8e90a2] mb-4">
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            {formatShortDate(deck.createdAt)}
          </span>
          {deck.folderName && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#222a3d] text-[#c4c5d9] border border-[#434656]/30 max-w-[140px] truncate">
              <FolderOpen className="w-3 h-3 shrink-0 text-[#b8c3ff]" aria-hidden="true" />
              <span className="truncate">{deck.folderName}</span>
            </span>
          )}
          {deck.conversationId && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2e5bff]/15 text-[#b8c3ff] border border-[#2e5bff]/30 max-w-[150px] truncate">
              <MessageSquare className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{deck.conversationTitle || 'From AI Chat'}</span>
            </span>
          )}
        </div>

        <div className="mt-auto space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#c4c5d9] font-medium">
              {known} / {total} learned
            </span>
            <span className="font-bold text-[#dae2fd]">{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#222a3d] overflow-hidden">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${theme.cardGradient} transition-all duration-500`}
              style={{ width: `${progress}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => onStudy(deck.id)}
            className="mt-3 w-full py-2.5 px-4 rounded-2xl bg-[#222a3d] hover:bg-[#2e5bff] text-[#dae2fd] hover:text-white border border-[#434656]/40 hover:border-[#2e5bff] transition-all flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer group/btn"
          >
            <Play
              className="w-4 h-4 fill-current transition-transform group-hover/btn:translate-x-0.5"
              aria-hidden="true"
            />
            <span>
              {known > 0 || needsPractice > 0 ? 'Continue Studying' : 'Start Studying'}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
