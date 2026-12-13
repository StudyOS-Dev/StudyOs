import AppLink from '../routing/AppLink';

/**
 * Displays real user activity metrics computed from MongoDB records:
 * notes created, flashcards reviewed (known + needs-practice), cards needing revision, and active streak days.
 */
export default function ActivityOverviewCard({ stats, loading = false }) {
  const notesCount = stats?.notesCount ?? 0;
  const flashcardsReviewed = stats?.flashcardsReviewed ?? 0;
  const flashcardsNeedsPractice = stats?.flashcardsNeedsPractice ?? 0;
  const streakDays = stats?.streakDays ?? 0;

  return (
    <div className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6">
      <h3 className="font-headline-md text-headline-md text-on-surface mb-6">
        Activity Overview
      </h3>
      <div className="space-y-5">
        <AppLink
          to="notes"
          className="flex items-center justify-between pb-4 border-b border-outline-variant/20 group no-underline"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">description</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface group-hover:text-primary transition-colors">
              Notes Created
            </span>
          </div>
          <span className="font-headline-md text-headline-md text-on-surface font-bold">
            {loading ? '—' : notesCount}
          </span>
        </AppLink>

        <AppLink
          to="flashcards"
          className="flex items-center justify-between pb-4 border-b border-outline-variant/20 group no-underline"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">style</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface group-hover:text-primary transition-colors">
              Flashcards Reviewed
            </span>
          </div>
          <span className="font-headline-md text-headline-md text-on-surface font-bold">
            {loading ? '—' : flashcardsReviewed}
          </span>
        </AppLink>

        <AppLink
          to="flashcards"
          className="flex items-center justify-between pb-4 border-b border-outline-variant/20 group no-underline"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">refresh</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface group-hover:text-primary transition-colors">
              Needs Revision
            </span>
          </div>
          <span className="font-headline-md text-headline-md text-amber-300 font-bold">
            {loading ? '—' : flashcardsNeedsPractice}
          </span>
        </AppLink>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-orange-500/10 text-orange-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">local_fire_department</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface">Current Streak</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="font-headline-md text-headline-md text-on-surface font-bold">
              {loading ? '—' : streakDays}
            </span>
            <span className="font-label-md text-label-md text-on-surface-variant">
              {streakDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
