import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FINANCE_PREFS,
  FINANCE_CATEGORIES,
  FINANCE_SPONSORS,
  INTERNATIONAL_SST_RATE,
  UBIS_PROGRAMME_FEES,
  UNIKL_FINANCE_PORTAL_URL,
  buildFinanceDueCalendarEvent,
  computeFinanceItemStatus,
  computeFinanceSummary,
  formatMYR,
  isItemCoveredByMara,
  matchUbisProgramme,
  validateFinanceDraft,
} from '../.tmp-test/lib/financeHelper.js';

test('UBIS_PROGRAMME_FEES contains all 9 verified programmes with exact fee totals', () => {
  assert.equal(UBIS_PROGRAMME_FEES.length, 9);
  assert.equal(FINANCE_CATEGORIES.length, 4);
  assert.equal(FINANCE_SPONSORS.length, 5);
  assert.equal(UNIKL_FINANCE_PORTAL_URL, 'https://online2.unikl.edu.my/');
  assert.equal(INTERNATIONAL_SST_RATE, 0.06);
  assert.equal(DEFAULT_FINANCE_PREFS.studentType, 'local');

  const fintech = UBIS_PROGRAMME_FEES.find((p) => p.id === 'ubis-fintech');
  assert.equal(fintech?.localPerSemester, 11700);
  assert.equal(fintech?.localTotal, 70200);
  assert.equal(fintech?.internationalPerSemester, 15210);
  assert.equal(fintech?.internationalTotal, 91260);

  const acc = UBIS_PROGRAMME_FEES.find((p) => p.id === 'ubis-acc');
  assert.equal(acc?.localPerSemester, 7458);
  assert.equal(acc?.localTotal, 51996);
  assert.equal(acc?.internationalPerSemester, 9657);
  assert.equal(acc?.internationalTotal, 67599);

  const ae = UBIS_PROGRAMME_FEES.find((p) => p.id === 'ubis-ae');
  assert.equal(ae?.localPerSemester, 8450);
  assert.equal(ae?.localTotal, 50700);
  assert.equal(ae?.internationalPerSemester, 10500);
  assert.equal(ae?.internationalTotal, 63480);
});

test('matchUbisProgramme matches exact, ID, and fuzzy student profile strings', () => {
  assert.equal(matchUbisProgramme('Bachelor of Financial Technology')?.id, 'ubis-fintech');
  assert.equal(matchUbisProgramme('Bachelor in Accounting (Hons)')?.id, 'ubis-acc');
  assert.equal(matchUbisProgramme('Islamic Finance')?.id, 'ubis-if');
  assert.equal(matchUbisProgramme('Foundation in Business')?.id, 'ubis-fib');
  assert.equal(matchUbisProgramme('ubis-tpd')?.id, 'ubis-tpd');
  assert.equal(matchUbisProgramme('BBA Marketing')?.id, 'ubis-bba-mkt');
  assert.equal(matchUbisProgramme('Unrelated Engineering Degree'), null);
  assert.equal(matchUbisProgramme(''), null);
});

test('MARA-covered items never inflate selfFundedDue and status is computed accurately', () => {
  const maraItem = {
    id: 'f-mara',
    title: 'Tuition Fee Oct 2026',
    category: 'Semester Fee',
    semester: 'Oct 2026',
    totalAmount: 11700,
    paidAmount: 0,
    sponsor: 'MARA',
    coveredByMara: true,
    dueDate: '2026-11-01',
  };
  const paidHostel = {
    id: 'f-hostel',
    title: 'Hostel Rental',
    category: 'Hostel / Accommodation',
    semester: 'Oct 2026',
    totalAmount: 1200,
    paidAmount: 1200,
    sponsor: 'Self-Sponsored',
    dueDate: '2026-10-15',
  };
  const partialReg = {
    id: 'f-reg',
    title: 'Registration Fee',
    category: 'Registration Fee',
    semester: 'Oct 2026',
    totalAmount: 500,
    paidAmount: 200,
    sponsor: 'Self-Sponsored',
    dueDate: '2026-12-30',
  };
  const overdueOther = {
    id: 'f-overdue',
    title: 'Club & Lab Fee',
    category: 'Other',
    semester: 'Oct 2026',
    totalAmount: 300,
    paidAmount: 0,
    sponsor: 'Self-Sponsored',
    dueDate: '2026-12-01',
  };

  assert.equal(isItemCoveredByMara(maraItem), true);
  assert.equal(computeFinanceItemStatus(maraItem, '2026-12-23'), 'MARA Covered');
  assert.equal(computeFinanceItemStatus(paidHostel, '2026-12-23'), 'Paid');
  assert.equal(computeFinanceItemStatus(partialReg, '2026-12-23'), 'Partial');
  assert.equal(computeFinanceItemStatus(overdueOther, '2026-12-23'), 'Overdue');

  const summary = computeFinanceSummary(
    [maraItem, paidHostel, partialReg, overdueOther],
    '2026-12-23'
  );
  assert.equal(summary.totalBilled, 13700);
  assert.equal(summary.maraCoveredTotal, 11700);
  assert.equal(summary.selfFundedTotal, 2000);
  assert.equal(summary.selfFundedPaid, 1400);
  assert.equal(summary.selfFundedDue, 600);
  assert.equal(summary.totalPaidIncludingMara, 13100);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.unpaidSelfFundedCount, 2);
  assert.equal(summary.upcomingDueItem?.id, 'f-overdue');
  assert.equal(summary.byCategory['Semester Fee'].maraCovered, 11700);
  assert.equal(summary.byCategory['Semester Fee'].due, 0);
  assert.equal(summary.byCategory['Registration Fee'].due, 300);
});

test('formatMYR, validateFinanceDraft, and buildFinanceDueCalendarEvent work as expected', () => {
  assert.equal(formatMYR(11700), 'RM 11,700.00');
  assert.equal(formatMYR(-50.5), '-RM 50.50');
  assert.equal(formatMYR(Number.NaN), 'RM 0.00');

  assert.ok(validateFinanceDraft({}).length >= 5);
  assert.deepEqual(
    validateFinanceDraft({
      title: 'Semester Fee',
      category: 'Semester Fee',
      semester: 'Oct 2026',
      totalAmount: 6000,
      paidAmount: 0,
      dueDate: '2027-01-15',
    }),
    []
  );

  const event = buildFinanceDueCalendarEvent(
    {
      id: 'abc',
      title: 'Registration Fee',
      category: 'Registration Fee',
      semester: 'Oct 2026',
      totalAmount: 500,
      paidAmount: 200,
      sponsor: 'Self-Sponsored',
      dueDate: '2027-01-15',
    },
    '2026-12-23T00:00:00.000Z'
  );
  assert.equal(event?.id, 'fin-due-abc');
  assert.equal(event?.date, '2027-01-15');
  assert.equal(event?.allDay, true);
  assert.ok(event?.notes?.includes('RM 300.00'));

  assert.equal(
    buildFinanceDueCalendarEvent({
      id: 'no-date',
      title: 'No Date Fee',
      category: 'Other',
      semester: 'Oct 2026',
      totalAmount: 100,
      paidAmount: 0,
      sponsor: 'Self-Sponsored',
    }),
    null
  );
});
