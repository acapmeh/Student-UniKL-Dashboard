import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  APP_GUIDE_VERSION,
  ONBOARDING_TOUR_STEPS,
  DESKTOP_ONBOARDING_STEPS,
  MOBILE_ONBOARDING_STEPS,
  getOnboardingStepsForViewport,
  getWhatsNewStepsForViewport,
  shouldAutoShowOnboarding,
  shouldAutoShowWhatsNew,
  computeSpotlightLayout,
} from '../.tmp-test/lib/onboardingHelper.js';

test('desktop and mobile onboarding steps cover all 13 desktop / 14 mobile targets with unique ids', () => {
  assert.equal(DESKTOP_ONBOARDING_STEPS.length, 13);
  assert.equal(ONBOARDING_TOUR_STEPS.length, 13);
  assert.equal(MOBILE_ONBOARDING_STEPS.length, 14);

  assert.deepEqual(getOnboardingStepsForViewport(false), DESKTOP_ONBOARDING_STEPS);
  assert.deepEqual(getOnboardingStepsForViewport(true), MOBILE_ONBOARDING_STEPS);

  assert.equal(new Set(DESKTOP_ONBOARDING_STEPS.map((s) => s.id)).size, DESKTOP_ONBOARDING_STEPS.length);
  assert.equal(new Set(MOBILE_ONBOARDING_STEPS.map((s) => s.id)).size, MOBILE_ONBOARDING_STEPS.length);

  for (const step of [...DESKTOP_ONBOARDING_STEPS, ...MOBILE_ONBOARDING_STEPS]) {
    assert.ok(step.buttonLabel.length > 0);
    assert.ok(step.title.length > 0);
    assert.ok(step.description.length > 0);
    assert.ok(step.highlights.length > 0);
  }

  const mobileBottomSteps = MOBILE_ONBOARDING_STEPS.slice(0, 5);
  const mobileDrawerSteps = MOBILE_ONBOARDING_STEPS.slice(5);

  for (const step of mobileBottomSteps) {
    assert.equal(step.requiresMobileDrawer, false);
    assert.ok(step.targetSelector.startsWith('[data-tour="mobile-'));
  }

  for (const step of mobileDrawerSteps) {
    assert.equal(step.requiresMobileDrawer, true);
  }
});

test('automated Sidebar-to-App-Guide coverage guard enforces every Sidebar feature has a guide step', () => {
  const sidebarSource = fs.readFileSync(
    new URL('../components/Sidebar.tsx', import.meta.url),
    'utf8'
  );

  const navTourIds = [...sidebarSource.matchAll(/tourId:\s*'([^']+)'/g)].map((m) => m[1]);
  const extraDataTours = ['ai-study-helper', 'sidebar-feedback'];
  const allRequiredIds = Array.from(new Set([...navTourIds, ...extraDataTours]));

  assert.ok(allRequiredIds.length >= 13, `Expected >=13 sidebar targets, got ${allRequiredIds.length}`);

  const desktopSelectors = new Set(DESKTOP_ONBOARDING_STEPS.map((s) => s.targetSelector));
  const mobileSelectors = new Set(MOBILE_ONBOARDING_STEPS.map((s) => s.targetSelector));

  const mobileBottomEquivalents = {
    'sidebar-dashboard': '[data-tour="mobile-home"]',
    'sidebar-timetable': '[data-tour="mobile-timetable"]',
    'sidebar-attendance': '[data-tour="mobile-scan"]',
    'sidebar-tasks': '[data-tour="mobile-tasks"]',
  };

  for (const id of allRequiredIds) {
    const selector = `[data-tour="${id}"]`;
    assert.ok(
      desktopSelectors.has(selector),
      `Desktop App Guide is missing a step for Sidebar target "${id}" (${selector})`
    );
    const mobileSelector = mobileBottomEquivalents[id] || selector;
    assert.ok(
      mobileSelectors.has(mobileSelector),
      `Mobile App Guide is missing a step for Sidebar target "${id}" (${mobileSelector})`
    );
  }
});

test('shouldAutoShowOnboarding only returns true for new uncompleted accounts not locally dismissed', () => {
  assert.equal(shouldAutoShowOnboarding(null, false), false);
  assert.equal(shouldAutoShowOnboarding(undefined, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: true }, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: undefined }, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: false }, true), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: false }, false), true);
});

