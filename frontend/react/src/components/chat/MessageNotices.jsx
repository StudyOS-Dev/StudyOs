import React, { memo } from 'react';

/**
 * Renders contextual notices attached to an assistant message as plain text.
 */
function MessageNotices({ notices }) {
  if (!Array.isArray(notices) || notices.length === 0) return null;

  return (
    <div className="msg-notices">
      {notices.map((n, index) => (
        <div
          key={`${n?.code || 'notice'}-${index}`}
          className="text-[11px] text-on-surface-variant/75 flex items-center gap-1 mt-1"
        >
          <span aria-hidden="true">⚠</span>
          <span>{n?.message || n?.name || 'Notice'}</span>
        </div>
      ))}
    </div>
  );
}

export default memo(MessageNotices);
