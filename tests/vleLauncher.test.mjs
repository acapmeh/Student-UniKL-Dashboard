import test from 'node:test';
import assert from 'node:assert/strict';
import { detectInstallPlatform } from '../.tmp-test/lib/pwaHelper.js';
import {
  VLE_DEFAULT_WEB_URL,
  VLE_ANDROID_PACKAGE,
  VLE_APP_SCHEME,
  isUniKlVleUrl,
  normalizeVleTargetUrl,
  buildVleLaunchPlan,
  launchIosVleWithFallback,
} from '../.tmp-test/lib/vleLauncher.js';

test('exports expected UniKL VLE launcher constants', () => {
  assert.equal(VLE_DEFAULT_WEB_URL, 'https://vle.unikl.edu.my/');
  assert.equal(VLE_ANDROID_PACKAGE, 'com.openlms.uniklvle');
  assert.equal(VLE_APP_SCHEME, 'moodlemobile');
});

test('detectInstallPlatform from pwaHelper classifies Android, iOS, iPadOS desktop-mode, and Desktop', () => {
  const androidUa =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
  const iphoneUa =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const ipadUa =
    'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const ipadosDesktopUa =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
  const windowsUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

  assert.equal(detectInstallPlatform(androidUa, 5), 'android');
  assert.equal(detectInstallPlatform(iphoneUa, 5), 'ios');
  assert.equal(detectInstallPlatform(ipadUa, 5), 'ios');
  assert.equal(detectInstallPlatform(ipadosDesktopUa, 5), 'ios');
  assert.equal(detectInstallPlatform(ipadosDesktopUa, 0), 'desktop');
  assert.equal(detectInstallPlatform(windowsUa, 0), 'desktop');
  assert.equal(detectInstallPlatform('', 0), 'desktop');
});

test('isUniKlVleUrl accepts valid UniKL VLE URLs case-insensitively and rejects non-VLE or unsafe inputs', () => {
  assert.equal(isUniKlVleUrl('https://vle.unikl.edu.my/'), true);
  assert.equal(isUniKlVleUrl('https://vle.unikl.edu.my/course/view.php?id=12'), true);
  assert.equal(isUniKlVleUrl('http://vle.unikl.edu.my/mod/assign/view.php?id=99'), true);
  assert.equal(isUniKlVleUrl('https://VLE.UNIKL.EDU.MY/course/view.php?id=12'), true);

  assert.equal(isUniKlVleUrl('https://teams.microsoft.com/'), false);
  assert.equal(isUniKlVleUrl('https://portal.unikl.edu.my/'), false);
  assert.equal(isUniKlVleUrl('https://fakevle.unikl.edu.my.evil.com/'), false);
  assert.equal(isUniKlVleUrl('javascript:alert(1)'), false);
  assert.equal(isUniKlVleUrl(''), false);
  assert.equal(isUniKlVleUrl('not a valid url'), false);
});

test('normalizeVleTargetUrl preserves VLE paths/queries, upgrades http to https, and falls back safely', () => {
  assert.equal(
    normalizeVleTargetUrl('https://vle.unikl.edu.my/course/view.php?id=12'),
    'https://vle.unikl.edu.my/course/view.php?id=12'
  );
  assert.equal(
    normalizeVleTargetUrl('http://vle.unikl.edu.my/mod/assign/view.php?id=99'),
    'https://vle.unikl.edu.my/mod/assign/view.php?id=99'
  );
  assert.equal(normalizeVleTargetUrl(''), 'https://vle.unikl.edu.my/');
  assert.equal(normalizeVleTargetUrl('not-a-url'), 'https://vle.unikl.edu.my/');
  assert.equal(normalizeVleTargetUrl('https://portal.unikl.edu.my/'), 'https://vle.unikl.edu.my/');
  assert.equal(normalizeVleTargetUrl('javascript:alert(1)'), 'https://vle.unikl.edu.my/');
});

