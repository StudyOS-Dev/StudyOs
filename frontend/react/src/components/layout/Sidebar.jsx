import { useState } from 'react';
import {
  LayoutDashboard,
  Library,
  Layers,
  FileText,
  Plus,
  Settings,
  LogOut,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import AppLink from '../routing/AppLink';
import HeaderUserProfile from './HeaderUserProfile';

export default function Sidebar({ activePage = 'flashcards', onPrimaryAction, primaryActionLabel = 'New Study Session' }) {
  const { logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async (e) => {
    e.preventDefault();
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      console.error('Logout error:', err);
      setLoggingOut(false);
    }
  };

  const navLinkClass = (isActive) =>
    isActive
      ? 'bg-[#2e5bff] text-[#efefff] rounded-xl flex items-center gap-4 px-4 py-3 scale-95 relative overflow-hidden group/item transition-all duration-200 hover:scale-105 active:scale-95 shadow-[0_6px_20px_rgba(46,91,255,0.35)] text-sm font-semibold tracking-[0.02em]'
      : 'text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-xl flex items-center gap-4 px-4 py-3 scale-95 relative overflow-hidden group/item transition-all duration-200 hover:scale-105 active:scale-95 text-sm font-semibold tracking-[0.02em]';

  const navContent = (
    <div className="flex flex-col h-full p-6 space-y-4">
      {/* Brand Header matching StudyOS HTML sidebar */}
      <div className="flex items-center justify-between px-4 py-2">
        <AppLink to="dashboard" className="flex items-center gap-4 no-underline min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#2e5bff] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(46,91,255,0.35)]">
            <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold text-[#b8c3ff] leading-tight whitespace-nowrap">StudyOS</p>
            <p className="text-sm text-[#c4c5d9] whitespace-nowrap">AI Workspace</p>
          </div>
        </AppLink>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-2 rounded-xl text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/60"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary" className="flex-1 space-y-2">
        <AppLink to="dashboard" onClick={() => setMobileOpen(false)} className={navLinkClass(activePage === 'dashboard')}>
          <LayoutDashboard className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Dashboard</span>
          <span className="absolute inset-0 bg-[#b8c3ff]/10 opacity-0 group-hover/item:opacity-100 transition-opacity pointer-events-none" />
        </AppLink>

        <AppLink to="library" onClick={() => setMobileOpen(false)} className={navLinkClass(activePage === 'library')}>
          <Library className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Library</span>
          <span className="absolute inset-0 bg-[#b8c3ff]/10 opacity-0 group-hover/item:opacity-100 transition-opacity pointer-events-none" />
        </AppLink>

        <AppLink
          to="flashcards"
          onClick={() => setMobileOpen(false)}
          aria-current={activePage === 'flashcards' ? 'page' : undefined}
          className={navLinkClass(activePage === 'flashcards')}
        >
          <Layers className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Flashcards</span>
          <span className="absolute inset-0 bg-[#b8c3ff]/10 opacity-0 group-hover/item:opacity-100 transition-opacity pointer-events-none" />
        </AppLink>

        <AppLink
          to="notes"
          onClick={() => setMobileOpen(false)}
          aria-current={activePage === 'notes' ? 'page' : undefined}
          className={navLinkClass(activePage === 'notes')}
        >
          <FileText className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Smart Notes</span>
          <span className="absolute inset-0 bg-[#b8c3ff]/10 opacity-0 group-hover/item:opacity-100 transition-opacity pointer-events-none" />
        </AppLink>
      </nav>

      {/* Bottom Actions */}
      <div className="mt-auto space-y-2 pt-4 border-t border-[#434656]/30">
        {onPrimaryAction && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onPrimaryAction();
            }}
            className="w-full bg-[#2d3449]/40 hover:bg-[#2d3449] text-[#dae2fd] border border-[#434656]/50 rounded-xl px-4 py-3 flex items-center justify-center gap-2 transition-all duration-200 scale-95 hover:scale-105 active:scale-90 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#b8c3ff] shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{primaryActionLabel}</span>
          </button>
        )}

        <AppLink
          to="dashboard"
          className="text-[#c4c5d9] hover:text-[#dae2fd] hover:bg-[#2d3449]/50 rounded-xl flex items-center gap-4 px-4 py-3 scale-95 transition-all duration-200 hover:scale-105 active:scale-95 text-sm font-semibold"
        >
          <Settings className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Settings</span>
        </AppLink>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full text-[#c4c5d9] hover:text-[#ffb4ab] hover:bg-[#93000a]/20 rounded-xl flex items-center gap-4 px-4 py-3 scale-95 transition-all duration-200 hover:scale-105 active:scale-95 text-sm font-semibold cursor-pointer text-left"
        >
          <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">{loggingOut ? 'Logging out...' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 h-16 bg-[#0b1326]/85 backdrop-blur-md border-b border-[#434656]/25">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-xl text-[#c4c5d9] hover:text-white hover:bg-[#2d3449]/60"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <AppLink to="dashboard" className="font-display font-bold text-base text-[#b8c3ff]">
            StudyOS
          </AppLink>
        </div>
        <HeaderUserProfile compact />
      </div>

      {/* Desktop Fixed Sidebar (280px, smoothly expands to 320px on hover matching dashboard.html & library.html) */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-[280px] hover:w-[320px] transition-[width] duration-500 ease-out z-50 bg-[#222a3d]/70 backdrop-blur-xl text-[#b8c3ff] border-r border-[#434656]/30 shadow-2xl flex-col h-full overflow-hidden group">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#060e20]/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[85vw] bg-[#171f33] border-r border-[#434656]/40 shadow-2xl h-full z-10 flex flex-col">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
