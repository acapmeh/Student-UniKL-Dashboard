import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPUS_GEOFENCE_RADIUS_M,
  NOMINATIM_TIMEOUT_MS,
  UNIKL_CAMPUS_GEOFENCES,
  haversineDistanceMeters,
  isOnlineClassEntry,
  evaluateCampusGeofence,
  formatOffCampusDistanceLabel,
  buildGoogleMapsUrl,
  reverseGeocodeAreaName,
} from '../.tmp-test/lib/attendanceLocationHelper.js';

const METERS_PER_LAT_DEG = (6_371_000 * Math.PI) / 180;

test('exports UniKL UBIS campus geofence constants', () => {
  assert.equal(CAMPUS_GEOFENCE_RADIUS_M, 500);
  assert.equal(NOMINATIM_TIMEOUT_MS, 3000);
  assert.equal(UNIKL_CAMPUS_GEOFENCES.length, 2);

  const [qcm, gurney] = UNIKL_CAMPUS_GEOFENCES;
  assert.equal(qcm.id, 'ubis-qcm');
  assert.equal(qcm.lat, 3.159641);
  assert.equal(qcm.lng, 101.699972);
  assert.equal(qcm.radiusM, 500);

  assert.equal(gurney.id, 'ubis-gurney');
  assert.equal(gurney.lat, 3.167070);
  assert.equal(gurney.lng, 101.720520);
  assert.equal(gurney.radiusM, 500);
});

test('haversineDistanceMeters returns 0 for identical points and accurate meters between campuses', () => {
  assert.equal(haversineDistanceMeters(3.159641, 101.699972, 3.159641, 101.699972), 0);
  assert.equal(haversineDistanceMeters(0, 0, 0, 0), 0);

  const betweenCampuses = haversineDistanceMeters(
    3.159641,
    101.699972,
    3.167070,
    101.720520
  );
  // QCM to Jalan Gurney is ~2.43 km
  assert.ok(betweenCampuses > 2300 && betweenCampuses < 2600);

  assert.equal(haversineDistanceMeters(Number.NaN, 101.7, 3.16, 101.7), Infinity);
});

