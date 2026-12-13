import React, { memo, useMemo } from 'react';

/**
 * Deduplicates citations by sourceType:sourceId (or name) and renders plain-text source pills.
 */
function SourcesFooter({ citations }) {
  const uniqueNames = useMemo(() => {
    if (!Array.isArray(citations) || citations.length === 0) return [];
    const names = [];
    const seen = new Set();
    for (const c of citations) {
      const name = c?.name || 'Source';
      const key = `${c?.sourceType || ''}:${c?.sourceId || name}`;
      if (!seen.has(key)) {
        seen.add(key);
        names.push(name);
      }
    }
    return names;
  }, [citations]);

  if (uniqueNames.length === 0) return null;

  return (
    <div className="mt-2 pt-2 border-t border-outline-variant/20 flex items-center flex-wrap gap-1.5 text-[10px] text-on-surface-variant/80">
      <span className="font-semibold uppercase tracking-wider text-on-surface-variant/60">
        Sources:
      </span>
      {uniqueNames.map((name, idx) => (
        <span
          key={`${name}-${idx}`}
          className="px-1.5 py-0.5 rounded bg-surface-container-highest/70 text-on-surface-variant border border-outline-variant/30"
        >
          {name}
        </span>
      ))}
    </div>
  );
}

export default memo(SourcesFooter);
