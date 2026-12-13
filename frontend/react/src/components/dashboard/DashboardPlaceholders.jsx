// PLACEHOLDER: static legacy content, wire to real data later
const STATIC_RECENT_CHATS = [
  {
    id: 'chat-sn1-sn2',
    title: 'Explaining SN1 vs SN2 Reactions',
    preview: '"The key difference lies in the number of steps. SN1 is a two-step process where..."',
    time: '2 hrs ago',
    unread: true,
    activeBadge: true,
  },
  {
    id: 'chat-krebs',
    title: 'Reviewing Krebs Cycle Steps',
    preview: '"Let\'s break down the citric acid cycle. It begins with the condensation of acetyl-CoA..."',
    time: 'Yesterday',
    unread: false,
    activeBadge: false,
  },
  {
    id: 'chat-calculus',
    title: 'Flashcards Deck: Vector Calculus',
    preview: '"Generated 15 active-recall cards covering line integrals, curl, and divergence theorems."',
    time: 'Mon, 10:45 AM',
    unread: false,
    activeBadge: false,
  },
];

// PLACEHOLDER: static legacy content, wire to real data later
export function RecentChatsSection() {
  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">history</span>
          <span>Recent Chats</span>
        </h2>
      </div>

      <div className="space-y-3">
        {STATIC_RECENT_CHATS.map((item) => (
          <div
            key={item.id}
            className="bg-surface-container/50 border border-outline-variant/20 rounded-xl p-4 flex items-center gap-5 hover:bg-surface-container-high hover:border-outline-variant/50 transition-all cursor-pointer group"
          >
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                item.activeBadge
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-surface-variant text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">smart_toy</span>
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-label-md text-label-md text-on-surface truncate mb-0.5 group-hover:text-primary transition-colors">
                {item.title}
              </h4>
              <p className="font-body-md text-body-md text-on-surface-variant text-sm truncate">
                {item.preview}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <span className="font-code-sm text-code-sm text-on-surface-variant/70 block">
                {item.time}
              </span>
              {item.unread && (
                <span className="inline-block w-2 h-2 rounded-full bg-primary mt-1" />
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// PLACEHOLDER: static legacy content, wire to real data later
export function ActivityOverviewCard() {
  return (
    <div className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-6">
      <h3 className="font-headline-md text-headline-md text-on-surface mb-6">
        Activity Overview
      </h3>
      <div className="space-y-6">
        <div className="flex items-center justify-between pb-6 border-b border-outline-variant/20">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">description</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface">Notes Created</span>
          </div>
          <span className="font-headline-md text-headline-md text-on-surface font-bold">17</span>
        </div>

        <div className="flex items-center justify-between pb-6 border-b border-outline-variant/20">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">style</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface">
              Flashcards Reviewed
            </span>
          </div>
          <span className="font-headline-md text-headline-md text-on-surface font-bold">42</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-orange-500/10 text-orange-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">local_fire_department</span>
            </div>
            <span className="font-body-md text-body-md text-on-surface">Current Streak</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="font-headline-md text-headline-md text-on-surface font-bold">15</span>
            <span className="font-label-md text-label-md text-on-surface-variant">days</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// PLACEHOLDER: static legacy content, wire to real data later
export function KnowledgeGraphCard() {
  return (
    <div className="bg-surface-container-low/60 backdrop-blur-md border border-outline-variant/30 rounded-xl p-8 flex flex-col items-center justify-center min-h-[280px] relative overflow-hidden group cursor-pointer hover:border-primary/50 transition-colors">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-primary/5 opacity-50" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-primary/20 rounded-full blur-3xl group-hover:bg-primary/30 transition-colors" />
      <div className="relative z-10 flex flex-col items-center text-center">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant mb-4 group-hover:text-primary transition-colors">
          psychology
        </span>
        <h3 className="font-label-md text-label-md text-on-surface tracking-widest uppercase mb-2">
          Knowledge Graph
        </h3>
        <p className="font-body-md text-body-md text-on-surface-variant text-sm">
          Connecting concepts...
        </p>
      </div>
    </div>
  );
}