test('evaluateCampusGeofence marks exact QCM & Jalan Gurney coordinates (0 m) as on_campus without dropping zero', () => {
  const verifiedAt = '2026-12-26T08:30:00.000Z';

  const qcmExact = evaluateCampusGeofence(
    { lat: 3.159641, lng: 101.699972, accuracyM: 12.4 },
    verifiedAt
  );
  assert.equal(qcmExact.status, 'on_campus');
  assert.equal(qcmExact.campusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.equal(qcmExact.distanceM, 0);
  assert.equal(qcmExact.accuracyM, 12);
  assert.equal(qcmExact.locationLabel, 'UniKL UBIS (QCM) (0 m)');
  assert.equal(qcmExact.verifiedAt, verifiedAt);

  const gurneyExact = evaluateCampusGeofence(
    { lat: 3.167070, lng: 101.720520, accuracyM: 0 },
    verifiedAt
  );
  assert.equal(gurneyExact.status, 'on_campus');
  assert.equal(gurneyExact.campusName, 'UniKL UBIS — Jalan Gurney (Kg. Datuk Keramat)');
  assert.equal(gurneyExact.distanceM, 0);
  assert.equal(gurneyExact.accuracyM, 0);
  assert.equal(gurneyExact.locationLabel, 'UniKL UBIS (Jalan Gurney) (0 m)');
});

test('evaluateCampusGeofence handles 500 m inclusive boundary vs 501 m off-campus threshold', () => {
  // 499.9 m north of QCM -> <= 500 m and rounds to 500 m
  const at500 = evaluateCampusGeofence({
    lat: 3.159641 + 499.9 / METERS_PER_LAT_DEG,
    lng: 101.699972,
    accuracyM: 15,
  });
  assert.equal(at500.status, 'on_campus');
  assert.equal(at500.distanceM, 500);
  assert.equal(at500.campusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.equal(at500.locationLabel, 'UniKL UBIS (QCM) (500 m)');

  // 501 m north of QCM -> > 500 m -> off_campus_flagged
  const at501 = evaluateCampusGeofence({
    lat: 3.159641 + 501.0 / METERS_PER_LAT_DEG,
    lng: 101.699972,
    accuracyM: 15,
  });
  assert.equal(at501.status, 'off_campus_flagged');
  assert.equal(at501.distanceM, 501);
  assert.equal(at501.campusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.equal(at501.locationLabel, undefined);
});

test('evaluateCampusGeofence flags off-campus locations > 500 m from both campuses and picks nearest campus', () => {
  // KLCC area (~1.1 km from QCM, closer to QCM or Jalan Gurney)
  const klSentral = evaluateCampusGeofence({
    lat: 3.1341,
    lng: 101.6861,
    accuracyM: 25.8,
  });
  assert.equal(klSentral.status, 'off_campus_flagged');
  assert.equal(klSentral.campusName, 'UniKL UBIS — Quill City Mall (QCM)');
  assert.ok(typeof klSentral.distanceM === 'number' && klSentral.distanceM > 3000);
  assert.equal(klSentral.accuracyM, 26);
  assert.equal(klSentral.locationLabel, undefined);

  // Setapak near Jalan Gurney (~1.5 km north of Jalan Gurney)
  const nearGurney = evaluateCampusGeofence({
    lat: 3.1805,
    lng: 101.720520,
  });
  assert.equal(nearGurney.status, 'off_campus_flagged');
  assert.equal(nearGurney.campusName, 'UniKL UBIS — Jalan Gurney (Kg. Datuk Keramat)');
  assert.ok(typeof nearGurney.distanceM === 'number' && nearGurney.distanceM > 1400);
});

test('isOnlineClassEntry identifies online flag, MS Teams, and Online rooms while keeping F2F false', () => {
  assert.equal(isOnlineClassEntry({ isOnline: true, room: '3.04 Lecture Room' }), true);
  assert.equal(isOnlineClassEntry({ isOnline: false, room: 'MS Teams' }), true);
  assert.equal(isOnlineClassEntry({ isOnline: undefined, room: 'Online MS Teams Link' }), true);
  assert.equal(isOnlineClassEntry({ isOnline: false, room: 'Online' }), true);
  assert.equal(isOnlineClassEntry({ isOnline: false, room: '0.17 Lecture Theatre' }), false);
  assert.equal(isOnlineClassEntry({ isOnline: undefined, room: '6.39 Computer Lab' }), false);
  assert.equal(isOnlineClassEntry(null), false);
  assert.equal(isOnlineClassEntry(undefined), false);
});

test('formatOffCampusDistanceLabel formats km cleanly and handles edge values', () => {
  assert.equal(formatOffCampusDistanceLabel(1420), '1.4 km away');
  assert.equal(formatOffCampusDistanceLabel(1000), '1.0 km away');
  assert.equal(formatOffCampusDistanceLabel(650), '0.65 km away');
  assert.equal(formatOffCampusDistanceLabel(501), '0.50 km away');
  assert.equal(formatOffCampusDistanceLabel(0), '0.00 km away');
  assert.equal(formatOffCampusDistanceLabel(null), 'unknown distance');
  assert.equal(formatOffCampusDistanceLabel(undefined), 'unknown distance');
  assert.equal(formatOffCampusDistanceLabel(-10), 'unknown distance');
  assert.equal(formatOffCampusDistanceLabel(Number.NaN), 'unknown distance');
});

test('buildGoogleMapsUrl builds coordinate pin URLs including zero coordinates and rejects invalid inputs', () => {
  assert.equal(
    buildGoogleMapsUrl(3.159641, 101.699972),
    'https://www.google.com/maps?q=3.159641,101.699972'
  );
  assert.equal(buildGoogleMapsUrl(0, 0), 'https://www.google.com/maps?q=0.000000,0.000000');
  assert.equal(buildGoogleMapsUrl(91, 101), null);
  assert.equal(buildGoogleMapsUrl(3.1, 181), null);
  assert.equal(buildGoogleMapsUrl(Number.NaN, 101), null);
});

test('reverseGeocodeAreaName extracts concise area name and falls back gracefully to null on error or timeout', async () => {
  // 1. Success with address.suburb + address.city
  const mockSuccessFetch = async (url, init) => {
    assert.ok(String(url).includes('nominatim.openstreetmap.org/reverse'));
    assert.equal(init?.headers?.Accept, 'application/json');
    return {
      ok: true,
      json: async () => ({
        address: {
          suburb: 'Chow Kit',
          city: 'Kuala Lumpur',
          state: 'Wilayah Persekutuan Kuala Lumpur',
        },
      }),
    };
  };
  assert.equal(
    await reverseGeocodeAreaName(3.165, 101.698, 3000, mockSuccessFetch),
    'Chow Kit, Kuala Lumpur'
  );

  // 2. Success falling back to display_name
  const mockDisplayNameFetch = async () => ({
    ok: true,
    json: async () => ({
      display_name: 'Taman Melawati, Gombak, Selangor, Malaysia',
    }),
  });
  assert.equal(
    await reverseGeocodeAreaName(3.21, 101.75, 3000, mockDisplayNameFetch),
    'Taman Melawati, Gombak'
  );

  // 3. HTTP error -> null
  const mockHttpErrFetch = async () => ({
    ok: false,
    status: 503,
    json: async () => ({}),
  });
  assert.equal(
    await reverseGeocodeAreaName(3.16, 101.7, 3000, mockHttpErrFetch),
    null
  );

  // 4. Network error -> null
  const mockThrowFetch = async () => {
    throw new Error('Network down');
  };
  assert.equal(
    await reverseGeocodeAreaName(3.16, 101.7, 3000, mockThrowFetch),
    null
  );

  // 5. Timeout abort -> null
  const mockSlowFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  assert.equal(
    await reverseGeocodeAreaName(3.16, 101.7, 25, mockSlowFetch),
    null
  );

  // 6. Invalid coords -> null without calling fetch
  let called = false;
  assert.equal(
    await reverseGeocodeAreaName(999, 101.7, 3000, async () => {
      called = true;
      return { ok: true, json: async () => ({}) };
    }),
    null
  );
  assert.equal(called, false);
});
