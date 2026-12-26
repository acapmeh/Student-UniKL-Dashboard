import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTAL_ATTENDANCE_URL,
  PORTAL_SYNC_HASH_PREFIX,
  PORTAL_SYNC_CODE_PREFIX,
  PENDING_OFFICIAL_SCAN_KEY,
  mapPortalStatusCode,
  parsePortalDateDmyToYmd,
  parsePortalTimeTo24h,
  encodePortalSyncPayload,
  decodePortalSyncPayload,
  extractPortalSyncTokenFromHash,
  parsePastedPortalAttendance,
  mergePortalSyncWithRecords,
  buildPortalSyncBookmarklet,
  findBestReturnScanClass,
} from '../.tmp-test/lib/portalAttendanceSync.js';

const SAMPLE_CLASSES = [
  {
    id: 'cls-ikb-mon',
    code: 'IKB10304',
    subject: 'IT SECURITY',
    classType: 'Lecture',
    lecturer: 'DELINA BEH MEI YIN',
    room: 'Room 301',
    day: 0, // Mon
    startTime: '09:00',
    endTime: '11:00',
    color: '#93c5fd',
  },
  {
    id: 'cls-ikb-thu',
    code: 'IKB 10304',
    subject: 'IT SECURITY',
    classType: 'Lecture',
    lecturer: 'DELINA BEH MEI YIN',
    room: 'Room 302',
    day: 3, // Thu
    startTime: '16:00',
    endTime: '19:00',
    color: '#93c5fd',
  },
  {
    id: 'cls-ieb-tue',
    code: 'IEB20603',
    subject: 'DATABASE MANAGEMENT SYSTEMS',
    classType: 'Lecture',
    lecturer: 'JAWAHIR BINTI CHE MUSTAPHA @ YUSUF',
    room: 'Lab 2',
    day: 1, // Tue
    startTime: '09:00',
    endTime: '11:00',
    color: '#fca5a5',
  },
];

const SAMPLE_PAYLOAD = {
  version: 1,
  semesterCode: '2026/2027-1',
  semesterLabel: 'October 2026',
  studentId: '62218125011',
  syncedAt: '2026-12-11T07:00:00.000Z',
  subjects: [
    {
      code: 'IKB10304',
      name: 'IT SECURITY',
      lecturer: 'DELINA BEH MEI YIN',
      group: 'FT10',
      totalAbsent: 2,
      totalSession: 20,
      portalAbsentPercent: 10,
      sessions: [
        { sessionDate: '2026-10-12', startTime: '09:00', endTime: '11:00', statusCode: 'A', classType: 'Lecture' },
        { sessionDate: '2026-10-15', startTime: '16:00', endTime: '19:00', statusCode: 'A', classType: 'Lecture' },
        { sessionDate: '2026-11-05', startTime: '16:00', endTime: '19:00', statusCode: 'B', classType: 'Lecture' },
        { sessionDate: '2026-12-10', startTime: '16:00', endTime: '19:00', statusCode: 'A', classType: 'Lecture' },
      ],
    },
    {
      code: 'IEB20603',
      name: 'DATABASE MANAGEMENT SYSTEMS',
      lecturer: 'JAWAHIR BINTI CHE MUSTAPHA @ YUSUF',
      group: 'FT10',
      totalAbsent: 8,
      totalSession: 21,
      portalAbsentPercent: 38.1,
      sessions: [
        { sessionDate: '2026-10-13', startTime: '08:30', endTime: '10:30', statusCode: 'A', classType: 'Lecture' },
        { sessionDate: '2026-10-20', startTime: '09:00', endTime: '11:00', statusCode: 'B', classType: 'Lecture' },
        { sessionDate: '2026-12-08', startTime: '09:00', endTime: '11:00', statusCode: 'A', classType: 'Lecture' },
      ],
    },
  ],
};

