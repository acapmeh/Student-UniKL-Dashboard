import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADVISOR_PLACEHOLDERS,
  EMPTY_ADVISOR,
  sanitizeAdvisor,
  hadLegacyAdvisorSample,
  getAdvisorDisplayState,
} from '../.tmp-test/lib/advisorHelper.js';

test('sanitizeAdvisor clears legacy Azman sample fields case-insensitively and trims whitespace', () => {
  const legacy = {
    name: '  Assoc. Prof. Dr. Azman Bin Ahmad ',
    email: 'AZMAN.AHMAD@UNIKL.EDU.MY',
    phone: '+60 12-345 6789',
  };
  assert.equal(hadLegacyAdvisorSample(legacy), true);
  assert.deepEqual(sanitizeAdvisor(legacy), EMPTY_ADVISOR);

  const phoneVariant = {
    name: '',
    email: '',
    phone: ' 60 12-345 6789 ',
  };
  assert.equal(hadLegacyAdvisorSample(phoneVariant), true);
  assert.deepEqual(sanitizeAdvisor(phoneVariant), EMPTY_ADVISOR);
});

test('sanitizeAdvisor preserves real imported name while stripping legacy dummy email and phone', () => {
  const mixed = {
    name: '  MOHD HARRIDON BIN MOHAMED SUFFIAN  ',
    email: 'azman.ahmad@unikl.edu.my',
    phone: '+60 12-345 6789',
  };
  assert.equal(hadLegacyAdvisorSample(mixed), true);
  assert.deepEqual(sanitizeAdvisor(mixed), {
    name: 'MOHD HARRIDON BIN MOHAMED SUFFIAN',
    email: '',
    phone: '',
  });

  const genuine = {
    name: 'Dr. Siti Aminah',
    email: 'siti.aminah@unikl.edu.my',
    phone: '+60 19-888 7766',
  };
  assert.equal(hadLegacyAdvisorSample(genuine), false);
  assert.deepEqual(sanitizeAdvisor(genuine), genuine);
});

test('getAdvisorDisplayState returns exact placeholders and null links when empty', () => {
  const state = getAdvisorDisplayState(null);
  assert.equal(state.displayName, ADVISOR_PLACEHOLDERS.name);
  assert.equal(state.displayEmail, ADVISOR_PLACEHOLDERS.email);
  assert.equal(state.displayPhone, ADVISOR_PLACEHOLDERS.phone);
  assert.equal(state.displayName, '(name of advisor)');
  assert.equal(state.displayEmail, '(email of advisor)');
  assert.equal(state.displayPhone, '(phone number)');
  assert.equal(state.isNameEmpty, true);
  assert.equal(state.isEmailEmpty, true);
  assert.equal(state.isPhoneEmpty, true);
  assert.equal(state.hasAnyContact, false);
  assert.equal(state.mailtoHref, null);
  assert.equal(state.whatsappHref, null);
});

test('getAdvisorDisplayState handles partial contact info, local 01x numbers, and non-digit phone safely', () => {
  const emailOnly = getAdvisorDisplayState({
    name: 'Dr. Aminah',
    email: 'aminah@unikl.edu.my',
    phone: '---',
  });
  assert.equal(emailOnly.hasAnyContact, true);
  assert.equal(emailOnly.isNameEmpty, false);
  assert.equal(emailOnly.isEmailEmpty, false);
  assert.equal(emailOnly.isPhoneEmpty, false);
  assert.equal(emailOnly.mailtoHref, 'mailto:aminah@unikl.edu.my');
  assert.equal(emailOnly.whatsappHref, null);

  const phoneIntl = getAdvisorDisplayState({
    name: 'Dr. Aminah',
    email: '',
    phone: '+60 19-888 7766',
  });
  assert.equal(phoneIntl.hasAnyContact, true);
  assert.equal(phoneIntl.isEmailEmpty, true);
  assert.equal(phoneIntl.mailtoHref, null);
  assert.equal(phoneIntl.whatsappHref, 'https://wa.me/60198887766');

  const phoneLocal = getAdvisorDisplayState({
    name: '',
    email: '',
    phone: '019-888 7766',
  });
  assert.equal(phoneLocal.hasAnyContact, true);
  assert.equal(phoneLocal.whatsappHref, 'https://wa.me/60198887766');
});
