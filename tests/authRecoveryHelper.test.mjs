import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIKL_EMAIL_DOMAIN,
  MIN_PASSWORD_LENGTH,
  cleanUniKlUsername,
  buildUniKlEmail,
  maskEmailAddress,
  evaluatePasswordStrength,
  validateNewPassword,
  validateStudentId,
  validateEmailLookupInput,
  sanitizeOtpCode,
  validateOtpCode,
  parseConfirmTokenParams,
  parseAuthUrlError,
} from '../.tmp-test/lib/authRecoveryHelper.js';

test('cleanUniKlUsername strips whitespace and @domain suffix safely', () => {
  assert.equal(UNIKL_EMAIL_DOMAIN, '@s.unikl.edu.my');
  assert.equal(MIN_PASSWORD_LENGTH, 8);
  assert.equal(cleanUniKlUsername('  asyraf.zulkifli03@s.unikl.edu.my '), 'asyraf.zulkifli03');
  assert.equal(cleanUniKlUsername('ali abu@unikl.edu.my'), 'aliabu');
  assert.equal(cleanUniKlUsername(''), '');
});

test('buildUniKlEmail lowercases sanitized username and returns empty string when blank', () => {
  assert.equal(buildUniKlEmail(' Asyraf.Zulkifli03@s.unikl.edu.my '), 'asyraf.zulkifli03@s.unikl.edu.my');
  assert.equal(buildUniKlEmail('   '), '');
});

test('maskEmailAddress masks normal, short, and invalid emails safely', () => {
  assert.equal(maskEmailAddress('asyraf.zulkifli03@s.unikl.edu.my'), 'as***03@s.unikl.edu.my');
  assert.equal(maskEmailAddress('john@s.unikl.edu.my'), 'j***@s.unikl.edu.my');
  assert.equal(maskEmailAddress('a@s.unikl.edu.my'), 'a***@s.unikl.edu.my');
  assert.equal(maskEmailAddress('not-an-email'), '');
  assert.equal(maskEmailAddress(''), '');
});

test('evaluatePasswordStrength scores short, weak, fair, strong, and very strong passwords accurately', () => {
  const shortRes = evaluatePasswordStrength('Ab12345');
  assert.equal(shortRes.score, 0);
  assert.equal(shortRes.label, 'Too short');
  assert.equal(shortRes.meetsMinimum, false);

  const weakRes = evaluatePasswordStrength('abcdefgh');
  assert.equal(weakRes.score, 1);
  assert.equal(weakRes.label, 'Weak');
  assert.equal(weakRes.meetsMinimum, false);

  const fairRes = evaluatePasswordStrength('abcdef12');
  assert.equal(fairRes.score, 2);
  assert.equal(fairRes.label, 'Fair');
  assert.equal(fairRes.meetsMinimum, false);

  const strongRes = evaluatePasswordStrength('Abcdef12');
  assert.equal(strongRes.score, 3);
  assert.equal(strongRes.label, 'Strong');
  assert.equal(strongRes.meetsMinimum, true);

  const veryStrongRes = evaluatePasswordStrength('UniKL#Secure2026');
  assert.equal(veryStrongRes.score, 4);
  assert.equal(veryStrongRes.label, 'Very strong');
  assert.equal(veryStrongRes.meetsMinimum, true);
});

test('validateNewPassword enforces minimum 8 characters, mixed complexity, and matching confirmation', () => {
  assert.equal(validateNewPassword('', '').ok, false);
  assert.equal(validateNewPassword('Ab12345', 'Ab12345').ok, false);
  assert.equal(validateNewPassword('lowercase1', 'lowercase1').ok, false);
  assert.equal(validateNewPassword('UPPERCASE1', 'UPPERCASE1').ok, false);
  assert.equal(validateNewPassword('NoNumbersHere', 'NoNumbersHere').ok, false);
  assert.equal(validateNewPassword('Secret12', 'Secret99').ok, false);
  assert.deepEqual(validateNewPassword('Secret12', 'Secret12'), {
    ok: true,
    error: null,
  });
});

test('validateStudentId enforces 8 to 15 numeric digits', () => {
  assert.equal(validateStudentId('').ok, false);
  assert.equal(validateStudentId('1234567').ok, false);
  assert.equal(validateStudentId('52213123abc').ok, false);
  assert.deepEqual(validateStudentId(' 62218125011 '), { ok: true, error: null });
});

test('validateEmailLookupInput requires at least 5-char Student ID and 3-char Full Name', () => {
  assert.equal(validateEmailLookupInput('1234', 'Asyraf Zulkifli').ok, false);
  assert.equal(validateEmailLookupInput('52213123456', 'Al').ok, false);
  assert.deepEqual(validateEmailLookupInput(' 52213123456 ', ' Asyraf '), {
    ok: true,
    error: null,
  });
});

test('sanitizeOtpCode and validateOtpCode support 6 to 8 numeric digits safely', () => {
  assert.equal(sanitizeOtpCode('12 34-56ab'), '123456');
  assert.equal(sanitizeOtpCode('1234567890'), '12345678');
  assert.equal(validateOtpCode('12345').ok, false);
  assert.deepEqual(validateOtpCode('123456'), { ok: true, error: null });
  assert.deepEqual(validateOtpCode('12345678'), { ok: true, error: null });
});

test('parseConfirmTokenParams accepts valid token_hash and type and rejects invalid inputs', () => {
  assert.equal(parseConfirmTokenParams(''), null);
  assert.equal(parseConfirmTokenParams('?token_hash=abc123&type=invalid'), null);
  assert.equal(parseConfirmTokenParams('?type=recovery'), null);
  assert.deepEqual(parseConfirmTokenParams('?token_hash=pkce_xyz&type=recovery'), {
    tokenHash: 'pkce_xyz',
    type: 'recovery',
  });
  assert.deepEqual(parseConfirmTokenParams('token_hash=tok_999&type=SIGNUP'), {
    tokenHash: 'tok_999',
    type: 'signup',
  });
});

test('parseAuthUrlError parses otp_expired and generic Supabase redirect errors', () => {
  assert.equal(parseAuthUrlError('', ''), null);
  const expiredMsg = parseAuthUrlError(
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb='
  );
  assert.match(expiredMsg || '', /expired|outlook/i);
  assert.equal(
    parseAuthUrlError('#error=server_error&error_description=Something+went+wrong'),
    'Something went wrong'
  );
  assert.equal(
    parseAuthUrlError('', '?error=access_denied&error_description=Token+revoked'),
    'Token revoked'
  );
});
