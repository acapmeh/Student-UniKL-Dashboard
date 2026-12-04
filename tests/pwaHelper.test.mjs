import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectInstallPlatform,
  isStandaloneDisplay,
  normalizeNavigationRoute,
  classifySwCacheStrategy,
  shouldAutoCheckForUpdate,
  isNewBuildAvailable,
  applyServiceWorkerUpdate,
} from '../.tmp-test/lib/pwaHelper.js';

const APP_ORIGIN = 'https://student-unikl-dashboard.netlify.app';

test('detectInstallPlatform identifies iPhone, iPadOS touch Macintosh, Android, and Desktop platforms', () => {
  const iphoneUa =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const ipadosUa =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
  const androidUa =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
  const windowsUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  assert.equal(detectInstallPlatform(iphoneUa, 5), 'ios');
  assert.equal(detectInstallPlatform(ipadosUa, 5), 'ios');
  assert.equal(detectInstallPlatform(ipadosUa, 0), 'desktop');
  assert.equal(detectInstallPlatform(androidUa, 5), 'android');
  assert.equal(detectInstallPlatform(windowsUa, 0), 'desktop');
  assert.equal(detectInstallPlatform('', 0), 'desktop');
});

test('isStandaloneDisplay detects CSS display-mode standalone and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplay(true, false), true);
  assert.equal(isStandaloneDisplay(false, true), true);
  assert.equal(isStandaloneDisplay(true, true), true);
  assert.equal(isStandaloneDisplay(false, false), false);
  assert.equal(isStandaloneDisplay(false, undefined), false);
});

test('normalizeNavigationRoute strips query strings and hashes and preserves trailing-slash routes', () => {
  assert.equal(normalizeNavigationRoute('/'), '/');
  assert.equal(normalizeNavigationRoute(''), '/');
  assert.equal(normalizeNavigationRoute('/timetable'), '/timetable/');
  assert.equal(normalizeNavigationRoute('/timetable/'), '/timetable/');
  assert.equal(normalizeNavigationRoute('/tasks?filter=due#top'), '/tasks/');
  assert.equal(normalizeNavigationRoute('/results/'), '/results/');
  assert.equal(normalizeNavigationRoute('//settings//'), '/settings/');
});

test('classifySwCacheStrategy bypasses non-GET, cross-origin Supabase requests, and /sw.js', () => {
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/tasks/`, 'POST', 'cors', APP_ORIGIN),
    'bypass'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/api/test`, 'PUT', 'cors', APP_ORIGIN),
    'bypass'
  );
  assert.equal(
    classifySwCacheStrategy(
      'https://tsmozdodmnjgyguchyhn.supabase.co/rest/v1/profiles?select=*',
      'GET',
      'cors',
      APP_ORIGIN
    ),
    'bypass'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/sw.js`, 'GET', 'same-origin', APP_ORIGIN),
    'bypass'
  );
  assert.equal(
    classifySwCacheStrategy('not-a-valid-url', 'GET', 'cors', APP_ORIGIN),
    'bypass'
  );
});

test('classifySwCacheStrategy routes navigations, immutable Next chunks, and local static assets accurately', () => {
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/timetable/`, 'GET', 'navigate', APP_ORIGIN),
    'network-first-page'
  );
  assert.equal(
    classifySwCacheStrategy(
      `${APP_ORIGIN}/_next/static/chunks/main-abc123.js`,
      'GET',
      'no-cors',
      APP_ORIGIN
    ),
    'cache-first-immutable'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/manifest.webmanifest`, 'GET', 'cors', APP_ORIGIN),
    'stale-while-revalidate'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/icon-192.png`, 'GET', 'no-cors', APP_ORIGIN),
    'stale-while-revalidate'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/pdf.worker.min.js`, 'GET', 'cors', APP_ORIGIN),
    'stale-while-revalidate'
  );
  assert.equal(
    classifySwCacheStrategy(`${APP_ORIGIN}/version.json`, 'GET', 'cors', APP_ORIGIN),
    'bypass'
  );
});

test('shouldAutoCheckForUpdate throttles checks and skips when offline', () => {
  assert.equal(shouldAutoCheckForUpdate(0, 120_000, true, 60_000), true);
  assert.equal(shouldAutoCheckForUpdate(100_000, 130_000, true, 60_000), false);
  assert.equal(shouldAutoCheckForUpdate(100_000, 160_000, true, 60_000), true);
  assert.equal(shouldAutoCheckForUpdate(0, 200_000, false, 60_000), false);
});

test('isNewBuildAvailable detects differing non-empty build IDs and ignores matching or empty IDs', () => {
  assert.equal(isNewBuildAvailable('build-1', 'build-2'), true);
  assert.equal(isNewBuildAvailable('build-1', 'build-1'), false);
  assert.equal(isNewBuildAvailable('', 'build-2'), false);
  assert.equal(isNewBuildAvailable('build-1', ''), false);
  assert.equal(isNewBuildAvailable(null, 'build-2'), false);
});

test('applyServiceWorkerUpdate posts SKIP_WAITING when a waiting worker exists', () => {
  const posted = [];
  const applied = applyServiceWorkerUpdate({
    waiting: {
      postMessage(msg) {
        posted.push(msg);
      },
    },
  });
  assert.equal(applied, true);
  assert.deepEqual(posted, [{ type: 'SKIP_WAITING' }]);

  assert.equal(applyServiceWorkerUpdate({ waiting: null }), false);
  assert.equal(applyServiceWorkerUpdate(null), false);
});
