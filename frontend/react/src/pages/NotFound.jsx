import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, Home, LayoutDashboard, LogIn } from 'lucide-react';
import AppLink from '../components/routing/AppLink';
import { useAuth } from '../hooks/useAuth';

export default function NotFound() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  useEffect(() => {
    document.title = '404 — Page Not Found | StudyOS';
  }, []);

  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center px-6 py-16 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 right-1/4 w-[460px] h-[460px] rounded-full bg-[#2e5bff]/12 blur-[120px]" />
        <div className="absolute bottom-0 left-1/4 w-[380px] h-[380px] rounded-full bg-[#8b5cf6]/10 blur-[120px]" />
      </div>

      <main className="relative z-10 max-w-lg w-full bg-[#171f33]/85 backdrop-blur-xl border border-[#434656]/40 rounded-3xl p-8 sm:p-10 shadow-2xl text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#2e5bff]/15 border border-[#2e5bff]/35 text-[#b8c3ff] text-xs font-semibold tracking-wide">
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>404 — Not Found</span>
        </div>

        <div className="space-y-2.5">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#dae2fd] tracking-tight">
            Page not found
          </h1>
          <p className="text-sm sm:text-base text-[#c4c5d9] leading-relaxed">
            The StudyOS page or link you followed doesn&apos;t exist or may have moved.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!loading && user ? (
            <AppLink
              to="dashboard"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2e5bff] hover:bg-[#3d6bff] text-[#efefff] text-sm font-semibold shadow-[0_10px_25px_-6px_rgba(46,91,255,0.55)] transition-all no-underline"
            >
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              <span>Go to Dashboard</span>
            </AppLink>
          ) : (
            <>
              <a
                href="/index.html"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2e5bff] hover:bg-[#3d6bff] text-[#efefff] text-sm font-semibold shadow-[0_10px_25px_-6px_rgba(46,91,255,0.55)] transition-all no-underline"
              >
                <Home className="w-4 h-4" aria-hidden="true" />
                <span>Go Home</span>
              </a>
              <AppLink
                to="login"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#222a3d] hover:bg-[#2d3449] border border-[#434656]/50 text-[#dae2fd] text-sm font-semibold transition-all no-underline"
              >
                <LogIn className="w-4 h-4 text-[#b8c3ff]" aria-hidden="true" />
                <span>Log In</span>
              </AppLink>
            </>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#131b2e] hover:bg-[#222a3d] border border-[#434656]/40 text-[#c4c5d9] hover:text-[#dae2fd] text-sm font-semibold transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Go Back</span>
          </button>
        </div>
      </main>
    </div>
  );
}
