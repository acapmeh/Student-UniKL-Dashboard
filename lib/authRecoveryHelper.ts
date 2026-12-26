export const UNIKL_EMAIL_DOMAIN = '@s.unikl.edu.my';

export const MIN_PASSWORD_LENGTH = 8;

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  meetsMinimum: boolean;
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

/**
 * Extracts only the username portion before '@' and strips whitespace.
 */
export function cleanUniKlUsername(input: string): string {
  if (!input) return '';
  return input.split('@')[0].replace(/\s+/g, '');
}

/**
 * Builds a lowercased UniKL student email from a raw username or email input.
 */
export function buildUniKlEmail(rawUsername: string): string {
  const cleaned = cleanUniKlUsername(rawUsername).toLowerCase();
  return cleaned ? `${cleaned}${UNIKL_EMAIL_DOMAIN}` : '';
}

/**
 * Privacy-masks an email address for account recovery hints (e.g. "as***03@s.unikl.edu.my").
 */
export function maskEmailAddress(email: string): string {
  const trimmed = (email || '').trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return '';

  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (!domain.includes('.')) return '';

  if (local.length >= 5) {
    return `${local.slice(0, 2)}***${local.slice(-2)}@${domain}`;
  }
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Evaluates password complexity across length, case mix, digits, and symbols.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const value = password || '';
  const checks = {
    minLength: value.length >= MIN_PASSWORD_LENGTH,
    hasUpper: /[A-Z]/.test(value),
    hasLower: /[a-z]/.test(value),
    hasNumber: /\d/.test(value),
    hasSymbol: /[^A-Za-z0-9]/.test(value),
  };

  const meetsMinimum = checks.minLength && checks.hasUpper && checks.hasLower && checks.hasNumber;
  const classCount = [checks.hasUpper, checks.hasLower, checks.hasNumber, checks.hasSymbol].filter(Boolean).length;

  if (!checks.minLength) {
    return { score: 0, label: 'Too short', meetsMinimum: false, checks };
  }
  if (classCount <= 1) {
    return { score: 1, label: 'Weak', meetsMinimum: false, checks };
  }
  if (!meetsMinimum) {
    return { score: 2, label: 'Fair', meetsMinimum: false, checks };
  }
  if (value.length >= 12 || checks.hasSymbol) {
    return { score: 4, label: 'Very strong', meetsMinimum: true, checks };
  }
  return { score: 3, label: 'Strong', meetsMinimum: true, checks };
}

export function validateNewPassword(
  password: string,
  confirmPassword: string
): { ok: boolean; error: string | null } {
  const strength = evaluatePasswordStrength(password);
  if (!strength.checks.minLength) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }
  if (!strength.meetsMinimum) {
    return {
      ok: false,
      error: 'Password must include uppercase letters, lowercase letters, and at least one number.',
    };
  }
  if (password !== confirmPassword) {
    return {
      ok: false,
      error: 'Passwords do not match. Please re-type to confirm.',
    };
  }
  return { ok: true, error: null };
}

/**
 * Validates that a UniKL Student ID is 8 to 15 numeric digits.
 */
export function validateStudentId(studentId: string): { ok: boolean; error: string | null } {
  const trimmed = (studentId || '').trim();
  if (!/^\d{8,15}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'Student ID must be 8 to 15 digits (e.g. 52213123456).',
    };
  }
  return { ok: true, error: null };
}

export function validateEmailLookupInput(
  studentId: string,
  fullName: string
): { ok: boolean; error: string | null } {
  if (!studentId || studentId.trim().length < 5) {
    return {
      ok: false,
      error: 'Please enter your Student ID (at least 5 characters).',
    };
  }
  if (!fullName || fullName.trim().length < 3) {
    return {
      ok: false,
      error: 'Please enter your Full Name (at least 3 characters).',
    };
  }
  return { ok: true, error: null };
}

export type ConfirmEmailOtpType =
  | 'recovery'
  | 'signup'
  | 'email'
  | 'invite'
  | 'magiclink'
  | 'email_change';

const VALID_CONFIRM_TYPES: ReadonlySet<string> = new Set<ConfirmEmailOtpType>([
  'recovery',
  'signup',
  'email',
  'invite',
  'magiclink',
  'email_change',
]);

/**
 * Strips non-numeric characters from an email OTP code and clamps to max 8 digits
 * (supports both 6-digit and 8-digit Supabase email OTP lengths).
 */
export function sanitizeOtpCode(input: string): string {
  return (input || '').replace(/\D/g, '').slice(0, 8);
}

/**
 * Validates a numeric email OTP code (6 to 8 digits).
 */
export function validateOtpCode(code: string): { ok: boolean; error: string | null } {
  const clean = sanitizeOtpCode(code);
  if (clean.length < 6) {
    return {
      ok: false,
      error: 'Please enter the verification code (6–8 digits) from your UniKL Outlook email.',
    };
  }
  return { ok: true, error: null };
}

/**
 * Parses ?token_hash=...&type=... query parameters for the click-to-confirm page.
 */
export function parseConfirmTokenParams(
  search: string
): { tokenHash: string; type: ConfirmEmailOtpType } | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const tokenHash = (params.get('token_hash') || '').trim();
  const rawType = (params.get('type') || '').trim().toLowerCase();
  if (!tokenHash || !VALID_CONFIRM_TYPES.has(rawType)) {
    return null;
  }
  return {
    tokenHash,
    type: rawType as ConfirmEmailOtpType,
  };
}

/**
 * Extracts Supabase auth redirect errors from URL hash or query string
 * (e.g. #error=access_denied&error_code=otp_expired&error_description=...).
 */
export function parseAuthUrlError(hash: string, search = ''): string | null {
  const parseParams = (raw: string) => {
    const cleaned = raw.replace(/^[?#]/, '');
    return new URLSearchParams(cleaned);
  };

  const hashParams = hash ? parseParams(hash) : new URLSearchParams();
  const searchParams = search ? parseParams(search) : new URLSearchParams();

  const errorCode = (hashParams.get('error_code') || searchParams.get('error_code') || '').trim();
  const error = (hashParams.get('error') || searchParams.get('error') || '').trim();
  const rawDesc = (
    hashParams.get('error_description') ||
    searchParams.get('error_description') ||
    ''
  ).trim();

  if (!errorCode && !error && !rawDesc) {
    return null;
  }

  if (errorCode === 'otp_expired') {
    return 'This email link expired or was pre-scanned by Outlook security. Request a new email and enter the verification code directly, or tap the confirmation button link.';
  }

  if (rawDesc) {
    return rawDesc.replace(/\+/g, ' ');
  }

  return 'Email verification link could not be completed. Please request a new code or link.';
}
