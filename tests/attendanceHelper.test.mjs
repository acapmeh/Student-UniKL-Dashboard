import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIKL_LINK_PACKAGE_ID,
  UNIKL_LINK_PLAY_STORE_URL,
  UNIKL_LINK_IOS_APP_STORE_URL,
  UNIKL_ATTENDANCE_MIN_PERCENT,
  normalizeCourseCode,
  buildAttendanceRecordId,
  buildTestQrPayload,
  parseQrAttendancePayload,
  matchQrToTimetable,
  generateScheduledSessions,
  computeSubjectAttendanceSummaries,
  buildUniKlLinkLaunchPlan,
  extractSafeHttpsUrl,
  formatAttendanceDisplayDate,
} from '../.tmp-test/lib/attendanceHelper.js';

const SAMPLE_CLASSES = [
  {
    id: 'class-mon-1',
    code: 'CSD 201',
    subject: 'Data Structures & Algorithms',
    classType: 'Lecture',
    lecturer: 'Ts. Dr. Rahim',
    room: '0.17 Lecture Theatre',
    day: 0, // Monday
    startTime: '10:30',
    endTime: '12:30',
    color: '#fca5a5',
  },
  {
    id: 'class-mon-2',
    code: 'CSD201',
    subject: 'Data Structures & Algorithms',
    classType: 'Computer Lab',
    lecturer: 'Ts. Dr. Rahim',
    room: '6.39 Computer Lab',
    day: 0, // Monday
    startTime: '14:30',
    endTime: '16:30',
    color: '#fca5a5',
  },
  {
    id: 'class-thu-1',
    code: 'BUS 201',
    subject: 'Technopreneurship & Management',
    classType: 'Lecture',
    lecturer: 'Prof. Madya Dr. Hisham',
    room: '0.17 Lecture Theatre',
    day: 3, // Thursday
    startTime: '10:00',
    endTime: '12:00',
    color: '#93c5fd',
  },
  {
    id: 'class-thu-2',
    code: 'INE 301',
    subject: 'Innovation and Entrepreneurship',
    classType: 'Tutorial',
    lecturer: 'Madam Faridah',
    room: '3.46 Classroom A',
    day: 3, // Thursday
    startTime: '14:00',
    endTime: '16:00',
    color: '#86efac',
  },
];

test('exports expected UniKL constants', () => {
  assert.equal(UNIKL_LINK_PACKAGE_ID, 'my.edu.unikl.uniklconnect');
  assert.equal(
    UNIKL_LINK_PLAY_STORE_URL,
    'https://play.google.com/store/apps/details?id=my.edu.unikl.uniklconnect'
  );
  assert.equal(
    UNIKL_LINK_IOS_APP_STORE_URL,
    'https://apps.apple.com/my/app/unikl-link/id1534208220'
  );
  assert.equal(UNIKL_ATTENDANCE_MIN_PERCENT, 80);
});

test('normalizeCourseCode trims, uppercases, and strips spaces', () => {
  assert.equal(normalizeCourseCode('csd 201'), 'CSD201');
  assert.equal(normalizeCourseCode('  BUS   20103 '), 'BUS20103');
  assert.equal(normalizeCourseCode('INE301'), 'INE301');
});

test('buildAttendanceRecordId formats deterministic record id', () => {
  assert.equal(
    buildAttendanceRecordId('class-mon-1', '2026-12-07'),
    'att-class-mon-1-2026-12-07'
  );
});

test('buildTestQrPayload and parseQrAttendancePayload round-trip structured JSON, URL params, opaque tokens, and reject blanks', () => {
  const blankRes = parseQrAttendancePayload('   ');
  assert.equal(blankRes.kind, 'invalid');
  assert.ok(blankRes.reason.length > 0);

  const payload = buildTestQrPayload(SAMPLE_CLASSES[0], '2026-12-07');
  const parsedJson = parseQrAttendancePayload(payload);
  assert.equal(parsedJson.kind, 'structured');
  assert.equal(parsedJson.classId, 'class-mon-1');
  assert.equal(parsedJson.code, 'CSD 201');
  assert.equal(parsedJson.date, '2026-12-07');
  assert.equal(parsedJson.classType, 'Lecture');
  assert.match(parsedJson.fingerprint, /^[0-9a-f]{8}$/);

  const parsedUrl = parseQrAttendancePayload(
    'https://unikl.edu.my/att?classId=class-thu-1&code=BUS+201&date=2026-12-10&startTime=10:00&endTime=12:00'
  );
  assert.equal(parsedUrl.kind, 'structured');
  assert.equal(parsedUrl.classId, 'class-thu-1');
  assert.equal(parsedUrl.code, 'BUS 201');
  assert.equal(parsedUrl.date, '2026-12-10');

  const opaque1 = parseQrAttendancePayload('UNIKL-ATT-SESSION-99887766');
  const opaque2 = parseQrAttendancePayload('UNIKL-ATT-SESSION-99887766');
  assert.equal(opaque1.kind, 'opaque-token');
  assert.match(opaque1.fingerprint, /^[0-9a-f]{8}$/);
  assert.equal(opaque1.fingerprint, opaque2.fingerprint);
});

