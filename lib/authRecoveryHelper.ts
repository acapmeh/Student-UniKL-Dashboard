export const UNIKL_EMAIL_DOMAIN = '@s.unikl.edu.my';

export const MIN_PASSWORD_LENGTH = 6;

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

export function validateNewPassword(
  password: string,
  confirmPassword: string
): { ok: boolean; error: string | null } {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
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
