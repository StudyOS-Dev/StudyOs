import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import AppLink from '../components/routing/AppLink';
import AuthLayout from '../components/auth/AuthLayout';
import { resendOtp, verifyOtp } from '../services/authService';
import { getRouteHref } from '../config/routes';
import { useAuth } from '../hooks/useAuth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6}$/;

export default function VerifyEmail() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const queryEmail = (searchParams.get('email') || '').trim().toLowerCase();
  const justSent = searchParams.get('sent') === '1';
  const hasValidQueryEmail = Boolean(queryEmail && EMAIL_REGEX.test(queryEmail));

  const [email, setEmail] = useState(hasValidQueryEmail ? queryEmail : '');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(justSent ? 60 : 0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const cooldownTimerRef = useRef(null);
  const redirectTimerRef = useRef(null);

  useEffect(() => {
    document.title = 'Verify Email — StudyOS';
  }, []);

  // Redirect if already authenticated (matches legacy /api/auth/me check)
  useEffect(() => {
    if (!authLoading && user) {
      navigate(getRouteHref('dashboard'), { replace: true });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    if (hasValidQueryEmail) {
      setEmail(queryEmail);
    }
  }, [hasValidQueryEmail, queryEmail]);

  const stopCooldown = useCallback(() => {
    if (cooldownTimerRef.current) {
      clearInterval(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
  }, []);

  const startResendCooldown = useCallback(
    (seconds) => {
      stopCooldown();
      setCooldownSeconds(seconds);
      cooldownTimerRef.current = setInterval(() => {
        setCooldownSeconds((prev) => {
          if (prev <= 1) {
            stopCooldown();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    },
    [stopCooldown]
  );

  useEffect(() => {
    if (justSent) {
      startResendCooldown(60);
    }
    return () => {
      stopCooldown();
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, [justSent, startResendCooldown, stopCooldown]);

  const handleOtpChange = (e) => {
    const cleanDigits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(cleanDigits);
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (submitting || verified) return;

    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();

    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!OTP_REGEX.test(cleanOtp)) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyOtp({ email: cleanEmail, otp: cleanOtp });
      stopCooldown();
      setCooldownSeconds(0);
      setVerified(true);
      setSuccess('Email verified! Redirecting you to log in…');

      redirectTimerRef.current = setTimeout(() => {
        navigate(getRouteHref('login', { verified: 1 }), { replace: true });
      }, 1200);
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldownSeconds > 0 || verified) return;

    setError('');
    setSuccess('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setResending(true);
    try {
      const data = await resendOtp({ email: cleanEmail });
      setSuccess(
        data?.message ||
          'If an unverified account with that email exists, a new verification code has been sent.'
      );
      setOtp('');
      startResendCooldown(60);
    } catch (err) {
      setError(err.message || 'Unable to resend verification code right now.');
    } finally {
      setResending(false);
    }
  };

  const resendDisabled = resending || cooldownSeconds > 0 || verified;
  const resendLabel = resending
    ? 'Sending...'
    : cooldownSeconds > 0
      ? `Resend code in ${cooldownSeconds}s`
      : 'Resend code';

  return (
    <AuthLayout
      leftHeading={
        <>
          One quick step
          <br />
          to secure your account.
        </>
      }
      leftSubtext="We sent a 6-digit verification code to confirm you own this email address."
      features={[
        'Verification codes expire in 10 minutes',
        'Used once at signup to protect your workspace',
      ]}
      backTo="signup"
      backLabel="Back to sign up"
      maxWidthClass="md:max-w-[480px]"
    >
      <div className="mb-7">
        <h1 className="font-display text-[28px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
          Verify your email
        </h1>
        <p className="text-[15px] text-[#8e90a2] leading-normal">
          Enter the 6-digit verification code sent to your email address.
        </p>
      </div>

      <form onSubmit={handleVerify} noValidate>
        {hasValidQueryEmail ? (
          <div className="mb-[18px] px-3.5 py-3 bg-[#171f33] border border-[#2d3449] rounded-[10px]">
            <span className="text-xs text-[#8e90a2] block mb-0.5">
              Verification code sent to
            </span>
            <strong className="text-sm text-[#dae2fd] break-all">{queryEmail}</strong>
          </div>
        ) : (
          <div className="mb-4">
            <label
              htmlFor="verify-email"
              className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
            >
              Email Address
            </label>
            <input
              id="verify-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ada@example.com"
              autoComplete="email"
              className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] px-4 text-[15px] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
            />
          </div>
        )}

        <div className="mb-[18px]">
          <label
            htmlFor="verify-otp"
            className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
          >
            6-Digit Code
          </label>
          <input
            id="verify-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otp}
            onChange={handleOtpChange}
            placeholder="000000"
            className="w-full bg-white text-black placeholder:text-slate-500 border-[1.5px] border-slate-300 rounded-[10px] py-[13px] pr-4 pl-6 text-center font-mono text-[26px] font-bold tracking-[0.4em] outline-none transition-all focus:border-[#2e5bff] focus:ring-[3px] focus:ring-[#2e5bff]/20"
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
          disabled={submitting || verified}
          className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
        >
          {verified ? (
            <>
              <span>Verified</span>
              <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </>
          ) : submitting ? (
            <>
              <span>Verifying...</span>
              <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Verify Email</span>
              <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-3.5">
        <button
          type="button"
          onClick={handleResend}
          disabled={resendDisabled}
          className="w-full bg-[#171f33] hover:bg-[#222a3d] text-[#b8c3ff] text-sm font-semibold py-3 px-4 rounded-[10px] border border-[#b8c3ff]/22 hover:border-[#b8c3ff]/45 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <RefreshCw
            className={`w-[18px] h-[18px] ${resending ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{resendLabel}</span>
        </button>
      </div>

      <div className="flex items-center gap-3.5 my-7">
        <div className="flex-1 h-px bg-[#434656]/50" />
        <span className="text-xs text-[#8e90a2] shrink-0">Already verified?</span>
        <div className="flex-1 h-px bg-[#434656]/50" />
      </div>

      <div className="text-center">
        <AppLink
          to="login"
          className="text-sm text-[#b8c3ff] hover:text-[#dde1ff] font-semibold no-underline transition-colors"
        >
          Log in to your account →
        </AppLink>
      </div>
    </AuthLayout>
  );
}
