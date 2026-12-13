import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getRouteHref } from '../../config/routes';
import AppLink from '../routing/AppLink';

/**
 * Interactive Dashboard header controls:
 * - Live Knowledge Base search across folders, flashcards, notes, and AI chats
 * - Real Notifications popover showing cards needing revision & recent study counts
 * - Quick StudyOS guide & keyboard shortcuts popover
 */
export default function DashboardHeaderActions({ searchCatalog, stats }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activePopover, setActivePopover] = useState(null); // 'notifications' | 'help' | null
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setSearchFocused(false);
        setActivePopover(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setActivePopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !searchCatalog) return [];

    const items = [];

    for (const f of searchCatalog.folders || []) {
      if ((f.name || '').toLowerCase().includes(q)) {
        items.push({
          key: `folder-${f.id}`,
          type: 'Folder',
          icon: 'folder_open',
          title: f.name,
          subtitle: `${f.itemCount || 0} items`,
          href: getRouteHref('folder', { id: f.id }),
        });
      }
    }

    for (const d of searchCatalog.flashcards || []) {
      const hay = `${d.title || ''} ${d.subject || ''} ${d.folderName || ''}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          key: `deck-${d.id}`,
          type: 'Flashcards',
          icon: 'style',
          title: d.title,
          subtitle: `${d.cardCount || 0} cards • ${d.subject || 'General'}`,
          href: `/flashcards/study/${encodeURIComponent(d.id)}`,
        });
      }
    }

    for (const n of searchCatalog.notes || []) {
      const hay = `${n.title || ''} ${n.preview || ''} ${n.folderName || ''}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          key: `note-${n.id}`,
          type: 'Note',
          icon: 'description',
          title: n.title || 'Untitled Note',
          subtitle: n.folderName || 'Unfiled Note',
          href: getRouteHref(
            'notes',
            n.folderId ? { id: n.id, folderId: n.folderId } : { id: n.id }
          ),
        });
      }
    }

    for (const c of searchCatalog.chats || []) {
      const hay = `${c.title || ''} ${c.preview || ''} ${c.folderName || ''}`.toLowerCase();
      if (hay.includes(q)) {
        items.push({
          key: `chat-${c.id}`,
          type: 'AI Chat',
          icon: 'smart_toy',
          title: c.title,
          subtitle: c.folderName || 'Folder Chat',
          href: c.folderId
            ? getRouteHref('folder', { id: c.folderId, conv: c.id })
            : getRouteHref('library'),
        });
      }
    }

    return items.slice(0, 8);
  }, [query, searchCatalog]);

  const showDropdown = searchFocused && query.trim().length > 0;
  const needsPractice = stats?.flashcardsNeedsPractice ?? 0;

  return (
    <div ref={containerRef} className="flex items-center gap-3 relative">
      {/* Live Knowledge Base Search */}
      <div className="relative hidden md:block">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">
          search
        </span>
        <input
          value={query}
          onFocus={() => {
            setSearchFocused(true);
            setActivePopover(null);
          }}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && searchResults.length > 0) {
              setSearchFocused(false);
              navigate(searchResults[0].href);
            }
          }}
          className="bg-surface-container-low border border-outline-variant/40 rounded-full py-2 pl-10 pr-4 text-on-surface font-body-md text-sm focus:ring-2 focus:ring-primary focus:outline-none focus:border-primary transition-all w-56 lg:w-64 focus:w-72 lg:focus:w-80 placeholder:text-on-surface-variant/50"
          placeholder="Search folders, notes, flashcards..."
          aria-label="Search knowledge base"
          type="search"
        />

        {showDropdown && (
          <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-[#171f33]/98 backdrop-blur-xl border border-[#434656]/55 shadow-2xl py-2 z-50">
            {searchResults.length === 0 ? (
              <p className="px-4 py-3 text-xs text-on-surface-variant">
                No folders, notes, flashcards, or chats match &quot;{query.trim()}&quot;.
              </p>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/15">
                {searchResults.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      setQuery('');
                      navigate(item.href);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-surface-variant/50 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-primary text-[19px] shrink-0">
                      {item.icon}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-primary/15 text-primary shrink-0">
                      {item.type}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Notifications Popover */}
      <div className="relative">
        <button
          type="button"
          aria-label="Study Notifications"
          aria-expanded={activePopover === 'notifications'}
          onClick={() =>
            setActivePopover((prev) => (prev === 'notifications' ? null : 'notifications'))
          }
          className="text-on-surface-variant hover:bg-primary/10 hover:text-primary rounded-full p-2 transition-all focus:ring-2 focus:ring-primary focus:outline-none flex items-center justify-center relative cursor-pointer"
        >
          <span className="material-symbols-outlined">notifications</span>
          {needsPractice > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-amber-400 rounded-full shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
          )}
        </button>

        {activePopover === 'notifications' && (
          <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#171f33]/98 backdrop-blur-xl border border-[#434656]/55 shadow-2xl p-4 z-50 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-outline-variant/25 pb-2">
              <span className="font-display font-bold text-on-surface text-sm">
                Study Reminders
              </span>
              <span className="text-[11px] text-primary font-code-sm">Live</span>
            </div>

            {needsPractice > 0 ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-3 space-y-2">
                <p className="text-on-surface leading-relaxed">
                  You have <strong className="text-amber-300">{needsPractice}</strong>{' '}
                  {needsPractice === 1 ? 'flashcard' : 'flashcards'} marked for more practice.
                </p>
                <AppLink
                  to="flashcards"
                  onClick={() => setActivePopover(null)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:underline no-underline"
                >
                  <span>Review Flashcards →</span>
                </AppLink>
              </div>
            ) : (
              <p className="text-on-surface-variant leading-relaxed">
                All caught up! None of your flashcards are currently marked for extra practice.
              </p>
            )}

            <div className="pt-1 border-t border-outline-variant/20 text-[11px] text-on-surface-variant flex justify-between">
              <span>{stats?.foldersCount ?? 0} folders</span>
              <span>{stats?.notesCount ?? 0} notes</span>
              <span>{stats?.decksCount ?? 0} decks</span>
            </div>
          </div>
        )}
      </div>

      {/* Help / Shortcuts Popover */}
      <div className="relative">
        <button
          type="button"
          aria-label="StudyOS Shortcuts & Help"
          aria-expanded={activePopover === 'help'}
          onClick={() => setActivePopover((prev) => (prev === 'help' ? null : 'help'))}
          className="text-on-surface-variant hover:bg-primary/10 hover:text-primary rounded-full p-2 transition-all focus:ring-2 focus:ring-primary focus:outline-none flex items-center justify-center cursor-pointer"
        >
          <span className="material-symbols-outlined">help</span>
        </button>

        {activePopover === 'help' && (
          <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#171f33]/98 backdrop-blur-xl border border-[#434656]/55 shadow-2xl p-4 z-50 space-y-2.5 text-xs">
            <p className="font-display font-bold text-on-surface text-sm border-b border-outline-variant/25 pb-2">
              Quick Tips & Shortcuts
            </p>
            <div className="space-y-1.5 text-on-surface-variant">
              <p>
                <strong className="text-on-surface">AI Flashcards:</strong> Ask{' '}
                <em>&quot;Create 15 flashcards&quot;</em> inside any folder AI Chat.
              </p>
              <p>
                <strong className="text-on-surface">Study Mode:</strong> Press{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-surface-variant text-on-surface font-mono">
                  Space
                </kbd>{' '}
                to flip cards,{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-surface-variant text-on-surface font-mono">
                  ←
                </kbd>{' '}
                /{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-surface-variant text-on-surface font-mono">
                  →
                </kbd>{' '}
                to navigate.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
