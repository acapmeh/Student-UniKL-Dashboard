import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INACTIVITY_LIMIT_DAYS,
  WARN_30D_AT_DAYS,
  WARN_7D_AT_DAYS,
  ACTIVITY_TOUCH_INTERVAL_MS,
  ACTIVITY_TOUCH_STORAGE_KEY_PREFIX,
  INACTIVITY_POLICY_TITLE,
  INACTIVITY_POLICY_SUMMARY,
  getActivityTouchStorageKey,
  shouldTouchActivity,
  computeInactiveDays,
  evaluateAccountRetention,
} from '../.tmp-test/lib/accountRetentionHelper.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const NOW_MS = Date.UTC(2026, 11, 26, 12, 0, 0);

function daysAgoIso(days, extraMs = 0) {
  return new Date(NOW_MS - days * MS_PER_DAY - extraMs).toISOString();
}

test('retention constants match 180-day policy and 24-hour heartbeat interval', () => {
  assert.equal(INACTIVITY_LIMIT_DAYS, 180);
  assert.equal(WARN_30D_AT_DAYS, 150);
  assert.equal(WARN_7D_AT_DAYS, 173);
  assert.equal(ACTIVITY_TOUCH_INTERVAL_MS, 24 * 60 * 60 * 1000);
  assert.equal(ACTIVITY_TOUCH_STORAGE_KEY_PREFIX, 'unikl_last_activity_touch_');
  assert.ok(INACTIVITY_POLICY_TITLE.includes('180'));
  assert.ok(INACTIVITY_POLICY_SUMMARY.includes('180 days'));
});

test('evaluateAccountRetention handles boundary day thresholds accurately', () => {
  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(0), nowMs: NOW_MS }),
    { stage: 'active', inactiveDays: 0, daysRemaining: 180 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(149), nowMs: NOW_MS }),
    { stage: 'active', inactiveDays: 149, daysRemaining: 31 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(150), nowMs: NOW_MS }),
    { stage: 'warn_30d', inactiveDays: 150, daysRemaining: 30 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(172), nowMs: NOW_MS }),
    { stage: 'warn_30d', inactiveDays: 172, daysRemaining: 8 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(173), nowMs: NOW_MS }),
    { stage: 'warn_7d', inactiveDays: 173, daysRemaining: 7 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(179), nowMs: NOW_MS }),
    { stage: 'warn_7d', inactiveDays: 179, daysRemaining: 1 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(180), nowMs: NOW_MS }),
    { stage: 'delete', inactiveDays: 180, daysRemaining: 0 }
  );

  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(240), nowMs: NOW_MS }),
    { stage: 'delete', inactiveDays: 240, daysRemaining: 0 }
  );
});

test('evaluateAccountRetention respects warn30dSentAt and warn7dSentAt idempotency without blocking later stages', () => {
  // Already warned at 30d -> stay active during 150..172
  assert.deepEqual(
    evaluateAccountRetention({
      lastActiveAt: daysAgoIso(150),
      warn30dSentAt: daysAgoIso(0),
      nowMs: NOW_MS,
    }),
    { stage: 'active', inactiveDays: 150, daysRemaining: 30 }
  );

  assert.deepEqual(
    evaluateAccountRetention({
      lastActiveAt: daysAgoIso(172),
      warn30dSentAt: daysAgoIso(22),
      nowMs: NOW_MS,
    }),
    { stage: 'active', inactiveDays: 172, daysRemaining: 8 }
  );

  // Even when 30d was sent, 173d still triggers 7d final warning
  assert.deepEqual(
    evaluateAccountRetention({
      lastActiveAt: daysAgoIso(173),
      warn30dSentAt: daysAgoIso(23),
      warn7dSentAt: null,
      nowMs: NOW_MS,
    }),
    { stage: 'warn_7d', inactiveDays: 173, daysRemaining: 7 }
  );

  // Already warned at 7d -> stay active during 173..179
  assert.deepEqual(
    evaluateAccountRetention({
      lastActiveAt: daysAgoIso(179),
      warn30dSentAt: daysAgoIso(29),
      warn7dSentAt: daysAgoIso(6),
      nowMs: NOW_MS,
    }),
    { stage: 'active', inactiveDays: 179, daysRemaining: 1 }
  );

  // Even when both warnings were sent, 180d triggers deletion
  assert.deepEqual(
    evaluateAccountRetention({
      lastActiveAt: daysAgoIso(180),
      warn30dSentAt: daysAgoIso(30),
      warn7dSentAt: daysAgoIso(7),
      nowMs: NOW_MS,
    }),
    { stage: 'delete', inactiveDays: 180, daysRemaining: 0 }
  );
});

