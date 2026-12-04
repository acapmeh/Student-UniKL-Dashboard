import type { AcademicAdvisor } from './types';

export const ADVISOR_PLACEHOLDERS = {
  name: '(name of advisor)',
  email: '(email of advisor)',
  phone: '(phone number)',
} as const;

export const EMPTY_ADVISOR: AcademicAdvisor = {
  name: '',
  email: '',
  phone: '',
};

const LEGACY_ADVISOR_NAME = 'assoc. prof. dr. azman bin ahmad';
const LEGACY_ADVISOR_EMAIL = 'azman.ahmad@unikl.edu.my';
const LEGACY_ADVISOR_PHONE_DIGITS = '60123456789';

function isLegacyName(value: string): boolean {
  return value.trim().toLowerCase() === LEGACY_ADVISOR_NAME;
}

function isLegacyEmail(value: string): boolean {
  return value.trim().toLowerCase() === LEGACY_ADVISOR_EMAIL;
}

function isLegacyPhone(value: string): boolean {
  return value.replace(/[^0-9]/g, '') === LEGACY_ADVISOR_PHONE_DIGITS;
}

/**
 * Returns true when any field of an advisor object still holds the legacy default
 * Azman sample values so existing accounts can be automatically cleaned.
 */
export function hadLegacyAdvisorSample(
  advisor?: Partial<AcademicAdvisor> | null
): boolean {
  if (!advisor) return false;
  return (
    isLegacyName(advisor.name || '') ||
    isLegacyEmail(advisor.email || '') ||
    isLegacyPhone(advisor.phone || '')
  );
}

/**
 * Trims advisor fields and strips any remaining legacy sample strings per-field
 * while preserving genuine student-entered or Study Plan PDF-imported values.
 */
export function sanitizeAdvisor(
  advisor?: Partial<AcademicAdvisor> | null
): AcademicAdvisor {
  if (!advisor) {
    return { ...EMPTY_ADVISOR };
  }

  const rawName = (advisor.name || '').trim();
  const rawEmail = (advisor.email || '').trim();
  const rawPhone = (advisor.phone || '').trim();

  return {
    name: isLegacyName(rawName) ? '' : rawName,
    email: isLegacyEmail(rawEmail) ? '' : rawEmail,
    phone: isLegacyPhone(rawPhone) ? '' : rawPhone,
  };
}

export interface AdvisorDisplayState {
  advisor: AcademicAdvisor;
  displayName: string;
  displayEmail: string;
  displayPhone: string;
  isNameEmpty: boolean;
  isEmailEmpty: boolean;
  isPhoneEmpty: boolean;
  hasAnyContact: boolean;
  mailtoHref: string | null;
  whatsappHref: string | null;
}

function buildWhatsappHref(phone: string): string | null {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length < 7) return null;
  const normalized = digits.startsWith('0') ? `60${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

/**
 * Derives card display strings, empty-state flags, and safe contact hrefs
 * for an academic advisor record.
 */
export function getAdvisorDisplayState(
  rawAdvisor?: Partial<AcademicAdvisor> | null
): AdvisorDisplayState {
  const advisor = sanitizeAdvisor(rawAdvisor);
  const isNameEmpty = advisor.name.length === 0;
  const isEmailEmpty = advisor.email.length === 0;
  const isPhoneEmpty = advisor.phone.length === 0;

  const mailtoHref = isEmailEmpty ? null : `mailto:${advisor.email}`;
  const whatsappHref = isPhoneEmpty ? null : buildWhatsappHref(advisor.phone);

  return {
    advisor,
    displayName: isNameEmpty ? ADVISOR_PLACEHOLDERS.name : advisor.name,
    displayEmail: isEmailEmpty ? ADVISOR_PLACEHOLDERS.email : advisor.email,
    displayPhone: isPhoneEmpty ? ADVISOR_PLACEHOLDERS.phone : advisor.phone,
    isNameEmpty,
    isEmailEmpty,
    isPhoneEmpty,
    hasAnyContact: Boolean(mailtoHref || whatsappHref),
    mailtoHref,
    whatsappHref,
  };
}
