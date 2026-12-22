import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readCachedSupabaseSession,
  withTimeout,
} from '../.tmp-test/lib/startupHelper.js';

function createMemoryStorage(entries) {
  const keys = Object.keys(entries);
  return {
    length: keys.length,
    key: (i) => keys[i] ?? null,
    getItem: (k) => (k in entries ? entries[k] : null),
  };
}

test('withTimeout resolves value before timeout with timedOut=false', async () => {
  const res = await withTimeout(Promise.resolve('ok'), 200, 'fallback');
  assert.deepEqual(res, { value: 'ok', timedOut: false });
});

test('withTimeout returns fallback with timedOut=true when promise hangs', async () => {
  const never = new Promise(() => {});
  const res = await withTimeout(never, 25, 'fallback');
  assert.deepEqual(res, { value: 'fallback', timedOut: true });
});

test('withTimeout propagates rejection when promise fails before timeout', async () => {
  await assert.rejects(
    () => withTimeout(Promise.reject(new Error('network down')), 200, null),
    /network down/
  );
});

test('readCachedSupabaseSession extracts user safely from sb-*-auth-token keys', () => {
  const storage = createMemoryStorage({
    unikl_dashboard_theme: 'unikl-navy',
    'sb-tsmozdodmnjgyguchyhn-auth-token': JSON.stringify({
      access_token: 'abc',
      user: { id: 'user-123', email: 'student@s.unikl.edu.my' },
    }),
  });

  const cached = readCachedSupabaseSession(storage);
  assert.ok(cached);
  assert.equal(cached.user.id, 'user-123');
  assert.equal(cached.user.email, 'student@s.unikl.edu.my');
  assert.equal(cached.access_token, 'abc');
});

test('readCachedSupabaseSession handles corrupt JSON, missing user, and null storage safely', () => {
  assert.equal(readCachedSupabaseSession(null), null);
  assert.equal(readCachedSupabaseSession(createMemoryStorage({})), null);
  assert.equal(
    readCachedSupabaseSession(
      createMemoryStorage({
        'sb-tsmozdodmnjgyguchyhn-auth-token': '{bad json',
      })
    ),
    null
  );
  assert.equal(
    readCachedSupabaseSession(
      createMemoryStorage({
        'sb-tsmozdodmnjgyguchyhn-auth-token': JSON.stringify({ user: {} }),
      })
    ),
    null
  );
});