test('matchQrToTimetable resolves invalid, structured (by id, code, fallback), and opaque-token time windows', () => {
  // 2026-12-10 is Thursday (day=3)
  const invalidParsed = parseQrAttendancePayload('');
  const invalidMatch = matchQrToTimetable(
    invalidParsed,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 10, 30, 0)
  );
  assert.equal(invalidMatch.matched, false);
  assert.equal(invalidMatch.entry, null);
  assert.equal(invalidMatch.candidates.length, SAMPLE_CLASSES.length);

  // Structured match by classId
  const structuredById = parseQrAttendancePayload(
    buildTestQrPayload(SAMPLE_CLASSES[0], '2026-12-07')
  );
  const matchById = matchQrToTimetable(
    structuredById,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 10, 30, 0)
  );
  assert.equal(matchById.matched, true);
  assert.equal(matchById.entry?.id, 'class-mon-1');
  assert.equal(matchById.sessionDate, '2026-12-07');

  // Structured fallback when not in classes
  const unknownStructured = parseQrAttendancePayload(
    JSON.stringify({
      app: 'unikl-hub-att',
      v: 1,
      classId: 'ext-99',
      code: 'MPU 3113',
      subject: 'Hubungan Etnik',
      lecturer: 'Dr. Ali',
      room: 'Hall A',
      date: '2026-12-10',
      startTime: '08:00',
      endTime: '10:00',
    })
  );
  const fallbackMatch = matchQrToTimetable(
    unknownStructured,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 8, 15, 0)
  );
  assert.equal(fallbackMatch.matched, true);
  assert.equal(fallbackMatch.entry?.id, 'ext-99');
  assert.equal(fallbackMatch.entry?.code, 'MPU 3113');
  assert.equal(fallbackMatch.sessionDate, '2026-12-10');

  // Opaque token: live class (Thu 10:30 -> class-thu-1 10:00-12:00)
  const opaque = parseQrAttendancePayload('OFFICIAL-UNIKL-QR-XYZ');
  const liveMatch = matchQrToTimetable(
    opaque,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 10, 30, 0)
  );
  assert.equal(liveMatch.matched, true);
  assert.equal(liveMatch.entry?.id, 'class-thu-1');
  assert.equal(liveMatch.matchReason, 'live-class');
  assert.equal(liveMatch.sessionDate, '2026-12-10');

  // Opaque token: upcoming soon within 30m (Thu 09:40 -> class-thu-1 10:00-12:00)
  const upcomingMatch = matchQrToTimetable(
    opaque,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 9, 40, 0)
  );
  assert.equal(upcomingMatch.matched, true);
  assert.equal(upcomingMatch.entry?.id, 'class-thu-1');
  assert.equal(upcomingMatch.matchReason, 'upcoming-soon');

  // Opaque token: recently ended within 20m (Thu 12:15 -> class-thu-1 ended 12:00)
  const endedMatch = matchQrToTimetable(
    opaque,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 12, 15, 0)
  );
  assert.equal(endedMatch.matched, true);
  assert.equal(endedMatch.entry?.id, 'class-thu-1');
  assert.equal(endedMatch.matchReason, 'recently-ended');

  // Opaque token: today nearest outside 30m/20m (Thu 08:00 -> class-thu-1 10:00)
  const nearestMatch = matchQrToTimetable(
    opaque,
    SAMPLE_CLASSES,
    new Date(2026, 11, 10, 8, 0, 0)
  );
  assert.equal(nearestMatch.matched, true);
  assert.equal(nearestMatch.entry?.id, 'class-thu-1');
  assert.equal(nearestMatch.matchReason, 'today-nearest');

  // Opaque token: weekend (Sat 2026-12-12) -> manual-select-required
  const weekendMatch = matchQrToTimetable(
    opaque,
    SAMPLE_CLASSES,
    new Date(2026, 11, 12, 10, 30, 0)
  );
  assert.equal(weekendMatch.matched, false);
  assert.equal(weekendMatch.entry, null);
  assert.equal(weekendMatch.matchReason, 'manual-select-required');
});

