import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, Loader2 } from 'lucide-react';
import AppLink from '../components/routing/AppLink';
import AuthLayout from '../components/auth/AuthLayout';
import PasswordField from '../components/auth/PasswordField';
import { getAuthProviders, login as loginRequest } from '../services/authService';
import { getRouteHref } from '../config/routes';
import { useAuth } from '../hooks/useAuth';

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading, setUser } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(true);

  useEffect(() => {
    document.title = 'Log In — StudyOS';
  }, []);

  // Redirect if already logged in via active server session
  useEffect(() => {
    if (!authLoading && user) {
      navigate(getRouteHref('dashboard'), { replace: true });
    }
  }, [authLoading, user, navigate]);

  // Handle query banners (email verification, password reset, OAuth failure)
  useEffect(() => {
    if (searchParams.get('verified') === '1') {
      setNotice('Your email is verified! You can now log in.');
    } else if (searchParams.get('reset') === 'success') {
      setNotice('Your password has been reset. You can now log in with your new password.');
    }
    if (searchParams.get('error') === 'oauth') {
      setError(
        'Google sign-in could not be completed. Please try again or log in with your email and password.'
      );
    }
  }, [searchParams]);

  // Check whether Google OAuth is configured on backend
  useEffect(() => {
    let mounted = true;
    getAuthProviders()
      .then((data) => {
        if (mounted && data && data.google === false) {
          setGoogleEnabled(false);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setUnverifiedEmail('');
    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !password) {
      setError('Email/username and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await loginRequest(cleanIdentifier, password);
      localStorage.setItem('currentUser', JSON.stringify(data.user));
      setUser(data.user);
      navigate(getRouteHref('dashboard'));
    } catch (err) {
      if (err.status === 403 && err.data && err.data.code === 'EMAIL_NOT_VERIFIED') {
        const targetEmail = err.data.email || cleanIdentifier;
        setUnverifiedEmail(targetEmail);
        setError(err.message || 'Please verify your email address before logging in.');
        setTimeout(() => {
          navigate(getRouteHref('verifyEmail', { email: targetEmail }));
        }, 900);
        return;
      }
      setError(
        err.message || 'Incorrect email/username or password. Please try again.'
      );
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      quote='"The secret to getting ahead is getting started."'
      quoteAuthor="— Mark Twain"
      features={[
        'All your study material in one place',
        'Flashcards, notes, and AI study chat built in',
        'Track your progress and build streaks',
      ]}
      maxWidthClass="md:max-w-[480px]"
    >
      <div className="mb-8">
        <h1 className="font-display text-[28px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
          Welcome back
        </h1>
        <p className="text-[15px] text-[#8e90a2]">
          Log in to your StudyOS account to continue.
        </p>
      </div>

      {notice && (
        <p
          role="status"
          className="text-[13px] text-[#a7f3d0] bg-[#10b981]/12 border border-[#34d399]/30 rounded-lg px-3.5 py-2.5 mb-4"
        >
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-[18px]">
          <label
            htmlFor="login-identifier"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Email or Username
          </label>
          <input
            id="login-identifier"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Enter your email or username"
            autoComplete="username"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
          />
        </div>

        <div className="mb-2">
          <div className="flex justify-between items-center mb-2">
            <label
              htmlFor="login-password"
              className="text-[13px] font-semibold text-[#c4c5d9] tracking-wide"
            >
              Password
            </label>
            <AppLink
              to="forgotPassword"
              className="text-[13px] text-[#b8c3ff] hover:text-[#dde1ff] transition-colors no-underline"
            >
              Forgot password?
            </AppLink>
          </div>
          <PasswordField
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 text-[13px] text-[#ffb4ab] bg-[#93000a]/15 border border-[#ffb4ab]/25 rounded-lg px-3.5 py-2.5 space-y-1.5"
          >
            <p>{error}</p>
            {unverifiedEmail && (
              <AppLink
                to="verifyEmail"
                query={{ email: unverifiedEmail }}
                className="inline-block text-xs font-semibold text-[#b8c3ff] hover:text-[#dde1ff] underline"
              >
                Enter your 6-digit verification code →
              </AppLink>
            )}
          </div>
        )}

        <div className="mt-4">
          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
                <span>Logging in...</span>
              </>
            ) : (
              <>
                <span>Log In</span>
                <LogIn className="w-[18px] h-[18px]" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {googleEnabled && (
        <div>
          <div className="flex items-center gap-3.5 my-5">
            <div className="flex-1 h-px bg-[#434656]/50" />
            <span className="text-xs text-[#8e90a2]">or</span>
            <div className="flex-1 h-px bg-[#434656]/50" />
          </div>

          <a
            href="/api/auth/google"
            className="w-full bg-[#171f33] hover:bg-[#222a3d] text-[#dae2fd] text-sm font-semibold py-3 px-4 rounded-[10px] border border-[#b8c3ff]/20 hover:border-[#b8c3ff]/45 transition-all flex items-center justify-center gap-2.5 no-underline"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.3A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.58.38-2.3V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
              />
            </svg>
            <span>Continue with Google</span>
          </a>
        </div>
      )}

      <div className="flex items-center gap-3.5 my-7">
        <div className="flex-1 h-px bg-[#434656]/50" />
        <span className="text-xs text-[#8e90a2]">Don&apos;t have an account?</span>
        <div className="flex-1 h-px bg-[#434656]/50" />
      </div>

      <div className="text-center">
        <AppLink
          to="signup"
          className="text-sm text-[#b8c3ff] hover:text-[#dde1ff] font-semibold no-underline transition-colors"
        >
          Create a free account →
        </AppLink>
      </div>
    </AuthLayout>
  );
}
