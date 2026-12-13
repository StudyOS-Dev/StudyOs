import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/layout/AppShell';
import LatestFoldersSection from '../components/dashboard/LatestFoldersSection';
import RecentChatsSection from '../components/dashboard/RecentChatsSection';
import ActivityOverviewCard from '../components/dashboard/ActivityOverviewCard';
import WorkspaceSummaryCard from '../components/dashboard/WorkspaceSummaryCard';
import { getRouteHref } from '../config/routes';
import { listFolders } from '../services/foldersService';
import { getDashboardSummary } from '../services/dashboardService';
import { useAuth } from '../hooks/useAuth';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [folders, setFolders] = useState([]);
  const [recentChats, setRecentChats] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const handleStartStudySession = () => {
    const firstFolder = folders[0];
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

    Promise.all([
      listFolders().catch((err) => {
        console.error('StudyOS Dashboard: Error fetching folders', err);
        return [];
      }),
      getDashboardSummary().catch((err) => {
        console.error('StudyOS Dashboard: Error fetching summary', err);
        return null;
      }),
    ])
      .then(([list, summary]) => {
        if (!active) return;
        const latest = [...list]
          .sort(
            (a, b) =>
              new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
          )
          .slice(0, 4);
        setFolders(latest);
        if (summary) {
          setStats(summary.stats || null);
          setRecentChats(Array.isArray(summary.recentChats) ? summary.recentChats : []);
        }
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

  // PLACEHOLDER: static legacy content, wire to real data later
  const headerRight = (
    <>
      <div className="relative hidden lg:block group">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
          search
        </span>
        <input
          className="bg-surface-container-low border border-outline-variant/40 rounded-full py-2 pl-10 pr-4 text-on-surface font-body-md text-body-md text-sm focus:ring-2 focus:ring-primary focus:outline-none focus:border-primary transition-all w-64 focus:w-80 placeholder:text-on-surface-variant/50"
          placeholder="Search knowledge base..."
          type="text"
        />
      </div>
      <button
        type="button"
        aria-label="Notifications"
        className="text-on-surface-variant hover:bg-primary/10 rounded-full p-2 transition-all focus:ring-2 focus:ring-primary focus:outline-none flex items-center justify-center relative cursor-pointer"
      >
        <span className="material-symbols-outlined">notifications</span>
        <span className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full" />
      </button>
      <button
        type="button"
        aria-label="Help"
        className="text-on-surface-variant hover:bg-primary/10 rounded-full p-2 transition-all focus:ring-2 focus:ring-primary focus:outline-none flex items-center justify-center cursor-pointer"
      >
        <span className="material-symbols-outlined">help</span>
      </button>
    </>
  );

  return (
    <AppShell
      activePage="dashboard"
      primaryAction={{ label: 'New Study Session', onClick: handleStartStudySession }}
      headerLeftContent={headerLeft}
      headerRightActions={headerRight}
    >
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 items-start">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-12">
          {/* Hero / Quick Action Area */}
          <section className="relative bg-surface-container-high rounded-2xl p-8 overflow-hidden border border-outline-variant/30 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-8 group">
            <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all duration-700 pointer-events-none" />
            <div className="relative z-10 flex-1 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary font-label-md text-label-md text-xs mb-2">
                <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                <span>AI Revision Engine Active</span>
              </div>
              <h1 className="font-display-lg text-display-lg text-on-surface">
                Ready to dive back in,
                {user?.name && <span className="block">{user.name}</span>}
              </h1>
              <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
                {folders[0]?.name
                  ? `Pick up where you left off in "${folders[0].name}", review flashcards, or organize your latest study notes.`
                  : 'Create your first subject folder, capture Smart Notes, and generate AI-powered flashcards from your study material.'}
              </p>
            </div>
            <div className="relative z-10 shrink-0">
              {/* PLACEHOLDER: static legacy content, wire to real data later */}
              <button
                type="button"
                onClick={handleStartStudySession}
                className="relative bg-primary text-on-primary font-label-md text-label-md px-8 py-4 rounded-xl flex items-center gap-3 hover:bg-primary-container hover:text-on-primary-container transition-all shadow-[0_0_20px_rgba(46,91,255,0.3)] hover:shadow-[0_0_30px_rgba(46,91,255,0.5)] active:scale-95 group/btn cursor-pointer"
              >
                <span className="material-symbols-outlined transition-transform group-hover/btn:rotate-12">
                  chat
                </span>
                <span>Start New Chat</span>
                <div className="ai-shimmer-border" />
              </button>
            </div>
          </section>

          <LatestFoldersSection folders={folders} loading={loading} />
          <RecentChatsSection recentChats={recentChats} loading={loading} />
        </div>

        {/* Right Column */}
        <div className="lg:col-span-4 space-y-6 mt-12 lg:mt-0">
          <ActivityOverviewCard stats={stats} loading={loading} />
          <WorkspaceSummaryCard stats={stats} loading={loading} />
        </div>
      </div>
    </AppShell>
  );
}