test('buildVleLaunchPlan returns web targetBlank plans on desktop', () => {
  assert.deepEqual(buildVleLaunchPlan('https://vle.unikl.edu.my/', 'desktop'), {
    mode: 'web',
    href: 'https://vle.unikl.edu.my/',
    fallbackUrl: 'https://vle.unikl.edu.my/',
    targetBlank: true,
  });

  assert.deepEqual(
    buildVleLaunchPlan('https://vle.unikl.edu.my/course/view.php?id=12', 'desktop'),
    {
      mode: 'web',
      href: 'https://vle.unikl.edu.my/course/view.php?id=12',
      fallbackUrl: 'https://vle.unikl.edu.my/course/view.php?id=12',
      targetBlank: true,
    }
  );

  assert.deepEqual(buildVleLaunchPlan('https://forms.office.com/r/abc', 'desktop'), {
    mode: 'web',
    href: 'https://forms.office.com/r/abc',
    fallbackUrl: 'https://forms.office.com/r/abc',
    targetBlank: true,
  });

  assert.deepEqual(buildVleLaunchPlan('javascript:alert(1)', 'desktop'), {
    mode: 'web',
    href: 'https://vle.unikl.edu.my/',
    fallbackUrl: 'https://vle.unikl.edu.my/',
    targetBlank: true,
  });
});

test('buildVleLaunchPlan builds Android Intent URIs with fallback URL for VLE links and keeps non-VLE/unsafe URLs safe', () => {
  const rootPlan = buildVleLaunchPlan('https://vle.unikl.edu.my/', 'android');
  assert.deepEqual(rootPlan, {
    mode: 'android-intent',
    href: 'intent://vle.unikl.edu.my/#Intent;scheme=moodlemobile;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.openlms.uniklvle;S.browser_fallback_url=https%3A%2F%2Fvle.unikl.edu.my%2F;end',
    fallbackUrl: 'https://vle.unikl.edu.my/',
    targetBlank: false,
  });
  assert.equal(rootPlan.href.includes('market://'), false);
  assert.equal(rootPlan.href.includes('play.google.com'), false);

  const deepUrl = 'https://vle.unikl.edu.my/mod/assign/view.php?id=42';
  const expectedDeepIntentHref =
    'intent://vle.unikl.edu.my/mod/assign/view.php?id=42#Intent;scheme=moodlemobile;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.openlms.uniklvle;S.browser_fallback_url=' +
    encodeURIComponent(deepUrl) +
    ';end';
  const deepPlan = buildVleLaunchPlan(deepUrl, 'android');
  assert.deepEqual(deepPlan, {
    mode: 'android-intent',
    href: expectedDeepIntentHref,
    fallbackUrl: deepUrl,
    targetBlank: false,
  });
  assert.equal(deepPlan.href.includes('market://'), false);
  assert.equal(deepPlan.href.includes('play.google.com'), false);

  assert.deepEqual(buildVleLaunchPlan('https://forms.office.com/r/abc', 'android'), {
    mode: 'web',
    href: 'https://forms.office.com/r/abc',
    fallbackUrl: 'https://forms.office.com/r/abc',
    targetBlank: true,
  });

  for (const unsafeInput of ['javascript:alert(1)', '', 'not-a-valid-url']) {
    const plan = buildVleLaunchPlan(unsafeInput, 'android');
    assert.deepEqual(plan, {
      mode: 'web',
      href: 'https://vle.unikl.edu.my/',
      fallbackUrl: 'https://vle.unikl.edu.my/',
      targetBlank: true,
    });
    assert.equal(plan.href.startsWith('intent://'), false);
    assert.equal(plan.href.startsWith('javascript:'), false);
  }
});

