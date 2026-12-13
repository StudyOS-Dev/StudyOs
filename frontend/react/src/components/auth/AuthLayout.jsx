import { ArrowLeft, CheckCircle2, GraduationCap } from 'lucide-react';
import AppLink from '../routing/AppLink';

export default function AuthLayout({
  leftHeading,
  leftSubtext,
  quote,
  quoteAuthor,
  features = [],
  backTo = 'landing',
  backLabel = 'Back to homepage',
  maxWidthClass = 'md:max-w-[480px]',
  children,
}) {
  return (
    <div className="min-h-screen flex bg-[#0b1326] text-[#dae2fd]">
      {/* Left Decorative Panel (matches existing StudyOS login.html & signup.html) */}
      <aside
        className="hidden md:flex flex-1 relative flex-col justify-between p-12 overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, rgba(11,19,38,0.85) 0%, rgba(11,19,38,0.4) 100%), url('https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=1200&q=80&auto=format&fit=crop') center/cover no-repeat",
        }}
      >
        <div
          aria-hidden="true"
          className="absolute -top-[10%] -right-[10%] w-[400px] h-[400px] rounded-full bg-[#2e5bff] opacity-25 blur-[80px] pointer-events-none"
        />

        {/* Brand Logo */}
        <AppLink to="landing" className="relative z-10 inline-flex items-center gap-2.5 no-underline w-fit">
          <div className="w-8 h-8 rounded-lg bg-[#2e5bff] flex items-center justify-center">
            <GraduationCap className="w-4 h-4 text-[#efefff]" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold text-[#b8c3ff]">StudyOS</span>
        </AppLink>

        {/* Value Proposition / Quote */}
        <div className="relative z-10">
          {quote ? (
            <blockquote className="m-0">
              <p className="font-display text-2xl font-bold leading-snug text-[#dae2fd] mb-5">
                {quote}
              </p>
              <footer className="text-[13px] text-[#8e90a2]">{quoteAuthor}</footer>
            </blockquote>
          ) : (
            <>
              <h2 className="font-display text-[28px] font-extrabold text-[#dae2fd] mb-4 leading-tight tracking-tight">
                {leftHeading}
              </h2>
              <p className="text-[15px] leading-relaxed text-[#8e90a2] mb-8 max-w-[320px]">
                {leftSubtext}
              </p>
            </>
          )}

          <div className="mt-9 flex flex-col gap-3">
            {features.map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-[18px] h-[18px] text-[#b8c3ff] shrink-0" aria-hidden="true" />
                <span className="text-sm text-[#c4c5d9]">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Form Panel */}
      <main
        className={`w-full ${maxWidthClass} shrink-0 bg-[#0d1630] border-l border-[#434656]/30 flex flex-col justify-center px-6 py-8 md:px-10 md:py-12 overflow-y-auto`}
      >
        <AppLink
          to={backTo}
          className="inline-flex items-center gap-1.5 text-[13px] text-[#8e90a2] hover:text-[#c4c5d9] transition-colors mb-8 w-fit no-underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{backLabel}</span>
        </AppLink>

        {children}

        <p className="text-xs text-[#8e90a2] text-center mt-8 leading-relaxed">
          Protected with encrypted sessions &amp; MongoDB Atlas backend.
        </p>
      </main>
    </div>
  );
}
