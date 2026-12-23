import type {
  CalendarEvent,
  FinanceCategory,
  FinanceItem,
  FinancePrefs,
  FinanceSponsor,
  FinanceStatus,
} from './types';

export const FINANCE_CATEGORIES: readonly FinanceCategory[] = [
  'Semester Fee',
  'Hostel / Accommodation',
  'Registration Fee',
  'Other',
];

export const FINANCE_SPONSORS: readonly FinanceSponsor[] = [
  'Self-Sponsored',
  'MARA',
  'PTPTN',
  'Scholarship',
  'Other',
];

export const DEFAULT_FINANCE_PREFS: FinancePrefs = {
  studentType: 'local',
  hasMaraLoan: false,
  accommodationType: 'not_applicable',
};

export const UNIKL_FINANCE_PORTAL_URL = 'https://online2.unikl.edu.my/';
export const INTERNATIONAL_SST_RATE = 0.06;

export interface UbisProgrammeFee {
  id: string;
  name: string;
  level: 'Foundation' | 'Bachelor';
  duration: string;
  semesters: number;
  localPerSemester: number;
  localTotal: number;
  internationalPerSemester: number;
  internationalTotal: number;
  keywords: string[];
}

export const UBIS_PROGRAMME_FEES: readonly UbisProgrammeFee[] = [
  {
    id: 'ubis-fib',
    name: 'Foundation in Business',
    level: 'Foundation',
    duration: '1 year (2 sem)',
    semesters: 2,
    localPerSemester: 7000,
    localTotal: 14000,
    internationalPerSemester: 8500,
    internationalTotal: 17000,
    keywords: ['foundation in business', 'foundation', 'fib'],
  },
  {
    id: 'ubis-bba-me',
    name: 'Bachelor of Business Administration (Hons) in Management and Entrepreneurship',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 6000,
    localTotal: 36000,
    internationalPerSemester: 7800,
    internationalTotal: 46800,
    keywords: ['management and entrepreneurship', 'management', 'entrepreneurship', 'bba me'],
  },
  {
    id: 'ubis-acc',
    name: 'Bachelor in Accounting (Hons)',
    level: 'Bachelor',
    duration: '3.5 years',
    semesters: 7,
    localPerSemester: 7458,
    localTotal: 51996,
    internationalPerSemester: 9657,
    internationalTotal: 67599,
    keywords: ['accounting', 'accountancy', 'bacc'],
  },
  {
    id: 'ubis-bba-ib',
    name: 'Bachelor of Business Administration (Hons) International Business',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 6500,
    localTotal: 39000,
    internationalPerSemester: 8450,
    internationalTotal: 50700,
    keywords: ['international business', 'bba ib'],
  },
  {
    id: 'ubis-tpd',
    name: 'Bachelor in Tourism Planning and Development (Honours)',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 6500,
    localTotal: 39000,
    internationalPerSemester: 8450,
    internationalTotal: 50700,
    keywords: ['tourism planning', 'tourism', 'tpd'],
  },
  {
    id: 'ubis-if',
    name: 'Bachelor in Islamic Finance with Honours',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 6000,
    localTotal: 36000,
    internationalPerSemester: 7800,
    internationalTotal: 46800,
    keywords: ['islamic finance', 'shariah finance'],
  },
  {
    id: 'ubis-bba-mkt',
    name: 'Bachelor of Business Administration in Marketing (Honours)',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 6500,
    localTotal: 39000,
    internationalPerSemester: 8450,
    internationalTotal: 50700,
    keywords: ['marketing', 'bba mkt'],
  },
  {
    id: 'ubis-ae',
    name: 'Bachelor of Science (Honours) in Analytical Economics',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 8450,
    localTotal: 50700,
    internationalPerSemester: 10500,
    internationalTotal: 63480,
    keywords: ['analytical economics', 'economics'],
  },
  {
    id: 'ubis-fintech',
    name: 'Bachelor in Financial Technology with Honours',
    level: 'Bachelor',
    duration: '3 years',
    semesters: 6,
    localPerSemester: 11700,
    localTotal: 70200,
    internationalPerSemester: 15210,
    internationalTotal: 91260,
    keywords: ['financial technology', 'fintech', 'fin tech'],
  },
];

