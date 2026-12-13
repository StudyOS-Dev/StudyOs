import React, { memo } from 'react';

/**
 * Displays a user-friendly AI error banner with an explicit Retry action.
 */
function ErrorRetryBanner({ message, onRetry }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 p-3 text-xs text-error bg-error-container/20 rounded-xl border border-error/40 my-1 self-start max-w-[85%]"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 px-2.5 py-1 rounded-lg bg-error/20 hover:bg-error/30 text-on-error-container font-semibold cursor-pointer transition-colors"
      >
        Retry
      </button>
    </div>
  );
}

export default memo(ErrorRetryBanner);
