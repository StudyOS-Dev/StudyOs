import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Mail } from 'lucide-react';
import AppLink from '../components/routing/AppLink';
import AuthLayout from '../components/auth/AuthLayout';
import { forgotPassword } from '../services/authService';
import { getRouteHref } from '../config/routes';
import { useAuth } from '../hooks/useAuth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    document.title = 'Forgot Password — StudyOS';
  }, []);

  // Redirect if already logged in via active server session
  useEffect(() => {
    if (!authLoading && user) {
      navigate(getRouteHref('dashboard'), { replace: true });
    }
  }, [authLoading, user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await forgotPassword({ email: cleanEmail });
      setSuccess(
        data?.message ||
          'If an account with that email exists, a password reset link has been sent. Please check your inbox and spam folder.'
      );
    } catch (err) {
      setError(err.message || 'Unable to process your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      leftHeading={
        <>
          Get back to your
          <br />
          study workspace.
        </>
      }
      leftSubtext="We'll send a secure, single-use reset link to your email address so you can choose a new password."
      features={[
        'Links expire automatically after 15 minutes',
        'Single-use cryptographic reset tokens',
      ]}
      backTo="login"
      backLabel="Back to log in"
      maxWidthClass="md:max-w-[480px]"
    >
      <div className="mb-8">
        <h1 className="font-display text-[28px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
          Forgot password?
        </h1>
        <p className="text-[15px] text-[#8e90a2] leading-normal">
          Enter the email address associated with your StudyOS account and we&apos;ll email you a
          link to reset your password.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-[18px]">
          <label
            htmlFor="forgot-email"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            Email Address
          </label>
          <input
            id="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ada@example.com"
            autoComplete="email"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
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

        {success && (
          <p
            role="status"
            className="mb-4 text-[13px] text-[#a7f3d0] bg-[#10b981]/12 border border-[#34d399]/30 rounded-lg px-3.5 py-3 leading-relaxed"
          >
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <>
              <span>Sending link...</span>
              <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Send Reset Link</span>
              <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="flex items-center gap-3.5 my-7">
        <div className="flex-1 h-px bg-[#434656]/50" />
        <span className="text-xs text-[#8e90a2] shrink-0">Remembered your password?</span>
        <div className="flex-1 h-px bg-[#434656]/50" />
      </div>

      <div className="text-center">
        <AppLink
          to="login"
          className="text-sm text-[#b8c3ff] hover:text-[#dde1ff] font-semibold no-underline transition-colors"
        >
          Return to log in →
        </AppLink>
      </div>
    </AuthLayout>
  );
}