test('portal constants and status/date/time mappers behave accurately', () => {
  assert.equal(PORTAL_ATTENDANCE_URL, 'https://online1.unikl.edu.my/studAttendance.htm');
  assert.equal(PORTAL_SYNC_HASH_PREFIX, '#portal-sync=');
  assert.equal(PORTAL_SYNC_CODE_PREFIX, 'UNIKL-ATT-V1:');
  assert.equal(PENDING_OFFICIAL_SCAN_KEY, 'unikl_pending_official_scan');

  assert.deepEqual(mapPortalStatusCode('A'), { status: 'Present' });
  assert.deepEqual(mapPortalStatusCode('B'), { status: 'Absent' });
  assert.deepEqual(mapPortalStatusCode('L'), {
    status: 'Medical Leave',
    defaultRemark: 'On Leave (UniKL Portal)',
  });
  assert.deepEqual(mapPortalStatusCode('M'), { status: 'Medical Leave' });

  assert.equal(parsePortalDateDmyToYmd('12/10/2026'), '2026-10-12');
  assert.equal(parsePortalDateDmyToYmd('12-Oct-26'), '2026-10-12');
  assert.equal(parsePortalDateDmyToYmd('2026-12-10'), '2026-12-10');
  assert.equal(parsePortalDateDmyToYmd('31/02/2026'), null);

  assert.equal(parsePortalTimeTo24h('09:00 am'), '09:00');
  assert.equal(parsePortalTimeTo24h('04:00 pm'), '16:00');
  assert.equal(parsePortalTimeTo24h('12:00 pm'), '12:00');
  assert.equal(parsePortalTimeTo24h('12:00 am'), '00:00');
  assert.equal(parsePortalTimeTo24h('19:30'), '19:30');
  assert.equal(parsePortalTimeTo24h('invalid'), null);
});

test('encodePortalSyncPayload and decodePortalSyncPayload round-trip UTF-8 strings and extract from hashes/codes', () => {
  const token = encodePortalSyncPayload(SAMPLE_PAYLOAD);
  assert.ok(token.length > 20);
  assert.ok(!token.includes('=') && !token.includes('+') && !token.includes('/'));

  const decodedRaw = decodePortalSyncPayload(token);
  assert.ok(decodedRaw);
  assert.equal(decodedRaw.semesterCode, '2026/2027-1');
  assert.equal(decodedRaw.semesterLabel, 'October 2026');
  assert.equal(decodedRaw.studentId, '62218125011');
  assert.equal(decodedRaw.subjects.length, 2);
  assert.equal(decodedRaw.subjects[1].lecturer, 'JAWAHIR BINTI CHE MUSTAPHA @ YUSUF');
  assert.equal(decodedRaw.subjects[0].sessions.length, 4);

  assert.equal(
    extractPortalSyncTokenFromHash(`#portal-sync=${token}`),
    token
  );
  assert.equal(extractPortalSyncTokenFromHash('#other=123'), null);

  const decodedPrefixed = decodePortalSyncPayload(`${PORTAL_SYNC_CODE_PREFIX}${token}`);
  assert.ok(decodedPrefixed);
  assert.equal(decodedPrefixed.subjects[0].code, 'IKB10304');

  const decodedHash = decodePortalSyncPayload(`https://unikl-hub.vercel.app/attendance/#portal-sync=${token}`);
  assert.ok(decodedHash);
  assert.equal(decodedHash.subjects[1].code, 'IEB20603');

  assert.equal(decodePortalSyncPayload('not-valid-base64!!!'), null);
});