test('generateScheduledSessions expands Mon-Fri dates cleanly and enforces 180-day cap and bounds', () => {
  // Invalid or reversed range returns empty
  assert.deepEqual(generateScheduledSessions(SAMPLE_CLASSES, 'bad-date', '2026-12-10'), []);
  assert.deepEqual(generateScheduledSessions(SAMPLE_CLASSES, '2026-12-11', '2026-12-10'), []);

  // Mon 2026-12-07 to Thu 2026-12-10: 2 Monday classes + 2 Thursday classes = 4 sessions
  const sessions = generateScheduledSessions(SAMPLE_CLASSES, '2026-12-07', '2026-12-10');
  assert.equal(sessions.length, 4);
  assert.deepEqual(
    sessions.map((s) => `${s.sessionDate}:${s.classId}`),
    [
      '2026-12-07:class-mon-1',
      '2026-12-07:class-mon-2',
      '2026-12-10:class-thu-1',
      '2026-12-10:class-thu-2',
    ]
  );

  // 180-day cap check: 1 class per day (Mon) over 365 days -> at most ceil(180/7) = 26 Mondays
  const singleMon = [SAMPLE_CLASSES[0]];
  const capped = generateScheduledSessions(singleMon, '2026-01-01', '2026-12-31');
  assert.ok(capped.length <= 26);
  assert.ok(capped.length >= 25);
});

test('computeSubjectAttendanceSummaries aggregates by normalized code, handles statuses, risk levels, and 80% counts', () => {
  // Range: Mon 2026-11-30 to Thu 2026-12-10 (2 Mondays -> 4 CSD201 sessions; 2 Thursdays -> 2 BUS201 + 2 INE301)
  const records = [
    // CSD201: 2026-11-30 class-mon-1 Present, class-mon-2 Late; 2026-12-07 class-mon-1 Medical Leave, class-mon-2 Cancelled
    // Held = 3 (1 cancelled excluded), Attended = 3 (Present + Late + Medical Leave) -> 100%, safe
    {
      id: 'att-class-mon-1-2026-11-30',
      classId: 'class-mon-1',
      courseCode: 'CSD 201',
      subject: 'Data Structures & Algorithms',
      lecturer: 'Ts. Dr. Rahim',
      sessionDate: '2026-11-30',
      startTime: '10:30',
      endTime: '12:30',
      status: 'Present',
      source: 'qr',
    },
    {
      id: 'att-class-mon-2-2026-11-30',
      classId: 'class-mon-2',
      courseCode: 'CSD201',
      subject: 'Data Structures & Algorithms',
      lecturer: 'Ts. Dr. Rahim',
      sessionDate: '2026-11-30',
      startTime: '14:30',
      endTime: '16:30',
      status: 'Late',
      source: 'qr',
    },
    {
      id: 'att-class-mon-1-2026-12-07',
      classId: 'class-mon-1',
      courseCode: 'CSD 201',
      subject: 'Data Structures & Algorithms',
      lecturer: 'Ts. Dr. Rahim',
      sessionDate: '2026-12-07',
      startTime: '10:30',
      endTime: '12:30',
      status: 'Medical Leave',
      source: 'leave',
    },
    {
      id: 'att-class-mon-2-2026-12-07',
      classId: 'class-mon-2',
      courseCode: 'CSD201',
      subject: 'Data Structures & Algorithms',
      lecturer: 'Ts. Dr. Rahim',
      sessionDate: '2026-12-07',
      startTime: '14:30',
      endTime: '16:30',
      status: 'Cancelled',
      source: 'manual',
    },
    // BUS201: 1 Present, 1 Unmarked -> 1/2 = 50%, xb_risk, needAttendCount = 4*2 - 5*1 = 3
    {
      id: 'att-class-thu-1-2026-12-03',
      classId: 'class-thu-1',
      courseCode: 'BUS 201',
      subject: 'Technopreneurship & Management',
      lecturer: 'Prof. Madya Dr. Hisham',
      sessionDate: '2026-12-03',
      startTime: '10:00',
      endTime: '12:00',
      status: 'Present',
      source: 'qr',
    },
    // INE301: both Cancelled -> heldSessions = 0, percentage = 100, safe
    {
      id: 'att-class-thu-2-2026-12-03',
      classId: 'class-thu-2',
      courseCode: 'INE 301',
      subject: 'Innovation and Entrepreneurship',
      lecturer: 'Madam Faridah',
      sessionDate: '2026-12-03',
      startTime: '14:00',
      endTime: '16:00',
      status: 'Cancelled',
      source: 'manual',
    },
    {
      id: 'att-class-thu-2-2026-12-10',
      classId: 'class-thu-2',
      courseCode: 'INE 301',
      subject: 'Innovation and Entrepreneurship',
      lecturer: 'Madam Faridah',
      sessionDate: '2026-12-10',
      startTime: '14:00',
      endTime: '16:00',
      status: 'Cancelled',
      source: 'manual',
    },
  ];

  const result = computeSubjectAttendanceSummaries(
    SAMPLE_CLASSES,
    records,
    '2026-11-30',
    '2026-12-10'
  );

  assert.equal(result.totalCourses, 3);
  assert.equal(result.totalAttended, 4);
  assert.equal(result.totalHeld, 5);
  assert.equal(result.overallPercent, 80);

  const byNorm = Object.fromEntries(result.summaries.map((s) => [s.normalizedCode, s]));

  assert.equal(byNorm.CSD201.heldSessions, 3);
  assert.equal(byNorm.CSD201.attendedCount, 3);
  assert.equal(byNorm.CSD201.cancelledCount, 1);
  assert.equal(byNorm.CSD201.percentage, 100);
  assert.equal(byNorm.CSD201.riskLevel, 'safe');
  assert.equal(byNorm.CSD201.canMissCount, 0); // 3/4 = 75% < 80%
  assert.equal(byNorm.CSD201.needAttendCount, 0);

  assert.equal(byNorm.BUS201.heldSessions, 2);
  assert.equal(byNorm.BUS201.attendedCount, 1);
  assert.equal(byNorm.BUS201.unmarkedCount, 1);
  assert.equal(byNorm.BUS201.percentage, 50);
  assert.equal(byNorm.BUS201.riskLevel, 'xb_risk');
  assert.equal(byNorm.BUS201.canMissCount, 0);
  assert.equal(byNorm.BUS201.needAttendCount, 3); // (1+3)/(2+3) = 4/5 = 80%

  assert.equal(byNorm.INE301.heldSessions, 0);
  assert.equal(byNorm.INE301.cancelledCount, 2);
  assert.equal(byNorm.INE301.percentage, 100);
  assert.equal(byNorm.INE301.riskLevel, 'safe');
});

