import AppLink from '../routing/AppLink';

/**
 * Real workspace mastery card showing deck mastery and subject count with quick jump to Flashcards.
 */
export default function WorkspaceSummaryCard({ stats, loading = false }) {
  const totalCards = stats?.flashcardsTotal ?? 0;
  const knownCards = stats?.flashcardsKnown ?? 0;
  const decksCount = stats?.decksCount ?? 0;
  const foldersCount = stats?.foldersCount ?? 0;
  const masteryPercent = totalCards > 0 ? Math.round((knownCards / totalCards) * 100) : 0;

  return (
    <AppLink
      to="flashcards"
      className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6 flex flex-col justify-between min-h-[240px] relative overflow-hidden group hover:border-primary/50 transition-colors no-underline"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-primary/5 opacity-60 pointer-events-none" />
      <div className="relative z-10 space-y-4">
        <div className="flex items-center justify-between">
          <span className="material-symbols-outlined text-[36px] text-primary">
            psychology
          </span>
          <span className="text-xs font-code-sm text-primary bg-primary/10 px-2.5 py-1 rounded-full">
            {loading ? '—' : `${masteryPercent}% mastered`}
          </span>
        </div>

        <div>
          <h3 className="font-label-md text-label-md text-on-surface tracking-widest uppercase mb-1">
            Revision Progress
          </h3>
          <p className="font-body-md text-sm text-on-surface-variant">
            {loading
              ? 'Loading workspace summary...'
              : totalCards > 0
                ? `${knownCards} of ${totalCards} flashcards mastered across ${decksCount} ${decksCount === 1 ? 'deck' : 'decks'} and ${foldersCount} ${foldersCount === 1 ? 'folder' : 'folders'}.`
                : `You have ${foldersCount} ${foldersCount === 1 ? 'folder' : 'folders'}. Create or generate flashcards to track mastery.`}
          </p>
        </div>
      </div>

      <div className="relative z-10 pt-4 space-y-2">
        <div className="h-2 rounded-full bg-surface-variant/60 overflow-hidden">
          <div
            className="h-full rounded-full bg-primary-container transition-all duration-500"
            style={{ width: `${loading ? 0 : masteryPercent}%` }}
          />
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:underline">
          <span>Continue Studying Flashcards</span>
          <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
        </span>
      </div>
    </AppLink>
  );
}