test('parsePastedPortalAttendance parses sync code, ECITIE summary table, and ECITIE subject detail rows', () => {
  const token = encodePortalSyncPayload(SAMPLE_PAYLOAD);
  const codeRes = parsePastedPortalAttendance(`${PORTAL_SYNC_CODE_PREFIX}${token}`);
  assert.equal(codeRes.ok, true);
  assert.equal(codeRes.format, 'sync-code');
  assert.equal(codeRes.payload.subjects.length, 2);

  // Real innerText shape copied from ECITIE studAttendance.htm summary
  const summaryPaste = `
# Code Name % Absent
1 EHB20403 FINANCIAL MARKET AND INSTITUTIONS 8
2 EIB11103 BUSINESS STATISTICS 0
3 IEB20603 DATABASE MANAGEMENT SYSTEMS 38
4 IKB10304 IT SECURITY 10
5 WKD10201 KOREAN LANGUAGE 2 0
  `;
  const summaryRes = parsePastedPortalAttendance(summaryPaste, '2026-12-11T07:10:00.000Z');
  assert.equal(summaryRes.ok, true);
  assert.equal(summaryRes.format, 'portal-summary');
  assert.equal(summaryRes.payload.subjects.length, 5);
  assert.equal(summaryRes.payload.subjects[2].code, 'IEB20603');
  assert.equal(summaryRes.payload.subjects[2].portalAbsentPercent, 38);
  assert.equal(summaryRes.payload.subjects[2].summaryOnly, true);

  // Real ECITIE subject detail copy (mix of tab-separated rows AND <select> dumped options!)
  const detailPaste = `
Code : IKB10304
Name : IT SECURITY
Lecturer : DELINA BEH MEI YIN
Group : FT10
Semester : 2026/2027-1
Total Absent : 2
Total Session : 20
% Absent : 10.00
# Session Day Start Time End Time Status
12/10/2026\tMon\t09:00 am\t11:00 am\tPresent
15/10/2026\tThu\t04:00 pm\t07:00 pm\tPresent
19/10/2026\tMon\t09:00 am\t11:00 am\tPresent
22/10/2026\tThu\t04:00 pm\t07:00 pm\tPresent
26/10/2026\tMon\t09:00 am\t11:00 am\tPresent
29/10/2026\tThu\t04:00 pm\t07:00 pm\tPresent
02/11/2026\tMon\t09:00 am\t11:00 am\tPresent
05/11/2026\tThu\t04:00 pm\t07:00 pm\tAbsent
09/11/2026\tMon\t09:00 am\t11:00 am\tAbsent
12/11/2026\tThu\t04:00 pm\t07:00 pm\tPresent
16/11/2026\tMon\t09:00 am\t11:00 am\tPresent
19/11/2026\tThu\t04:00 pm\t07:00 pm\tPresent
26/11/2026\tThu\t04:00 pm\t07:00 pm\tPresent
07/12/2026\tMon\t09:00 am\t11:00 am\tPresent
10/12/2026\tThu\t04:00 pm\t07:00 pm\tPresent
  `;
  const detailRes = parsePastedPortalAttendance(detailPaste, '2026-12-11T07:10:00.000Z');
  assert.equal(detailRes.ok, true);
  assert.equal(detailRes.format, 'portal-detail');
  assert.equal(detailRes.payload.subjects.length, 1);
  const subj = detailRes.payload.subjects[0];
  assert.equal(subj.code, 'IKB10304');
  assert.equal(subj.totalAbsent, 2);
  assert.equal(subj.totalSession, 20);
  assert.equal(subj.portalAbsentPercent, 10);
  assert.equal(subj.sessions.length, 15);
  assert.equal(subj.sessions.filter((s) => s.statusCode === 'A').length, 13);
  assert.equal(subj.sessions.filter((s) => s.statusCode === 'B').length, 2);

  // Edge case: reject innerText where <select> dumped all 6 options without selected value
  const dumpedSelectText = `
Code : IKB10304
12/10/2026
Mon
09:00 am
11:00 am
Not yet updated
Present
Absent
On Leave
Medical Leave
-
  `;
  const ambiguousRes = parsePastedPortalAttendance(dumpedSelectText);
  assert.equal(ambiguousRes.ok, false);
});