test('computeSubjectAttendanceSummaries flags 80..84.99% as warning and computes canMissCount', () => {
  // 4 Mondays (2026-11-16..2026-12-07) -> 5 sessions if we use 5 Mondays (2026-11-09..2026-12-07)
  // 4 Present + 1 Absent = 4/5 = 80% -> warning, canMissCount = 0
  const monOnly = [SAMPLE_CLASSES[0]];
  const dates = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'];
  const recs = dates.map((d, idx) => ({
    id: `att-class-mon-1-${d}`,
    classId: 'class-mon-1',
    courseCode: 'CSD 201',
    subject: 'Data Structures & Algorithms',
    lecturer: 'Ts. Dr. Rahim',
    sessionDate: d,
    startTime: '10:30',
    endTime: '12:30',
    status: idx === 4 ? 'Absent' : 'Present',
    source: 'qr',
  }));
  const res = computeSubjectAttendanceSummaries(monOnly, recs, '2026-11-09', '2026-12-07');
  assert.equal(res.summaries[0].percentage, 80);
  assert.equal(res.summaries[0].riskLevel, 'warning');
  assert.equal(res.summaries[0].canMissCount, 0);
  assert.equal(res.summaries[0].needAttendCount, 0);

  // 5 Present + 0 Absent -> 5/5 = 100%, canMissCount = 1 (5/6 = 83.33% >= 80%)
  const allPresent = recs.map((r) => ({ ...r, status: 'Present' }));
  const resAll = computeSubjectAttendanceSummaries(monOnly, allPresent, '2026-11-09', '2026-12-07');
  assert.equal(resAll.summaries[0].percentage, 100);
  assert.equal(resAll.summaries[0].riskLevel, 'safe');
  assert.equal(resAll.summaries[0].canMissCount, 1);
});

