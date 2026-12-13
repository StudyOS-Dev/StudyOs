import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LayoutDashboard, Library, LogOut, Layers, FileText } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getInitials } from '../../utils/formatters';
import AppLink from '../routing/AppLink';

export default function HeaderUserProfile({ compact = false }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      console.error('Logout error:', err);
      setLoggingOut(false);
    }
  };

  if (!user) return null;

  const displayName = user.name || user.username || 'Student';
  const usernameText = user.username ? `@${user.username}` : displayName;
  const emailText = user.email || '';
  const initials = getInitials(user.name, user.username);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full bg-[#171f33]/90 hover:bg-[#222a3d] border border-[#434656]/45 hover:border-[#b8c3ff]/45 transition-all cursor-pointer max-w-[260px]"
      >
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={displayName}
            className="w-8 h-8 rounded-full object-cover border border-[#2e5bff]/40 shrink-0"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[#2e5bff]/25 border border-[#b8c3ff]/40 flex items-center justify-center text-xs font-bold text-[#b8c3ff] shrink-0">
            {initials}
          </div>
        )}

        {!compact && (
          <div className="hidden sm:flex flex-col items-start min-w-0 text-left leading-tight">
            <span className="text-xs font-semibold text-[#dae2fd] truncate max-w-[140px]">
              {usernameText}
            </span>
            {emailText && (
              <span className="text-[10px] text-[#8e90a2] truncate max-w-[150px]">
                {emailText}
              </span>
            )}
          </div>
        )}

        <ChevronDown
          className={`w-3.5 h-3.5 text-[#8e90a2] transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 rounded-2xl bg-[#171f33]/95 backdrop-blur-xl border border-[#434656]/50 shadow-2xl py-2 z-50 text-xs"
        >
          <div className="px-4 py-2.5 border-b border-[#434656]/30 flex items-center gap-3">
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={displayName}
                className="w-9 h-9 rounded-full object-cover border border-[#2e5bff]/40 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#2e5bff]/25 border border-[#b8c3ff]/40 flex items-center justify-center text-xs font-bold text-[#b8c3ff] shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#dae2fd] truncate">{displayName}</p>
              <p className="text-[11px] text-[#b8c3ff] truncate">{usernameText}</p>
              {emailText && (
                <p className="text-[11px] text-[#8e90a2] truncate">{emailText}</p>
              )}
            </div>
          </div>

          <div className="py-1">
            <AppLink
              to="dashboard"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors"
            >
              <LayoutDashboard className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Dashboard</span>
            </AppLink>
            <AppLink
              to="library"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors"
            >
              <Library className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Library</span>
            </AppLink>
            <AppLink
              to="flashcards"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors"
            >
              <Layers className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Flashcards</span>
            </AppLink>
            <AppLink
              to="notes"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 px-4 py-2 text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/60 transition-colors"
            >
              <FileText className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
              <span>Smart Notes</span>
            </AppLink>
          </div>

          <div className="pt-1 border-t border-[#434656]/30">
            <button
              type="button"
              role="menuitem"
              disabled={loggingOut}
              onClick={handleLogout}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-[#ffb4ab] hover:bg-[#93000a]/25 transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