test('shouldAutoShowWhatsNew and getWhatsNewStepsForViewport target only newly added steps for existing students', () => {
  assert.equal(APP_GUIDE_VERSION, 3);
  assert.equal(shouldAutoShowWhatsNew(null, 0, APP_GUIDE_VERSION), false);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: false }, 0, APP_GUIDE_VERSION), false);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: true }, 0, APP_GUIDE_VERSION), true);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: true }, 1, APP_GUIDE_VERSION), true);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: true }, 2, APP_GUIDE_VERSION), true);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: true }, APP_GUIDE_VERSION, APP_GUIDE_VERSION), false);
  assert.equal(shouldAutoShowWhatsNew({ onboardingCompleted: true }, APP_GUIDE_VERSION + 1, APP_GUIDE_VERSION), false);

  const desktopFromV1 = getWhatsNewStepsForViewport(false, 1);
  assert.equal(desktopFromV1.length, 6);
  assert.equal(desktopFromV1[0].badge, "What's New · 1 of 6");
  assert.equal(desktopFromV1[5].badge, "What's New · 6 of 6");
  assert.deepEqual(
    desktopFromV1.map((s) => s.id),
    [
      'sidebar-dashboard',
      'sidebar-attendance',
      'sidebar-calendar',
      'sidebar-news',
      'sidebar-finance',
      'sidebar-settings',
    ]
  );

  const mobileFromV1 = getWhatsNewStepsForViewport(true, 1);
  assert.equal(mobileFromV1.length, 6);
  assert.deepEqual(
    mobileFromV1.map((s) => s.id),
    [
      'mobile-home',
      'mobile-scan',
      'drawer-calendar',
      'drawer-news',
      'drawer-finance',
      'drawer-settings',
    ]
  );

  const desktopFromV2 = getWhatsNewStepsForViewport(false, 2);
  assert.equal(desktopFromV2.length, 2);
  assert.equal(desktopFromV2[0].badge, "What's New · 1 of 2");
  assert.equal(desktopFromV2[1].badge, "What's New · 2 of 2");
  assert.deepEqual(
    desktopFromV2.map((s) => s.id),
    ['sidebar-attendance', 'sidebar-settings']
  );

  const mobileFromV2 = getWhatsNewStepsForViewport(true, 2);
  assert.equal(mobileFromV2.length, 2);
  assert.deepEqual(
    mobileFromV2.map((s) => s.id),
    ['mobile-scan', 'drawer-settings']
  );

  assert.equal(getWhatsNewStepsForViewport(false, APP_GUIDE_VERSION).length, 0);
  assert.equal(getWhatsNewStepsForViewport(true, APP_GUIDE_VERSION).length, 0);
});

test('computeSpotlightLayout positions desktop sidebar tooltip on the right with clamped arrow offset', () => {
  const layout = computeSpotlightLayout(
    { top: 180, left: 16, width: 256, height: 48 },
    { width: 1280, height: 800 },
    { width: 336, height: 230 },
    'right'
  );

  assert.equal(layout.placement, 'right');
  assert.equal(layout.left, 292); // 16 + 256 + 6 pad + 14 gap
  assert.ok(layout.top >= 12);
  assert.ok(layout.arrowOffset >= 22 && layout.arrowOffset <= 230 - 22);
  assert.deepEqual(layout.highlightRect, { top: 174, left: 10, width: 268, height: 60 });
});

test('computeSpotlightLayout positions mobile bottom-bar tooltip above button and flips bottom->top near bottom edge', () => {
  const bottomBarLayout = computeSpotlightLayout(
    { top: 778, left: 158, width: 74, height: 52 },
    { width: 390, height: 844 },
    { width: 336, height: 220 },
    'top'
  );
  assert.equal(bottomBarLayout.placement, 'top');
  assert.ok(bottomBarLayout.left >= 12 && bottomBarLayout.left + 336 <= 390 - 12);
  assert.ok(bottomBarLayout.top + 220 <= 772);
  assert.ok(bottomBarLayout.arrowOffset > 140 && bottomBarLayout.arrowOffset < 196);

  const drawerBottomLayout = computeSpotlightLayout(
    { top: 640, left: 16, width: 256, height: 48 },
    { width: 390, height: 844 },
    { width: 336, height: 220 },
    'bottom'
  );
  assert.equal(drawerBottomLayout.placement, 'top');
  assert.ok(drawerBottomLayout.top >= 12);
});