test('buildUniKlLinkLaunchPlan returns platform-appropriate launch plans', () => {
  const android = buildUniKlLinkLaunchPlan('android');
  assert.equal(android.isIntent, true);
  assert.ok(android.url.startsWith('intent://'));
  assert.ok(android.url.includes('my.edu.unikl.uniklconnect'));
  assert.ok(android.label.length > 0);

  const ios = buildUniKlLinkLaunchPlan('ios');
  assert.equal(ios.isIntent, false);
  assert.equal(ios.url, UNIKL_LINK_IOS_APP_STORE_URL);
  assert.ok(ios.label.length > 0);

  const desktop = buildUniKlLinkLaunchPlan('desktop');
  assert.equal(desktop.isIntent, false);
  assert.equal(desktop.url, UNIKL_LINK_PLAY_STORE_URL);
  assert.ok(desktop.label.length > 0);
});

test('formatAttendanceDisplayDate formats YYYY-MM-DD without timezone drift', () => {
  assert.equal(formatAttendanceDisplayDate('2026-12-10'), '10 Dec 2026 (Thu)');
  assert.equal(formatAttendanceDisplayDate('2026-12-07'), '7 Dec 2026 (Mon)');
  assert.equal(formatAttendanceDisplayDate(''), '');
});

test('extractSafeHttpsUrl accepts only valid https URLs and rejects unsafe schemes or non-URLs', () => {
  assert.equal(
    extractSafeHttpsUrl('  https://online1.unikl.edu.my/att?id=1  '),
    'https://online1.unikl.edu.my/att?id=1'
  );
  assert.equal(
    extractSafeHttpsUrl('https://forms.office.com/r/abc'),
    'https://forms.office.com/r/abc'
  );
  assert.equal(extractSafeHttpsUrl('http://example.com/att'), null);
  assert.equal(extractSafeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(extractSafeHttpsUrl('data:text/html,hi'), null);
  assert.equal(extractSafeHttpsUrl('{"app":"unikl-hub-att"}'), null);
  assert.equal(extractSafeHttpsUrl('UNIKL-OPAQUE-123'), null);
  assert.equal(extractSafeHttpsUrl('   '), null);
});

test('parseQrAttendancePayload and matchQrToTimetable natively support UniKL ECITIE JSON QR payloads and match by QR datetime', () => {
  const realEcitiePayload = JSON.stringify({
    attendanceType: 'class',
    session: '3931531',
    datetime: '11/12/2026 10:23:32',
  });

  const parsed = parseQrAttendancePayload(realEcitiePayload);
  assert.equal(parsed.kind, 'unikl-ecitie');
  assert.equal(parsed.ecitie.attendanceType, 'class');
  assert.equal(parsed.ecitie.sessionId, '3931531');
  assert.equal(parsed.ecitie.datetimeRaw, '11/12/2026 10:23:32');
  assert.equal(parsed.ecitie.date, '2026-12-11');
  assert.equal(parsed.ecitie.time, '10:23');

  const friClasses = [
    ...SAMPLE_CLASSES,
    {
      id: 'class-fri-ieb',
      code: 'IEB20603',
      subject: 'DATABASE MANAGEMENT SYSTEMS',
      classType: 'Lecture',
      lecturer: 'JAWAHIR BINTI CHE MUSTAPHA @ YUSUF',
      room: 'Online MS Teams',
      day: 4, // Friday
      startTime: '10:00',
      endTime: '11:00',
      color: '#93c5fd',
    },
    {
      id: 'class-fri-later',
      code: 'EIB11103',
      subject: 'BUSINESS STATISTICS',
      classType: 'Lecture',
      lecturer: 'Madam Wan',
      room: 'Room 101',
      day: 4, // Friday
      startTime: '15:00',
      endTime: '17:00',
      color: '#86efac',
    },
  ];

  // Even when user uploads screenshot at 16:45 later that Friday, QR datetime (10:23:32) matches 10:00-11:00 live-class!
  const afternoonNow = new Date(2026, 11, 11, 16, 45, 0);
  const matchRes = matchQrToTimetable(parsed, friClasses, afternoonNow);
  assert.equal(matchRes.matched, true);
  assert.equal(matchRes.matchReason, 'live-class');
  assert.equal(matchRes.entry?.id, 'class-fri-ieb');
  assert.equal(matchRes.sessionDate, '2026-12-11');
  assert.equal(matchRes.ecitieMeta?.sessionId, '3931531');
});

test('computeSubjectAttendanceSummaries uses exact UniKL Link % and Portal % Absent when portalMeta is present', () => {
  const ikbRecords = Array.from({ length: 15 }, (_, idx) => ({
    id: `portal-ikb-${idx}`,
    classId: 'class-thu-1',
    courseCode: 'IKB10304',
    subject: 'IT SECURITY',
    lecturer: 'DELINA BEH MEI YIN',
    sessionDate: idx === 14 ? '2026-12-10' : `2026-10-${String(idx + 10).padStart(2, '0')}`,
    startTime: '09:00',
    endTime: '11:00',
    status: idx === 7 || idx === 8 ? 'Absent' : 'Present',
    source: 'portal',
  }));
  const iebRecords = Array.from({ length: 15 }, (_, idx) => ({
    id: `portal-ieb-${idx}`,
    classId: 'class-mon-1',
    courseCode: 'IEB20603',
    subject: 'DATABASE MANAGEMENT SYSTEMS',
    lecturer: 'JAWAHIR',
    sessionDate: idx === 14 ? '2026-12-08' : `2026-10-${String(idx + 11).padStart(2, '0')}`,
    startTime: '09:00',
    endTime: '11:00',
    status: idx < 7 ? 'Present' : 'Absent',
    source: 'portal',
  }));
  const postSyncQr = {
    id: 'qr-ikb-new',
    classId: 'class-thu-1',
    courseCode: 'IKB10304',
    subject: 'IT SECURITY',
    lecturer: 'DELINA BEH MEI YIN',
    sessionDate: '2026-12-14',
    startTime: '09:00',
    endTime: '11:00',
    status: 'Present',
    source: 'qr',
  };

  const portalMeta = {
    version: 1,
    semesterCode: '2026/2027-1',
    semesterLabel: 'October 2026',
    syncedAt: '2026-12-11T07:00:00.000Z',
    subjects: {
      IKB10304: {
        code: 'IKB10304',
        normalizedCode: 'IKB10304',
        name: 'IT SECURITY',
        lecturer: 'DELINA BEH MEI YIN',
        totalAbsent: 2,
        totalSession: 20,
        portalAbsentPercent: 10,
        recordedSessions: 15,
        attendedSessions: 13,
        latestSessionDate: '2026-12-10',
      },
      IEB20603: {
        code: 'IEB20603',
        normalizedCode: 'IEB20603',
        name: 'DATABASE MANAGEMENT SYSTEMS',
        lecturer: 'JAWAHIR',
        totalAbsent: 8,
        totalSession: 21,
        portalAbsentPercent: 38.1,
        recordedSessions: 15,
        attendedSessions: 7,
        latestSessionDate: '2026-12-08',
      },
    },
  };

  // Without post-sync QR: exact UniKL Link % (13/15 = 86.67%, 7/15 = 46.67%)
  const resExact = computeSubjectAttendanceSummaries(
    [],
    [...ikbRecords, ...iebRecords],
    '2026-10-12',
    '2026-12-11',
    portalMeta
  );
  const byCodeExact = Object.fromEntries(resExact.summaries.map((s) => [s.normalizedCode, s]));
  assert.equal(byCodeExact.IKB10304.portalSynced, true);
  assert.equal(byCodeExact.IKB10304.attendedCount, 13);
  assert.equal(byCodeExact.IKB10304.heldSessions, 15);
  assert.equal(byCodeExact.IKB10304.percentage, 86.67);
  assert.equal(byCodeExact.IKB10304.portalAbsentPercent, 10);
  assert.equal(byCodeExact.IKB10304.riskLevel, 'safe');

  assert.equal(byCodeExact.IEB20603.attendedCount, 7);
  assert.equal(byCodeExact.IEB20603.heldSessions, 15);
  assert.equal(byCodeExact.IEB20603.percentage, 46.67);
  assert.equal(byCodeExact.IEB20603.portalAbsentPercent, 38.1);
  assert.equal(byCodeExact.IEB20603.riskLevel, 'xb_risk');

  // With post-sync QR scan (2026-12-14 > 2026-12-10): 14/16 = 87.5%
  const resWithQr = computeSubjectAttendanceSummaries(
    [],
    [...ikbRecords, postSyncQr],
    '2026-10-12',
    '2026-12-14',
    portalMeta
  );
  const ikbQr = resWithQr.summaries.find((s) => s.normalizedCode === 'IKB10304');
  assert.equal(ikbQr.attendedCount, 14);
  assert.equal(ikbQr.heldSessions, 16);
  assert.equal(ikbQr.percentage, 87.5);
});
