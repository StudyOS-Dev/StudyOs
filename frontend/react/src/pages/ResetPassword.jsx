import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Link2Off, Loader2, LockKeyhole } from 'lucide-react';
import AppLink from '../components/routing/AppLink';
import AuthLayout from '../components/auth/AuthLayout';
import PasswordField from '../components/auth/PasswordField';
import PasswordStrengthMeter from '../components/auth/PasswordStrengthMeter';
import { resetPassword, validateResetToken } from '../services/authService';
import { getRouteHref } from '../config/routes';
import { useAuth } from '../hooks/useAuth';

const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z\d\s]).{8,}$/;

export default function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setUser } = useAuth();

  const token = (searchParams.get('token') || '').trim();

  const [viewState, setViewState] = useState('checking'); // 'checking' | 'invalid' | 'form'
  const [invalidReason, setInvalidReason] = useState(
    'This password reset link is invalid, has expired, or has already been used.'
  );

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const redirectTimerRef = useRef(null);

  useEffect(() => {
    document.title = 'Reset Password — StudyOS';
    return () => {
      if (redirectTimerRef.current) {
        clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    if (!token) {
      setInvalidReason('No password reset token was found in the URL.');
      setViewState('invalid');
      return () => {
        active = false;
      };
    }

    setViewState('checking');
    validateResetToken(token)
      .then((data) => {
        if (!active) return;
        if (data && data.valid) {
          setViewState('form');
        } else {
          setInvalidReason(
            (data && data.message) || 'This password reset link is invalid or has expired.'
          );
          setViewState('invalid');
        }
      })
      .catch((err) => {
        if (!active) return;
        setInvalidReason(
          err.message ||
            'Could not verify your reset link. Please ensure the server is running and try again.'
        );
        setViewState('invalid');
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || updated) return;

    setError('');
    setSuccess('');

    if (!password || !confirmPassword) {
      setError('Please enter and confirm your new password.');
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
    try {
      await resetPassword({ token, password, confirmPassword });
      localStorage.removeItem('currentUser');
      setUser(null);
      setUpdated(true);
      setSuccess('Password updated! Redirecting you to the login page…');

      redirectTimerRef.current = setTimeout(() => {
        navigate(getRouteHref('login', { reset: 'success' }), { replace: true });
      }, 1400);
    } catch (err) {
      setError(err.message || 'Unable to reset password. Please request a new reset link.');
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      leftHeading={
        <>
          Choose a strong
          <br />
          new password.
        </>
      }
      leftSubtext="Once your password is updated, this reset link is immediately invalidated for your security."
      features={[
        'At least 8 characters long',
        'Upper & lowercase letters, number, and symbol',
      ]}
      backTo="login"
      backLabel="Back to log in"
      maxWidthClass="md:max-w-[480px]"
    >
      {viewState === 'checking' && (
        <div className="py-5">
          <h1 className="font-display text-[26px] font-extrabold text-[#dae2fd] mb-2">
            Verifying reset link…
          </h1>
          <p className="text-[15px] text-[#8e90a2]">
            Please wait a moment while we validate your password reset token.
          </p>
        </div>
      )}

      {viewState === 'invalid' && (
        <div>
          <div className="w-11 h-11 rounded-xl bg-[#93000a]/20 border border-[#ffb4ab]/30 flex items-center justify-center mb-5">
            <Link2Off className="w-[22px] h-[22px] text-[#ffb4ab]" aria-hidden="true" />
          </div>
          <h1 className="font-display text-[26px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
            Reset link invalid or expired
          </h1>
          <p className="text-[15px] text-[#8e90a2] mb-7 leading-relaxed">{invalidReason}</p>
          <AppLink
            to="forgotPassword"
            className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide no-underline"
          >
            <span>Request a New Reset Link</span>
            <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
          </AppLink>
        </div>
      )}

      {viewState === 'form' && (
        <div>
          <div className="mb-7">
            <h1 className="font-display text-[28px] font-extrabold text-[#dae2fd] mb-2 tracking-tight">
              Set a new password
            </h1>
            <p className="text-[15px] text-[#8e90a2]">
              Enter and confirm your new password below.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="mb-4">
              <label
                htmlFor="reset-password"
                className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
              >
                New Password
              </label>
              <PasswordField
                id="reset-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <PasswordStrengthMeter password={password} />
            </div>

            <div className="mb-[18px]">
              <label
                htmlFor="reset-confirm"
                className="block text-[13px] font-semibold text-[#c4c5d9] mb-2 tracking-wide"
              >
                Confirm New Password
              </label>
              <PasswordField
                id="reset-confirm"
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
              disabled={submitting || updated}
              className="w-full bg-[#2e5bff] hover:bg-[#3d6bff] hover:shadow-[0_0_25px_rgba(46,91,255,0.4)] text-[#efefff] text-[15px] font-semibold py-3.5 rounded-[10px] transition-all flex items-center justify-center gap-2 tracking-wide cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
            >
              {updated ? (
                <>
                  <span>Password Updated</span>
                  <CheckCircle2 className="w-[18px] h-[18px]" aria-hidden="true" />
                </>
              ) : submitting ? (
                <>
                  <span>Updating password...</span>
                  <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>Reset Password</span>
                  <LockKeyhole className="w-[18px] h-[18px]" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>
      )}
    </AuthLayout>
  );
}