test('mergePortalSyncWithRecords applies Smart Merge, preserves remarks & post-sync QR scans, and stays idempotent', () => {
  const existingRecords = [
    // Local record on a date covered by Portal (has user remark -> remark must survive!)
    {
      id: 'att-cls-ikb-thu-2026-11-05',
      classId: 'cls-ikb-thu',
      courseCode: 'IKB 10304',
      subject: 'IT SECURITY',
      lecturer: 'DELINA BEH MEI YIN',
      sessionDate: '2026-11-05',
      startTime: '16:00',
      endTime: '19:00',
      status: 'Present',
      source: 'manual',
      remark: 'Clinic MC submitted',
      updatedAt: '2026-11-05T12:00:00.000Z',
    },
    // Newer local QR scan after latest synced date (2026-12-10) -> must stay!
    {
      id: 'att-cls-ikb-mon-2026-12-14',
      classId: 'cls-ikb-mon',
      courseCode: 'IKB 10304',
      subject: 'IT SECURITY',
      lecturer: 'DELINA BEH MEI YIN',
      sessionDate: '2026-12-14',
      startTime: '09:00',
      endTime: '11:00',
      status: 'Present',
      source: 'qr',
      scannedAt: '2026-12-14T09:02:00.000Z',
      updatedAt: '2026-12-14T09:02:00.000Z',
    },
    // Unsynced subject record -> must remain untouched!
    {
      id: 'att-cls-wkd-2026-12-09',
      classId: 'cls-wkd',
      courseCode: 'WKD10201',
      subject: 'KOREAN LANGUAGE 2',
      lecturer: 'Lee Seonsaengnim',
      sessionDate: '2026-12-09',
      startTime: '10:00',
      endTime: '12:00',
      status: 'Present',
      source: 'manual',
      updatedAt: '2026-12-09T10:00:00.000Z',
    },
  ];

  const first = mergePortalSyncWithRecords(existingRecords, SAMPLE_CLASSES, SAMPLE_PAYLOAD);
  assert.equal(first.stats.subjectCount, 2);
  assert.equal(first.stats.sessionCount, 7);

  // Official portal overwrote status on 2026-11-05 to Absent, set source='portal', preserved remark
  const nov5 = first.mergedRecords.find(
    (r) => r.courseCode.replace(/\s+/g, '') === 'IKB10304' && r.sessionDate === '2026-11-05'
  );
  assert.ok(nov5);
  assert.equal(nov5.status, 'Absent');
  assert.equal(nov5.source, 'portal');
  assert.equal(nov5.remark, 'Clinic MC submitted');
  assert.equal(nov5.classId, 'cls-ikb-thu');

  // Post-sync QR scan preserved
  const dec14 = first.mergedRecords.find(
    (r) => r.sessionDate === '2026-12-14' && r.source === 'qr'
  );
  assert.ok(dec14);

  // Unsynced WKD10201 preserved
  assert.ok(first.mergedRecords.some((r) => r.courseCode === 'WKD10201'));

  // Metadata calculated
  assert.equal(first.portalMeta.subjects.IKB10304.latestSessionDate, '2026-12-10');
  assert.equal(first.portalMeta.subjects.IKB10304.portalAbsentPercent, 10);
  assert.equal(first.portalMeta.subjects.IEB20603.portalAbsentPercent, 38.1);

  // Idempotent second sync: exact same count, zero duplicates
  const second = mergePortalSyncWithRecords(
    first.mergedRecords,
    SAMPLE_CLASSES,
    SAMPLE_PAYLOAD,
    first.portalMeta
  );
  assert.equal(second.mergedRecords.length, first.mergedRecords.length);
});

test('buildPortalSyncBookmarklet generates compact javascript URL targeting UniKL Hub', () => {
  const code = buildPortalSyncBookmarklet('https://unikl-hub.vercel.app');
  assert.ok(code.startsWith('javascript:'));
  assert.ok(code.includes('https://unikl-hub.vercel.app/attendance/#portal-sync='));
  assert.ok(code.includes('studAttendance.htm'));
  assert.ok(code.includes('action=statistic'));
  assert.ok(code.length < 4096, `Bookmarklet too long: ${code.length}`);
});

test('findBestReturnScanClass prioritizes live, upcoming, nearest today, then fallback', () => {
  // Thu 10 Dec 2026 at 16:30 -> inside cls-ikb-thu (16:00-19:00)
  const live = findBestReturnScanClass(SAMPLE_CLASSES, new Date(2026, 11, 10, 16, 30, 0));
  assert.equal(live.entry?.id, 'cls-ikb-thu');
  assert.equal(live.reason, 'live-class');

  // Sat 12 Dec 2026 -> weekend fallback
  const weekend = findBestReturnScanClass(SAMPLE_CLASSES, new Date(2026, 11, 12, 11, 0, 0));
  assert.equal(weekend.entry?.id, 'cls-ikb-mon');
  assert.equal(weekend.reason, 'timetable-fallback');
});

