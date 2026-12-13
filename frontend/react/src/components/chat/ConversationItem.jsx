import React, { memo } from 'react';
import { timeAgo } from '../../utils/formatters';

/**
 * Single conversation row in the left sidebar.
 * Memoized to avoid unnecessary re-renders during active SSE streaming.
 */
function ConversationItem({
  conversation,
  isActive,
  onSelect,
  onRename,
  onDelete,
}) {
  const msgCount =
    typeof conversation.messageCount === 'number'
      ? conversation.messageCount
      : Array.isArray(conversation.messages)
      ? conversation.messages.length
      : 0;
  const attCount = Array.isArray(conversation.attachments)
    ? conversation.attachments.length
    : 0;

  const containerClasses = isActive
    ? 'bg-primary-container/20 border-primary-container/50 shadow-sm'
    : 'bg-surface-container-low/40 border-outline-variant/20 hover:border-outline-variant/50 hover:bg-surface-variant/30';

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(conversation.id);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-current={isActive ? 'true' : undefined}
      onClick={() => onSelect(conversation.id)}
      onKeyDown={handleKeyDown}
      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${containerClasses}`}
    >
      <div className="min-w-0 flex-1 pr-2">
        <div className="flex items-center gap-1.5 mb-1">
          <span
            className={`material-symbols-outlined text-[15px] ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`}
          >
            chat
          </span>
          <h4 className="font-headline-md text-xs font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
            {conversation.title || 'New Chat'}
          </h4>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-code-sm text-on-surface-variant/60">
          <span>{timeAgo(conversation.updatedAt)}</span>
          <span>•</span>
          <span>
            {msgCount} msg{msgCount !== 1 ? 's' : ''}
          </span>
          {attCount > 0 && (
            <>
              <span>•</span>
              <span className="text-primary font-medium flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[11px]">attachment</span>
                <span>{attCount}</span>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRename(conversation.id);
          }}
          className="p-1 text-on-surface-variant/50 hover:text-primary hover:bg-primary-container/20 rounded-md transition-colors"
          title="Rename conversation"
          aria-label={`Rename ${conversation.title || 'New Chat'}`}
        >
          <span className="material-symbols-outlined text-[15px]">edit</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(conversation.id);
          }}
          className="p-1 text-on-surface-variant/50 hover:text-error hover:bg-error-container/20 rounded-md transition-colors"
          title="Delete conversation"
          aria-label={`Delete ${conversation.title || 'New Chat'}`}
        >
          <span className="material-symbols-outlined text-[15px]">close</span>
        </button>
      </div>
    </div>
  );
}

export default memo(ConversationItem);
