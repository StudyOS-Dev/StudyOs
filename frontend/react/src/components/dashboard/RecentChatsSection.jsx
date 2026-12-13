import AppLink from '../routing/AppLink';
import { timeAgo } from '../../utils/formatters';

/**
 * Displays the user's real most recent AI study conversations from MongoDB.
 */
export default function RecentChatsSection({ recentChats = [], loading = false }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-headline-md text-headline-md text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">history</span>
          <span>Recent Chats</span>
        </h2>
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Loading recent chats">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-surface-container/50 border border-outline-variant/20 rounded-xl p-4 h-20 animate-pulse"
            />
          ))}
        </div>
      ) : recentChats.length === 0 ? (
        <div className="bg-surface-container/50 border border-outline-variant/20 rounded-xl p-6 text-center space-y-2">
          <p className="font-body-md text-sm text-on-surface-variant">
            No study chats yet. Open any subject folder to start chatting with your notes and files.
          </p>
          <AppLink
            to="library"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline no-underline"
          >
            <span>Open Library</span>
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </AppLink>
        </div>
      ) : (
        <div className="space-y-3">
          {recentChats.map((item, idx) => (
            <AppLink
              key={item.id}
              to={item.folderId ? 'folder' : 'library'}
              query={item.folderId ? { id: item.folderId, conv: item.id } : undefined}
              className="bg-surface-container/50 border border-outline-variant/20 rounded-xl p-4 flex items-center gap-5 hover:bg-surface-container-high hover:border-outline-variant/50 transition-all cursor-pointer group no-underline"
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  idx === 0
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-surface-variant text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">smart_toy</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <h4 className="font-label-md text-label-md text-on-surface truncate group-hover:text-primary transition-colors">
                    {item.title}
                  </h4>
                  {item.folderName && (
                    <span className="hidden sm:inline-block shrink-0 px-2 py-0.5 rounded-md bg-surface-variant/60 text-[10px] font-medium text-on-surface-variant">
                      {item.folderName}
                    </span>
                  )}
                </div>
                <p className="font-body-md text-body-md text-on-surface-variant text-sm truncate">
                  {item.preview}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="font-code-sm text-code-sm text-on-surface-variant/70 block">
                  {timeAgo(item.updatedAt)}
                </span>
                <span className="text-[11px] text-on-surface-variant/55">
                  {item.messageCount || 0} {item.messageCount === 1 ? 'msg' : 'msgs'}
                </span>
              </div>
            </AppLink>
          ))}
        </div>
      )}
    </section>
  );
}
