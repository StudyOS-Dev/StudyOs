import { GraduationCap } from 'lucide-react';
import HeaderUserProfile from './HeaderUserProfile';

export default function AppHeader({ leftContent, rightActions }) {
  return (
    <header className="hidden lg:flex fixed top-0 right-0 left-[280px] h-16 z-30 bg-[#0b1326]/80 backdrop-blur-md border-b border-[#434656]/20 items-center justify-between px-8">
      <div className="flex items-center gap-3 min-w-0">
        {leftContent || (
          <div className="flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-[#b8c3ff]" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-[#b8c3ff]">
              StudyOS
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 shrink-0">
        {rightActions}
        <HeaderUserProfile />
      </div>
    </header>
  );
}