export interface FinanceCategoryBreakdown {
  count: number;
  total: number;
  paid: number;
  due: number;
  maraCovered: number;
}

export interface FinanceSummary {
  totalBilled: number;
  maraCoveredTotal: number;
  selfFundedTotal: number;
  selfFundedPaid: number;
  selfFundedDue: number;
  totalPaidIncludingMara: number;
  overdueCount: number;
  unpaidSelfFundedCount: number;
  upcomingDueItem: FinanceItem | null;
  byCategory: Record<FinanceCategory, FinanceCategoryBreakdown>;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function safeMoney(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100) / 100;
}

/**
 * Matches a student's profile programme string to one of the 9 verified UBIS programmes.
 */
export function matchUbisProgramme(
  programName?: string | null
): UbisProgrammeFee | null {
  if (!programName || typeof programName !== 'string') return null;
  const rawLower = programName.trim().toLowerCase();
  if (!rawLower) return null;

  const byId = UBIS_PROGRAMME_FEES.find((p) => p.id.toLowerCase() === rawLower);
  if (byId) return byId;

  const exactName = UBIS_PROGRAMME_FEES.find(
    (p) => p.name.toLowerCase() === rawLower
  );
  if (exactName) return exactName;

  const normalized = normalizeText(programName);
  if (!normalized) return null;

  const exactNorm = UBIS_PROGRAMME_FEES.find(
    (p) => normalizeText(p.name) === normalized
  );
  if (exactNorm) return exactNorm;

  for (const programme of UBIS_PROGRAMME_FEES) {
    if (programme.keywords.some((kw) => normalized.includes(normalizeText(kw)))) {
      return programme;
    }
  }

  return null;
}

export function isItemCoveredByMara(
  item: Pick<FinanceItem, 'sponsor' | 'coveredByMara'>
): boolean {
  return Boolean(item.coveredByMara || item.sponsor === 'MARA');
}

export function computeFinanceItemStatus(
  item: FinanceItem,
  todayIso: string = getLocalTodayIso()
): FinanceStatus {
  if (isItemCoveredByMara(item)) {
    return 'MARA Covered';
  }

  const total = safeMoney(item.totalAmount);
  const paid = safeMoney(item.paidAmount);

  if (paid >= total) {
    return 'Paid';
  }

  if (item.dueDate && ISO_DATE_RE.test(item.dueDate) && item.dueDate < todayIso) {
    return 'Overdue';
  }

  if (paid > 0) {
    return 'Partial';
  }

  return 'Unpaid';
}

