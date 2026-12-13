import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/layout/AppShell';
import AppLink from '../components/routing/AppLink';
import DashboardHeaderActions from '../components/dashboard/DashboardHeaderActions';
import LatestFoldersSection from '../components/dashboard/LatestFoldersSection';
import RecentFlashcardsSection from '../components/dashboard/RecentFlashcardsSection';
import ActivityOverviewCard from '../components/dashboard/ActivityOverviewCard';
import WorkspaceSummaryCard from '../components/dashboard/WorkspaceSummaryCard';
import RecentNotesCard from '../components/dashboard/RecentNotesCard';
import { getRouteHref } from '../config/routes';
import { getDashboardSummary } from '../services/dashboardService';
import { useAuth } from '../hooks/useAuth';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [recentFolders, setRecentFolders] = useState([]);
  const [recentFlashcards, setRecentFlashcards] = useState([]);
  const [recentNotes, setRecentNotes] = useState([]);
  const [stats, setStats] = useState(null);
  const [searchCatalog, setSearchCatalog] = useState(null);
  const [loading, setLoading] = useState(true);

  const handleStartStudySession = () => {
    const firstFolder = recentFolders[0];
    if (firstFolder && firstFolder.id) {
      navigate(getRouteHref('folder', { id: firstFolder.id }));
      return;
    }
    navigate(getRouteHref('library', { create: 1 }));
  };

  useEffect(() => {
    document.title = 'StudyOS Main Dashboard';
  }, []);

  useEffect(() => {
    let active = true;

    getDashboardSummary()
      .then((summary) => {
        if (!active || !summary) return;
        setStats(summary.stats || null);
        setRecentFolders(Array.isArray(summary.recentFolders) ? summary.recentFolders : []);
        setRecentFlashcards(
          Array.isArray(summary.recentFlashcards) ? summary.recentFlashcards : []
        );
        setRecentNotes(Array.isArray(summary.recentNotes) ? summary.recentNotes : []);
        setSearchCatalog(summary.searchCatalog || null);
      })
      .catch((err) => {
        console.error('StudyOS Dashboard: Error fetching dashboard summary', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const headerLeft = (
    <div className="flex items-center gap-2">
      <span className="material-symbols-outlined text-primary text-[28px] filled">school</span>
      <span className="font-headline-md text-headline-md font-bold tracking-tight text-primary">
        StudyOS
      </span>
    </div>
  );

  const firstFolder = recentFolders[0];
  const needsPractice = stats?.flashcardsNeedsPractice ?? 0;

  return (
    <AppShell
      activePage="dashboard"
      primaryAction={{ label: 'New Study Session', onClick: handleStartStudySession }}
      headerLeftContent={headerLeft}
      headerRightActions={
        <DashboardHeaderActions searchCatalog={searchCatalog} stats={stats} />
      }
    >
      <div className="lg:grid lg:grid-cols-12 lg:gap-7 items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-7">
          {/* Medium-sized Hero Banner keeping Start New Chat prominent */}
          <section className="relative bg-surface-container-high/90 rounded-2xl p-6 sm:p-7 overflow-hidden border border-outline-variant/30 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-6 group">
            <div className="absolute -top-24 -right-24 w-80 h-80 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all duration-700 pointer-events-none" />

            <div className="relative z-10 min-w-0 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
                <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                <span>
                  {stats?.streakDays > 0
                    ? `${stats.streakDays}-Day Study Streak`
                    : 'AI Workspace Active'}
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-[30px] font-bold text-on-surface tracking-tight leading-snug">
                Ready to dive back in{user?.name ? `, ${user.name}` : ''}?
              </h1>

              <p className="text-sm sm:text-[15px] text-on-surface-variant max-w-xl leading-relaxed">
                {firstFolder?.name
                  ? `Continue "${firstFolder.name}"${needsPractice > 0 ? ` or practice ${needsPractice} flagged flashcards` : ' or turn your notes into active recall'}.`
                  : 'Create a subject folder, write Smart Notes, and study with AI-generated flashcards.'}
              </p>
            </div>

            <div className="relative z-10 flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleStartStudySession}
                className="relative bg-primary text-on-primary font-label-md text-sm px-6 py-3.5 rounded-xl flex items-center gap-2.5 hover:bg-primary-container hover:text-on-primary-container transition-all shadow-[0_0_20px_rgba(46,91,255,0.3)] hover:shadow-[0_0_28px_rgba(46,91,255,0.5)] active:scale-95 group/btn cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] transition-transform group-hover/btn:rotate-12">
                  chat
                </span>
                <span>Start New Chat</span>
                <div className="ai-shimmer-border" />
              </button>
            </div>
          </section>

          {/* Interactive Quick Actions Strip */}
          <section aria-label="Quick actions" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <AppLink
              to="library"
              query={{ create: 1 }}
              className="bg-surface-container-low/75 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/45 rounded-xl p-3.5 flex items-center gap-3 transition-all hover:-translate-y-0.5 group no-underline"
            >
              <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <span className="material-symbols-outlined text-[18px]">create_new_folder</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface truncate">New Folder</p>
                <p className="text-[11px] text-on-surface-variant truncate">Add subject</p>
              </div>
            </AppLink>

            <AppLink
              to="notes"
              className="bg-surface-container-low/75 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/45 rounded-xl p-3.5 flex items-center gap-3 transition-all hover:-translate-y-0.5 group no-underline"
            >
              <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <span className="material-symbols-outlined text-[18px]">edit_note</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface truncate">Smart Notes</p>
                <p className="text-[11px] text-on-surface-variant truncate">Open editor</p>
              </div>
            </AppLink>

            <AppLink
              to="flashcards"
              className="bg-surface-container-low/75 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/45 rounded-xl p-3.5 flex items-center gap-3 transition-all hover:-translate-y-0.5 group no-underline"
            >
              <div className="w-9 h-9 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <span className="material-symbols-outlined text-[18px]">style</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface truncate">Flashcards</p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {stats?.decksCount ?? 0} {stats?.decksCount === 1 ? 'deck' : 'decks'}
                </p>
              </div>
            </AppLink>

            <AppLink
              to="library"
              className="bg-surface-container-low/75 hover:bg-surface-container-high border border-outline-variant/30 hover:border-primary/45 rounded-xl p-3.5 flex items-center gap-3 transition-all hover:-translate-y-0.5 group no-underline"
            >
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <span className="material-symbols-outlined text-[18px]">library_books</span>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface truncate">Library</p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {stats?.foldersCount ?? 0} {stats?.foldersCount === 1 ? 'folder' : 'folders'}
                </p>
              </div>
            </AppLink>
          </section>

          <LatestFoldersSection folders={recentFolders} loading={loading} />
          <RecentFlashcardsSection decks={recentFlashcards} loading={loading} />
        </div>

        {/* Right Column */}
        <div className="lg:col-span-4 space-y-6 mt-8 lg:mt-0">
          <ActivityOverviewCard stats={stats} loading={loading} />
          <WorkspaceSummaryCard stats={stats} loading={loading} />
          <RecentNotesCard notes={recentNotes} loading={loading} />
        </div>
      </div>
    </AppShell>
  );
}