test('mergePortalSyncWithRecords preserves all 8 scan* GPS verification fields including 0 values', () => {
  const existingRecords = [
    {
      id: 'att-cls-ikb-thu-2026-12-10',
      classId: 'cls-ikb-thu',
      courseCode: 'IKB 10304',
      subject: 'IT SECURITY',
      lecturer: 'DELINA BEH MEI YIN',
      sessionDate: '2026-12-10',
      startTime: '16:00',
      endTime: '19:00',
      status: 'Present',
      source: 'qr',
      qrFingerprint: 'abcd1234',
      scannedAt: '2026-12-10T16:01:00.000Z',
      scanLat: 0,
      scanLng: 0,
      scanAccuracyM: 0,
      scanLocationStatus: 'on_campus',
      scanLocationLabel: 'UniKL UBIS (QCM) (0 m)',
      scanCampusName: 'UniKL UBIS — Quill City Mall (QCM)',
      scanDistanceM: 0,
      scanLocationAt: '2026-12-10T16:01:00.000Z',
      updatedAt: '2026-12-10T16:01:00.000Z',
    },
    {
      id: 'att-cls-ieb-tue-2026-12-08',
      classId: 'cls-ieb-tue',
      courseCode: 'IEB20603',
      subject: 'DATABASE MANAGEMENT SYSTEMS',
      lecturer: 'JAWAHIR BINTI CHE MUSTAPHA @ YUSUF',
      sessionDate: '2026-12-08',
      startTime: '09:00',
      endTime: '11:00',
      status: 'Present',
      source: 'qr',
      qrFingerprint: 'ef567890',
      scannedAt: '2026-12-08T09:02:00.000Z',
      scanLat: 3.1341,
      scanLng: 101.6861,
      scanAccuracyM: 22,
      scanLocationStatus: 'off_campus_flagged',
      scanLocationLabel: 'Brickfields, Kuala Lumpur',
      scanCampusName: 'UniKL UBIS — Quill City Mall (QCM)',
      scanDistanceM: 3210,
      scanLocationAt: '2026-12-08T09:02:00.000Z',
      updatedAt: '2026-12-08T09:02:00.000Z',
    },
  ];

  const merged = mergePortalSyncWithRecords(
    existingRecords,
    SAMPLE_CLASSES,
    SAMPLE_PAYLOAD
  );

  const ikbDec10 = merged.mergedRecords.find(
    (r) =>
      r.courseCode.replace(/\s+/g, '') === 'IKB10304' &&
      r.sessionDate === '2026-12-10'
  );
  assert.ok(ikbDec10);
  assert.equal(ikbDec10.source, 'portal');
  assert.equal(ikbDec10.qrFingerprint, 'abcd1234');
  assert.equal(ikbDec10.scannedAt, '2026-12-10T16:01:00.000Z');
  assert.equal(ikbDec10.scanLat, 0);
  assert.equal(ikbDec10.scanLng, 0);
  assert.equal(ikbDec10.scanAccuracyM, 0);
  assert.equal(ikbDec10.scanLocationStatus, 'on_campus');
  assert.equal(ikbDec10.scanLocationLabel, 'UniKL UBIS (QCM) (0 m)');
  assert.equal(ikbDec10.scanCampusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.equal(ikbDec10.scanDistanceM, 0);
  assert.equal(ikbDec10.scanLocationAt, '2026-12-10T16:01:00.000Z');

  const iebDec8 = merged.mergedRecords.find(
    (r) =>
      r.courseCode.replace(/\s+/g, '') === 'IEB20603' &&
      r.sessionDate === '2026-12-08'
  );
  assert.ok(iebDec8);
  assert.equal(iebDec8.source, 'portal');
  assert.equal(iebDec8.scanLat, 3.1341);
  assert.equal(iebDec8.scanLng, 101.6861);
  assert.equal(iebDec8.scanAccuracyM, 22);
  assert.equal(iebDec8.scanLocationStatus, 'off_campus_flagged');
  assert.equal(iebDec8.scanLocationLabel, 'Brickfields, Kuala Lumpur');
  assert.equal(iebDec8.scanCampusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.equal(iebDec8.scanDistanceM, 3210);
  assert.equal(iebDec8.scanLocationAt, '2026-12-08T09:02:00.000Z');
});