test('buildVleLaunchPlan builds moodlemobile scheme URIs on iOS for VLE links and keeps non-VLE/unsafe URLs safe', () => {
  assert.deepEqual(buildVleLaunchPlan('https://vle.unikl.edu.my/', 'ios'), {
    mode: 'ios-scheme',
    href: 'moodlemobile://https://vle.unikl.edu.my/',
    fallbackUrl: 'https://vle.unikl.edu.my/',
    targetBlank: false,
  });

  assert.deepEqual(
    buildVleLaunchPlan('https://vle.unikl.edu.my/course/view.php?id=12', 'ios'),
    {
      mode: 'ios-scheme',
      href: 'moodlemobile://https://vle.unikl.edu.my/course/view.php?id=12',
      fallbackUrl: 'https://vle.unikl.edu.my/course/view.php?id=12',
      targetBlank: false,
    }
  );

  assert.deepEqual(buildVleLaunchPlan('https://forms.office.com/r/abc', 'ios'), {
    mode: 'web',
    href: 'https://forms.office.com/r/abc',
    fallbackUrl: 'https://forms.office.com/r/abc',
    targetBlank: true,
  });

  for (const unsafeInput of ['javascript:alert(1)', '', 'not-a-valid-url']) {
    assert.deepEqual(buildVleLaunchPlan(unsafeInput, 'ios'), {
      mode: 'web',
      href: 'https://vle.unikl.edu.my/',
      fallbackUrl: 'https://vle.unikl.edu.my/',
      targetBlank: true,
    });
  }
});

test('buildVleLaunchPlan preserves #section-3 fragment safely across android, ios, and desktop', () => {
  const fragmentUrl = 'https://vle.unikl.edu.my/course/view.php?id=12#section-3';

  const androidPlan = buildVleLaunchPlan(fragmentUrl, 'android');
  assert.deepEqual(androidPlan, {
    mode: 'android-intent',
    href: 'intent://vle.unikl.edu.my/course/view.php?id=12#Intent;scheme=moodlemobile;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.openlms.uniklvle;S.browser_fallback_url=https%3A%2F%2Fvle.unikl.edu.my%2Fcourse%2Fview.php%3Fid%3D12%23section-3;end',
    fallbackUrl: fragmentUrl,
    targetBlank: false,
  });
  assert.equal(androidPlan.href.split('#').length - 1, 1);

  assert.deepEqual(buildVleLaunchPlan(fragmentUrl, 'ios'), {
    mode: 'ios-scheme',
    href: `moodlemobile://${fragmentUrl}`,
    fallbackUrl: fragmentUrl,
    targetBlank: false,
  });

  assert.deepEqual(buildVleLaunchPlan(fragmentUrl, 'desktop'), {
    mode: 'web',
    href: fragmentUrl,
    fallbackUrl: fragmentUrl,
    targetBlank: true,
  });
});

test('buildVleLaunchPlan upgrades http:// UniKL VLE URLs to https:// across android, ios, and desktop', () => {
  const httpUrl = 'http://vle.unikl.edu.my/course/view.php?id=12';
  const httpsUrl = 'https://vle.unikl.edu.my/course/view.php?id=12';

  const androidPlan = buildVleLaunchPlan(httpUrl, 'android');
  assert.deepEqual(androidPlan, {
    mode: 'android-intent',
    href:
      'intent://vle.unikl.edu.my/course/view.php?id=12#Intent;scheme=moodlemobile;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.openlms.uniklvle;S.browser_fallback_url=' +
      encodeURIComponent(httpsUrl) +
      ';end',
    fallbackUrl: httpsUrl,
    targetBlank: false,
  });

  assert.deepEqual(buildVleLaunchPlan(httpUrl, 'ios'), {
    mode: 'ios-scheme',
    href: `moodlemobile://${httpsUrl}`,
    fallbackUrl: httpsUrl,
    targetBlank: false,
  });

  assert.deepEqual(buildVleLaunchPlan(httpUrl, 'desktop'), {
    mode: 'web',
    href: httpsUrl,
    fallbackUrl: httpsUrl,
    targetBlank: true,
  });
});