test('evaluateAccountRetention strictly exempts admin accounts even past 365+ days', () => {
  for (const days of [0, 150, 173, 180, 365, 730]) {
    const res = evaluateAccountRetention({
      lastActiveAt: daysAgoIso(days),
      isAdmin: true,
      nowMs: NOW_MS,
    });
    assert.equal(res.stage, 'admin_exempt');
    assert.equal(res.inactiveDays, days);
    assert.equal(res.daysRemaining, 180);
  }

  // Non-boolean / false values are NOT treated as admin
  assert.equal(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(180), isAdmin: false, nowMs: NOW_MS }).stage,
    'delete'
  );
  assert.equal(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(180), isAdmin: null, nowMs: NOW_MS }).stage,
    'delete'
  );
  assert.equal(
    evaluateAccountRetention({ lastActiveAt: daysAgoIso(180), isAdmin: undefined, nowMs: NOW_MS }).stage,
    'delete'
  );
});

test('missing, invalid, or future timestamps fail safe without deletion', () => {
  for (const bad of [null, undefined, '', '   ', 'not-a-date']) {
    assert.equal(computeInactiveDays(bad, NOW_MS), 0);
    assert.deepEqual(
      evaluateAccountRetention({ lastActiveAt: bad, nowMs: NOW_MS }),
      { stage: 'active', inactiveDays: 0, daysRemaining: 180 }
    );
  }

  const futureIso = new Date(NOW_MS + 5 * MS_PER_DAY).toISOString();
  assert.equal(computeInactiveDays(futureIso, NOW_MS), 0);
  assert.deepEqual(
    evaluateAccountRetention({ lastActiveAt: futureIso, nowMs: NOW_MS }),
    { stage: 'active', inactiveDays: 0, daysRemaining: 180 }
  );
});

test('shouldTouchActivity and getActivityTouchStorageKey enforce 24h client throttling', () => {
  assert.equal(
    getActivityTouchStorageKey('user-123'),
    'unikl_last_activity_touch_user-123'
  );

  assert.equal(shouldTouchActivity(null, NOW_MS), true);
  assert.equal(shouldTouchActivity(undefined, NOW_MS), true);
  assert.equal(shouldTouchActivity('', NOW_MS), true);
  assert.equal(shouldTouchActivity('not-a-number', NOW_MS), true);
  assert.equal(shouldTouchActivity('0', NOW_MS), true);
  assert.equal(shouldTouchActivity(NaN, NOW_MS), true);
  assert.equal(shouldTouchActivity(Infinity, NOW_MS), true);

  assert.equal(
    shouldTouchActivity(String(NOW_MS - (ACTIVITY_TOUCH_INTERVAL_MS - 1)), NOW_MS),
    false
  );
  assert.equal(
    shouldTouchActivity(NOW_MS - 60_000, NOW_MS),
    false
  );
  assert.equal(
    shouldTouchActivity(String(NOW_MS - ACTIVITY_TOUCH_INTERVAL_MS), NOW_MS),
    true
  );
  assert.equal(
    shouldTouchActivity(NOW_MS - ACTIVITY_TOUCH_INTERVAL_MS - 5000, NOW_MS),
    true
  );
});
