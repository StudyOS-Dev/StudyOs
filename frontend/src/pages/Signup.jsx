import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Zap, Loader2 } from 'lucide-react';
import AuthLayout from '../components/auth/AuthLayout';
import PasswordField from '../components/auth/PasswordField';
import { getAuthProviders, signup as signupRequest } from '../services/authService';
import { useAuth } from '../hooks/useAuth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;

export default function Signup() {
  const { user, loading: authLoading, setUser } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(true);

  useEffect(() => {
    document.title = 'Create Account — StudyOS';
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      window.location.replace('/dashboard.html');
    }
  }, [authLoading, user]);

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

  const strengthScore = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z\d\s]/.test(password)) score++;
    return score;
  }, [password]);

  const strengthColor =
    strengthScore <= 1 ? 'bg-[#ffb4ab]' : strengthScore <= 2 ? 'bg-[#febc2e]' : 'bg-[#34d399]';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !cleanUsername || !password || !confirmPassword) {
      setError('All fields are required.');
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      setError('Username must be 3–20 characters using only letters, numbers, or underscores.');
      return;
    }
    if (!PASSWORD_REGEX.test(password)) {
      setError(
        'Password must be at least 8 characters with uppercase, lowercase, a number, and a special character.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setStatusLabel('Creating account...');
    try {
      const data = await signupRequest({
        name: cleanName,
        email: cleanEmail,
        username: cleanUsername,
        password,
        confirmPassword,
      });

      if (data.needsVerification) {
        const targetEmail = data.email || cleanEmail;
        setStatusLabel('Code sent! Redirecting...');
        window.location.href = `/verify-email.html?email=${encodeURIComponent(targetEmail)}&sent=1`;
        return;
      }

      if (data.user) {
        localStorage.setItem('currentUser', JSON.stringify(data.user));
        setUser(data.user);
      }
      setStatusLabel('Account created! Redirecting...');
      window.location.href = '/dashboard.html';
    } catch (err) {
      setError(err.message || 'Signup failed. Please try again.');
      setSubmitting(false);
      setStatusLabel('');
    }
  };

  return (
    <AuthLayout
      leftHeading={
        <>
          Start your organized
          <br />
          learning journey today.
        </>
      }
      leftSubtext="Create your free account and bring all your study material into one focused space."
      features={[
        'Free to use, no credit card required',
        'Notes, flashcards, and AI study chat included',
        'Progress tracking built in',
      ]}
      maxWidthClass="md:max-w-[520px]"
    >
      <div className="mb-7">
        <h1 className="font-display text-[26px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
          Create your account
        </h1>
        <p className="text-[15px] text-[#8e90a2]">
          Join StudyOS and start studying smarter.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-4">
          <label
            htmlFor="signup-name"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ada Lovelace"
            autoComplete="name"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
          />
        </div>

        <div className="mb-4">
          <label
            htmlFor="signup-email"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ada@example.com"
            autoComplete="email"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
          />
        </div>

        <div className="mb-4">
          <label
            htmlFor="signup-username"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Username
          </label>
          <input
            id="signup-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ada_lovelace"
            autoComplete="username"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
          />
          <p className="text-xs text-[#8e90a2] mt-1.5">
            3–20 characters. Letters, numbers, and underscores only.
          </p>
        </div>

        <div className="mb-4">
          <label
            htmlFor="signup-password"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Password
          </label>
          <PasswordField
            id="signup-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          <div className="flex gap-1 mt-2" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`h-[3px] flex-1 rounded-sm transition-colors duration-300 ${
                  strengthScore >= step ? strengthColor : 'bg-[#434656]/50'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-[#8e90a2] mt-1.5">
            Min. 8 chars with uppercase, lowercase, number, and special character.
          </p>
        </div>

        <div className="mb-4">
          <label
            htmlFor="signup-confirm"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Confirm Password
          </label>
          <PasswordField
            id="signup-confirm"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="mb-4 text-[13px] text-[#ffb4ab] bg-[#93000a]/15 border border-[#ffb4ab]/25 rounded-lg px-3.5 py-2.5"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide cursor-pointer disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
              <span>{statusLabel || 'Creating account...'}</span>
            </>
          ) : (
            <>
              <span>Create Account</span>
              <Zap className="w-[18px] h-[18px]" aria-hidden="true" />
            </>
          )}
        </button>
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

      <div className="flex items-center gap-3.5 my-6">
        <div className="flex-1 h-px bg-[#434656]/50" />
        <span className="text-xs text-[#8e90a2]">Already have an account?</span>
        <div className="flex-1 h-px bg-[#434656]/50" />
      </div>

      <div className="text-center">
        <Link
          to="/login.html"
          className="text-sm text-[#b8c3ff] hover:text-[#dde1ff] font-semibold no-underline transition-colors"
        >
          Log in instead →
        </Link>
      </div>
    </AuthLayout>
  );
}
