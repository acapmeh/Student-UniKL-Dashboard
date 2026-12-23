import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UNIKL_ACADEMIC_CALENDAR_2027_2028,
  UNIKL_ACADEMIC_CALENDAR_OCT_2026,
  UNIKL_ACADEMIC_CALENDAR_SESSIONS,
  buildSessionMilestoneEvents,
  formatAcademicDateRange,
  getAcademicPhaseDatesInMonth,
  getAcademicPhasesForDate,
  getAllAcademicPhases,
  getCurrentStudyWeekInfo,
  groupAcademicPhasesToSessions,
  mergeMilestoneEventsIdempotently,
  validateAcademicPhaseDraft,
} from '../.tmp-test/lib/academicCalendar.js';

test('UNIKL_ACADEMIC_CALENDAR_2027_2028 encodes all 3 sessions and 22 phases from Table 1a, plus Oct 2026 for 28 total', () => {
  assert.equal(UNIKL_ACADEMIC_CALENDAR_2027_2028.length, 3);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_2027_2028[0].phases.length, 8);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_2027_2028[1].phases.length, 6);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_2027_2028[2].phases.length, 8);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_OCT_2026.length, 1);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_OCT_2026[0].phases.length, 6);
  assert.equal(UNIKL_ACADEMIC_CALENDAR_SESSIONS.length, 4);
  assert.equal(getAllAcademicPhases().length, 28);
});

test('getAcademicPhasesForDate resolves exact boundaries and returns empty outside range', () => {
  const reg = getAcademicPhasesForDate('2027-02-27');
  assert.equal(reg.length, 2);
  assert.equal(reg[0].sessionId, '2026-2027-1');
  assert.equal(reg[0].kind, 'sem-break');
  assert.equal(reg[1].activity, 'New Intake Registration');

  const midBreakStart = getAcademicPhasesForDate('2027-04-19');
  const midBreakEnd = getAcademicPhasesForDate('2027-04-25');
  assert.equal(midBreakStart[0].kind, 'mid-break');
  assert.equal(midBreakEnd[0].kind, 'mid-break');

  const examStart = getAcademicPhasesForDate('2027-06-21');
  const examEnd = getAcademicPhasesForDate('2027-07-04');
  assert.equal(examStart[0].kind, 'exam');
  assert.equal(examEnd[0].kind, 'exam');

  const lastDay = getAcademicPhasesForDate('2028-03-07');
  assert.equal(lastDay.length, 1);
  assert.equal(lastDay[0].kind, 'sem-break');

  assert.deepEqual(getAcademicPhasesForDate('2026-10-11'), []);
  assert.deepEqual(getAcademicPhasesForDate('2028-03-08'), []);
  assert.deepEqual(getAcademicPhasesForDate('invalid'), []);
});

test('getAcademicPhasesForDate returns both overlapping session phases in July and September 2027', () => {
  const julyOverlap = getAcademicPhasesForDate('2027-07-18');
  assert.equal(julyOverlap.length, 2);
  assert.deepEqual(
    julyOverlap.map((p) => p.sessionId),
    ['2026-2027-2', '2026-2027-3']
  );
  assert.equal(julyOverlap[0].kind, 'sem-break');
  assert.equal(julyOverlap[1].kind, 'orientation');

  const sepOverlap = getAcademicPhasesForDate('2027-09-26');
  assert.equal(sepOverlap.length, 2);
  assert.deepEqual(
    sepOverlap.map((p) => p.sessionId),
    ['2026-2027-3', '2027-2028-1']
  );
  assert.equal(sepOverlap[0].kind, 'sem-break');
  assert.equal(sepOverlap[1].kind, 'orientation');
});

test('getAcademicPhaseDatesInMonth maps June 2027 lectures, revision, and final exam accurately', () => {
  const juneMap = getAcademicPhaseDatesInMonth(2027, 5); // 0-indexed June
  assert.equal(juneMap.get('2027-06-15')?.kind, 'lectures');
  assert.equal(juneMap.get('2027-06-16')?.kind, 'revision');
  assert.equal(juneMap.get('2027-06-20')?.kind, 'revision');
  assert.equal(juneMap.get('2027-06-21')?.kind, 'exam');
  assert.equal(juneMap.get('2027-06-30')?.kind, 'exam');
});

test('formatAcademicDateRange formats single-day, same-month, same-year, and cross-year ranges', () => {
  assert.equal(formatAcademicDateRange('2027-02-27', '2027-02-27'), '27 Feb 2027');
  assert.equal(formatAcademicDateRange('2027-04-19', '2027-04-25'), '19 – 25 Apr 2027');
  assert.equal(formatAcademicDateRange('2027-06-21', '2027-07-04'), '21 Jun – 4 Jul 2027');
  assert.equal(formatAcademicDateRange('2027-11-29', '2028-01-14'), '29 Nov 2027 – 14 Jan 2028');
});