function createIosDomMock(initialVisibilityState = 'visible') {
  const docAdded = [];
  const docRemoved = [];
  const winAdded = [];
  const winRemoved = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const assignCalls = [];

  const register = (store, log) => (type, fn) => {
    log.push({ type, fn });
    if (!store.has(type)) {
      store.set(type, new Set());
    }
    store.get(type).add(fn);
  };

  const unregister = (store, log) => (type, fn) => {
    log.push({ type, fn });
    store.get(type)?.delete(fn);
  };

  const mockDocument = {
    visibilityState: initialVisibilityState,
    addEventListener: register(docListeners, docAdded),
    removeEventListener: unregister(docListeners, docRemoved),
    dispatch(type) {
      for (const fn of [...(docListeners.get(type) ?? [])]) {
        fn();
      }
    },
  };

  const mockWindow = {
    location: {
      href: '',
      assign(url) {
        assignCalls.push(url);
      },
    },
    addEventListener: register(winListeners, winAdded),
    removeEventListener: unregister(winListeners, winRemoved),
    dispatch(type) {
      for (const fn of [...(winListeners.get(type) ?? [])]) {
        fn();
      }
    },
  };

  return {
    mockDocument,
    mockWindow,
    assignCalls,
    docAdded,
    docRemoved,
    winAdded,
    winRemoved,
    docListeners,
    winListeners,
  };
}

function assertListenersCleanedUp(mock) {
  assert.deepEqual(
    [...mock.docAdded].sort((a, b) => a.type.localeCompare(b.type)),
    [...mock.docRemoved].sort((a, b) => a.type.localeCompare(b.type))
  );
  assert.deepEqual(
    [...mock.winAdded].sort((a, b) => a.type.localeCompare(b.type)),
    [...mock.winRemoved].sort((a, b) => a.type.localeCompare(b.type))
  );
  for (const listeners of mock.docListeners.values()) {
    assert.equal(listeners.size, 0);
  }
  for (const listeners of mock.winListeners.values()) {
    assert.equal(listeners.size, 0);
  }
}

async function withIosDomMock(fn) {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const mock = createIosDomMock('visible');
  globalThis.window = mock.mockWindow;
  globalThis.document = mock.mockDocument;

  try {
    await fn(mock);
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
  }
}

test('launchIosVleWithFallback navigates to fallbackUrl once after delay when page stays visible', async () => {
  await withIosDomMock(async (mock) => {
    const appUrl = 'moodlemobile://https://vle.unikl.edu.my/course/view.php?id=12';
    const fallbackUrl = 'https://vle.unikl.edu.my/course/view.php?id=12';
    launchIosVleWithFallback(appUrl, fallbackUrl, 20);

    assert.equal(mock.mockWindow.location.href, appUrl);
    assert.deepEqual(mock.assignCalls, []);

    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.deepEqual(mock.assignCalls, [fallbackUrl]);
    assertListenersCleanedUp(mock);
  });
});

test('launchIosVleWithFallback cancels fallback and cleans up listeners on visibilitychange (hidden)', async () => {
  await withIosDomMock(async (mock) => {
    const appUrl = 'moodlemobile://https://vle.unikl.edu.my/course/view.php?id=12';
    const fallbackUrl = 'https://vle.unikl.edu.my/course/view.php?id=12';
    launchIosVleWithFallback(appUrl, fallbackUrl, 20);

    mock.mockDocument.visibilityState = 'hidden';
    mock.mockDocument.dispatch('visibilitychange');

    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.deepEqual(mock.assignCalls, []);
    assertListenersCleanedUp(mock);
  });
});

test('launchIosVleWithFallback cancels fallback and cleans up listeners on pagehide', async () => {
  await withIosDomMock(async (mock) => {
    const appUrl = 'moodlemobile://https://vle.unikl.edu.my/course/view.php?id=12';
    const fallbackUrl = 'https://vle.unikl.edu.my/course/view.php?id=12';
    launchIosVleWithFallback(appUrl, fallbackUrl, 20);

    mock.mockWindow.dispatch('pagehide');

    await new Promise((resolve) => setTimeout(resolve, 60));

    assert.deepEqual(mock.assignCalls, []);
    assertListenersCleanedUp(mock);
  });
});
