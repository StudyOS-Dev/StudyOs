import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Play, RotateCcw, Plus } from 'lucide-react';
import AppLink from '../routing/AppLink';
import { getDeckTheme } from '../../utils/themes';
import { timeAgo } from '../../utils/formatters';

/**
 * Displays up to 4 recently studied or created flashcard decks on Dashboard
 * with interactive subject filter pills, live mastery progress, and one-click Study Mode.
 */
export default function RecentFlashcardsSection({ decks = [], loading = false }) {
  const navigate = useNavigate();
  const [selectedSubject, setSelectedSubject] = useState('All');

  const subjects = useMemo(() => {
    const set = new Set();
    for (const d of decks) {
      if (d.subject) set.add(d.subject);
    }
    return ['All', ...Array.from(set)];
  }, [decks]);

  const visibleDecks = useMemo(() => {
    if (selectedSubject === 'All') return decks;
    return decks.filter((d) => (d.subject || 'General') === selectedSubject);
  }, [decks, selectedSubject]);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">style</span>
            <span>Recent Flashcards</span>
          </h2>
          {subjects.length > 2 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {subjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSelectedSubject(subj)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    selectedSubject === subj
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-variant/60 text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          )}
        </div>
        <AppLink
          to="flashcards"
          className="text-primary hover:text-primary-fixed-dim font-label-md text-label-md transition-colors flex items-center gap-1 cursor-pointer no-underline"
        >
          <span>All Decks</span>
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </AppLink>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Loading flashcards">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="bg-surface-container-low/60 border border-outline-variant/30 rounded-2xl p-5 h-36 animate-pulse"
            />
          ))}
        </div>
      ) : visibleDecks.length === 0 ? (
        <div className="bg-surface-container/50 border border-dashed border-outline-variant/35 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-sm font-semibold text-on-surface">No flashcard decks yet</p>
            <p className="text-xs text-on-surface-variant">
              Create active-recall flashcards manually or generate a deck straight from any AI Study Chat.
            </p>
          </div>
          <AppLink
            to="flashcards"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-container text-on-primary-container text-xs font-semibold hover:brightness-110 transition-all shrink-0 no-underline"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create Flashcards</span>
          </AppLink>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleDecks.map((deck) => {
            const theme = getDeckTheme(deck.colorTheme);
            const progress = deck.progressPercent || 0;

            return (
              <button
                key={deck.id}
                type="button"
                onClick={() => navigate(`/flashcards/study/${encodeURIComponent(deck.id)}`)}
                className="text-left bg-surface-container-low/70 hover:bg-surface-container border border-outline-variant/30 hover:border-primary/50 rounded-2xl p-4 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl group cursor-pointer overflow-hidden relative"
              >
                <div
                  className={`h-1.5 -mx-4 -mt-4 mb-3.5 bg-gradient-to-r ${theme.cardGradient}`}
                />

                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-variant/70 text-primary">
                      <Layers className="w-3 h-3" aria-hidden="true" />
                      {deck.subject || 'General'}
                    </span>
                    {deck.folderName && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-surface-container-high text-on-surface-variant truncate max-w-[110px]">
                        {deck.folderName}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-on-surface-variant/70 shrink-0">
                    {timeAgo(deck.updatedAt)}
                  </span>
                </div>

                <h3 className="font-headline-md text-base font-bold text-on-surface group-hover:text-primary transition-colors truncate mb-3">
                  {deck.title}
                </h3>

                <div className="space-y-2 mt-auto">
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                    <span>
                      {deck.cardCount} {deck.cardCount === 1 ? 'card' : 'cards'} • {progress}% mastered
                    </span>
                    {deck.needsPracticeCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        {deck.needsPracticeCount} review
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-primary font-semibold group-hover:translate-x-0.5 transition-transform">
                        <Play className="w-3 h-3" aria-hidden="true" />
                        Study
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-variant/60 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${theme.cardGradient} transition-all duration-500`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
