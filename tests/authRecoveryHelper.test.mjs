import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIKL_EMAIL_DOMAIN,
  cleanUniKlUsername,
  buildUniKlEmail,
  maskEmailAddress,
  validateNewPassword,
  validateEmailLookupInput,
} from '../.tmp-test/lib/authRecoveryHelper.js';

test('cleanUniKlUsername strips whitespace and @domain suffix safely', () => {
  assert.equal(UNIKL_EMAIL_DOMAIN, '@s.unikl.edu.my');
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

test('validateNewPassword enforces minimum 6 characters and matching confirmation', () => {
  assert.equal(validateNewPassword('', '').ok, false);
  assert.equal(validateNewPassword('12345', '12345').ok, false);
  assert.equal(validateNewPassword('secret12', 'secret99').ok, false);
  assert.deepEqual(validateNewPassword('secret12', 'secret12'), {
    ok: true,
    error: null,
  });
});

test('validateEmailLookupInput requires at least 5-char Student ID and 3-char Full Name', () => {
  assert.equal(validateEmailLookupInput('1234', 'Asyraf Zulkifli').ok, false);
  assert.equal(validateEmailLookupInput('52213123456', 'Al').ok, false);
  assert.deepEqual(validateEmailLookupInput(' 52213123456 ', ' Asyraf '), {
    ok: true,
    error: null,
  });
});