test('buildSessionMilestoneEvents and mergeMilestoneEventsIdempotently avoid duplicates on repeat imports', () => {
  const nowIso = '2026-12-22T14:00:00.000Z';
  const incoming = buildSessionMilestoneEvents('2026-2027-2', nowIso);
  assert.equal(incoming.length, 8);
  assert.equal(incoming[0].id, 'acad-2026-2027-2-registration');
  assert.equal(incoming[0].title, '[UniKL Mar 2027] New Intake Registration');
  assert.equal(incoming[6].type, 'Test');

  const existing = [
    {
      id: 'personal-1',
      title: 'Club Meeting',
      type: 'Event',
      date: '2027-03-10',
      allDay: true,
    },
  ];

  const first = mergeMilestoneEventsIdempotently(existing, incoming);
  assert.equal(first.addedCount, 8);
  assert.equal(first.updatedCount, 0);
  assert.equal(first.merged.length, 9);

  const second = mergeMilestoneEventsIdempotently(first.merged, incoming);
  assert.equal(second.addedCount, 0);
  assert.equal(second.updatedCount, 8);
  assert.equal(second.merged.length, 9);
});

test('groupAcademicPhasesToSessions groups custom future sessions chronologically and supports live overrides', () => {
  const custom = [
    ...getAllAcademicPhases(),
    {
      id: '2028-2029-1-exam',
      sessionId: '2028-2029-1',
      sessionLabel: 'MARCH 2028',
      sessionCode: '2028/2029-1',
      sessionShortLabel: 'Mar 2028',
      isShortSem: false,
      activity: 'Final Examination',
      kind: 'exam',
      startDate: '2028-06-20',
      endDate: '2028-07-02',
      durationLabel: '2 weeks',
      color: '#EF4444',
      sortOrder: 30,
    },
  ];
  const sessions = groupAcademicPhasesToSessions(custom);
  assert.equal(sessions.length, 5);
  assert.equal(sessions[4].id, '2028-2029-1');
  assert.equal(getAcademicPhasesForDate('2028-06-25', custom)[0].sessionShortLabel, 'Mar 2028');
  assert.equal(getAcademicPhaseDatesInMonth(2028, 5, custom).get('2028-06-25')?.kind, 'exam');
});

test('getCurrentStudyWeekInfo resolves October 2026 weeks, breaks, Study Week, Final Exam, and Sem Break', () => {
  assert.equal(getCurrentStudyWeekInfo('2026-10-11'), null);

  const w1 = getCurrentStudyWeekInfo('2026-10-12');
  assert.equal(w1?.badgeLabel, 'Week 1');
  assert.equal(w1?.shortLabel, 'Week 1');
  assert.equal(w1?.weekNumber, 1);
  assert.equal(w1?.totalLectureWeeks, 14);
  assert.equal(w1?.sessionId, '2026-2027-1');

  assert.equal(getCurrentStudyWeekInfo('2026-11-29')?.badgeLabel, 'Week 7');
  assert.equal(getCurrentStudyWeekInfo('2026-12-02')?.badgeLabel, 'Mid-Sem Break');
  assert.equal(getCurrentStudyWeekInfo('2026-12-07')?.badgeLabel, 'Week 8');
  assert.equal(getCurrentStudyWeekInfo('2026-12-21')?.badgeLabel, 'Week 10');
  assert.equal(getCurrentStudyWeekInfo('2026-12-23')?.badgeLabel, 'Week 10');
  assert.equal(getCurrentStudyWeekInfo('2026-12-27')?.badgeLabel, 'Week 10');
  assert.equal(getCurrentStudyWeekInfo('2027-01-20')?.badgeLabel, 'Week 14');

  assert.equal(getCurrentStudyWeekInfo('2027-01-25')?.badgeLabel, 'Study Week');
  assert.equal(getCurrentStudyWeekInfo('2027-01-29')?.badgeLabel, 'Study Week');

  assert.equal(getCurrentStudyWeekInfo('2027-01-30')?.badgeLabel, 'Final Exam');
  assert.equal(getCurrentStudyWeekInfo('2027-02-14')?.badgeLabel, 'Final Exam');

  assert.equal(getCurrentStudyWeekInfo('2027-02-15')?.badgeLabel, 'Sem Break');
  assert.equal(getCurrentStudyWeekInfo('2027-02-28')?.badgeLabel, 'Sem Break');
});

test('validateAcademicPhaseDraft validates required fields and date ordering', () => {
  assert.ok(validateAcademicPhaseDraft({}).length >= 5);
  assert.deepEqual(
    validateAcademicPhaseDraft({
      sessionId: '2028-2029-1',
      sessionLabel: 'MARCH 2028',
      sessionShortLabel: 'Mar 2028',
      activity: 'Lectures',
      kind: 'lectures',
      startDate: '2028-04-10',
      endDate: '2028-04-01',
      durationLabel: '1 week',
    }),
    ['End date must be on or after start date.']
  );
  assert.deepEqual(
    validateAcademicPhaseDraft({
      sessionId: '2028-2029-1',
      sessionLabel: 'MARCH 2028',
      sessionShortLabel: 'Mar 2028',
      activity: 'Lectures',
      kind: 'lectures',
      startDate: '2028-04-01',
      endDate: '2028-05-15',
      durationLabel: '7 weeks',
    }),
    []
  );
});
