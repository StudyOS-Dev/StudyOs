import React, { memo } from 'react';
import AppLink from '../routing/AppLink';
import ConversationItem from './ConversationItem';

/**
 * Left sidebar listing folder conversations, New Chat button, and workspace quick links.
 */
function ConversationSidebar({
  folderId,
  conversations,
  activeConversationId,
  loadingList,
  isResponding,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
}) {
  return (
    <aside className="lg:w-[320px] xl:w-[360px] shrink-0 flex flex-col max-h-[260px] lg:max-h-none lg:h-full glass-panel rounded-2xl border border-outline-variant/30 overflow-hidden shadow-2xl">
      {/* Sidebar Header */}
      <div className="p-4 pb-3 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low/40 shrink-0">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-[20px]">forum</span>
          <h2 className="font-headline-md text-sm font-semibold text-on-surface">
            Conversations
          </h2>
        </div>

        <button
          type="button"
          disabled={isResponding || loadingList}
          onClick={onNewChat}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container transition-all text-xs font-label-md font-semibold shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          title="Start a new chat in this folder"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          <span>New Chat</span>
        </button>
      </div>

      {/* Conversations List Container */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {loadingList ? (
          <div className="space-y-2 py-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-14 rounded-xl bg-surface-container-low/50 border border-outline-variant/15 animate-pulse"
              />
            ))}
          </div>
        ) : (
          conversations.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              isActive={activeConversationId === conv.id}
              onSelect={onSelectConversation}
              onRename={onRenameConversation}
              onDelete={onDeleteConversation}
            />
          ))
        )}
      </div>

      {/* Left Panel Footer: Workspace Quick Jump Links */}
      <div className="p-3 bg-surface-container-lowest/80 border-t border-outline-variant/20 flex items-center justify-between text-xs font-label-md text-on-surface-variant shrink-0">
        <AppLink
          to="folderNotes"
          query={{ id: folderId }}
          className="hover:text-primary transition-colors flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">description</span>
          <span>Notes</span>
        </AppLink>

        <span className="text-outline-variant/40">•</span>

        <AppLink
          to="folderResources"
          query={{ id: folderId }}
          className="hover:text-primary transition-colors flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">folder_shared</span>
          <span>Resources</span>
        </AppLink>

        <span className="text-outline-variant/40">•</span>

        <AppLink
          to="library"
          className="hover:text-primary transition-colors flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">arrow_back</span>
          <span>Library</span>
        </AppLink>
      </div>
    </aside>
  );
}

export default memo(ConversationSidebar);