export function computeFinanceSummary(
  items: FinanceItem[],
  todayIso: string = getLocalTodayIso()
): FinanceSummary {
  const byCategory: Record<FinanceCategory, FinanceCategoryBreakdown> = {
    'Semester Fee': { count: 0, total: 0, paid: 0, due: 0, maraCovered: 0 },
    'Hostel / Accommodation': { count: 0, total: 0, paid: 0, due: 0, maraCovered: 0 },
    'Registration Fee': { count: 0, total: 0, paid: 0, due: 0, maraCovered: 0 },
    Other: { count: 0, total: 0, paid: 0, due: 0, maraCovered: 0 },
  };

  let totalBilled = 0;
  let maraCoveredTotal = 0;
  let selfFundedTotal = 0;
  let selfFundedPaid = 0;
  let overdueCount = 0;
  let unpaidSelfFundedCount = 0;
  const dueCandidates: FinanceItem[] = [];

  for (const item of items) {
    const total = safeMoney(item.totalAmount);
    const paidClamped = Math.min(safeMoney(item.paidAmount), total);
    const mara = isItemCoveredByMara(item);
    const status = computeFinanceItemStatus(item, todayIso);
    const bucket = byCategory[item.category] ?? byCategory.Other;

    totalBilled += total;
    bucket.count += 1;
    bucket.total += total;

    if (mara) {
      maraCoveredTotal += total;
      bucket.maraCovered += total;
    } else {
      const remaining = Math.max(0, total - paidClamped);
      selfFundedTotal += total;
      selfFundedPaid += paidClamped;
      bucket.paid += paidClamped;
      bucket.due += remaining;

      if (status === 'Overdue') {
        overdueCount += 1;
      }
      if (remaining > 0) {
        unpaidSelfFundedCount += 1;
        if (item.dueDate && ISO_DATE_RE.test(item.dueDate)) {
          dueCandidates.push(item);
        }
      }
    }
  }

  dueCandidates.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  const round2 = (n: number) => Math.round(n * 100) / 100;
  for (const cat of FINANCE_CATEGORIES) {
    byCategory[cat].total = round2(byCategory[cat].total);
    byCategory[cat].paid = round2(byCategory[cat].paid);
    byCategory[cat].due = round2(byCategory[cat].due);
    byCategory[cat].maraCovered = round2(byCategory[cat].maraCovered);
  }

  const roundedSelfFundedTotal = round2(selfFundedTotal);
  const roundedSelfFundedPaid = round2(selfFundedPaid);
  const roundedMaraCoveredTotal = round2(maraCoveredTotal);

  return {
    totalBilled: round2(totalBilled),
    maraCoveredTotal: roundedMaraCoveredTotal,
    selfFundedTotal: roundedSelfFundedTotal,
    selfFundedPaid: roundedSelfFundedPaid,
    selfFundedDue: round2(Math.max(0, roundedSelfFundedTotal - roundedSelfFundedPaid)),
    totalPaidIncludingMara: round2(roundedMaraCoveredTotal + roundedSelfFundedPaid),
    overdueCount,
    unpaidSelfFundedCount,
    upcomingDueItem: dueCandidates[0] ?? null,
    byCategory,
  };
}

export function formatMYR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-RM ${formatted}` : `RM ${formatted}`;
}

export function validateFinanceDraft(draft: Partial<FinanceItem>): string[] {
  const errors: string[] = [];

  if (!draft.title?.trim()) {
    errors.push('Title is required.');
  }
  if (!draft.category || !FINANCE_CATEGORIES.includes(draft.category)) {
    errors.push('Select a valid fee category.');
  }
  if (!draft.semester?.trim()) {
    errors.push('Semester is required.');
  }
  if (
    typeof draft.totalAmount !== 'number' ||
    !Number.isFinite(draft.totalAmount) ||
    draft.totalAmount < 0
  ) {
    errors.push('Total amount must be 0 or greater.');
  }
  if (
    typeof draft.paidAmount !== 'number' ||
    !Number.isFinite(draft.paidAmount) ||
    draft.paidAmount < 0
  ) {
    errors.push('Paid amount must be 0 or greater.');
  }
  if (
    draft.dueDate !== undefined &&
    draft.dueDate !== '' &&
    !ISO_DATE_RE.test(draft.dueDate)
  ) {
    errors.push('Due date must be in YYYY-MM-DD format.');
  }

  return errors;
}

export function buildFinanceDueCalendarEvent(
  item: FinanceItem,
  nowIso: string = new Date().toISOString()
): CalendarEvent | null {
  if (!item.dueDate || !ISO_DATE_RE.test(item.dueDate)) {
    return null;
  }

  const total = safeMoney(item.totalAmount);
  const paid = Math.min(safeMoney(item.paidAmount), total);
  const remaining = Math.max(0, total - paid);
  const mara = isItemCoveredByMara(item);

  const noteParts = [
    item.category,
    item.semester,
    mara ? 'Covered by MARA' : `Balance due: ${formatMYR(remaining)}`,
  ];
  if (item.notes?.trim()) {
    noteParts.push(item.notes.trim());
  }

  return {
    id: `fin-due-${item.id}`,
    title: `[Fee Due] ${item.title}`,
    type: 'Other',
    date: item.dueDate,
    allDay: true,
    notes: noteParts.join(' • '),
    updatedAt: nowIso,
  };
}
