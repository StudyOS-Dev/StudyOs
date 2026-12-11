import { useMemo } from 'react';

export function computePasswordStrength(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^a-zA-Z\d\s]/.test(password)) score += 1;
  return score;
}

/**
 * Shared 4-segment password strength indicator used by Signup and ResetPassword.
 */
export default function PasswordStrengthMeter({ password }) {
  const strengthScore = useMemo(() => computePasswordStrength(password), [password]);
  const strengthColor =
    strengthScore <= 1 ? 'bg-[#ffb4ab]' : strengthScore <= 2 ? 'bg-[#febc2e]' : 'bg-[#34d399]';

  return (
    <>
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
    </>
  );
}
