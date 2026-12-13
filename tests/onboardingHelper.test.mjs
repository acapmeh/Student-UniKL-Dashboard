import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_TOUR_STEPS,
  DESKTOP_ONBOARDING_STEPS,
  MOBILE_ONBOARDING_STEPS,
  getOnboardingStepsForViewport,
  shouldAutoShowOnboarding,
  computeSpotlightLayout,
} from '../.tmp-test/lib/onboardingHelper.js';

test('desktop and mobile onboarding steps target live navigation buttons cleanly', () => {
  assert.equal(DESKTOP_ONBOARDING_STEPS.length, 10);
  assert.equal(ONBOARDING_TOUR_STEPS.length, 10);
  assert.equal(MOBILE_ONBOARDING_STEPS.length, 11);

  assert.deepEqual(getOnboardingStepsForViewport(false), DESKTOP_ONBOARDING_STEPS);
  assert.deepEqual(getOnboardingStepsForViewport(true), MOBILE_ONBOARDING_STEPS);

  const mobileBottomSteps = MOBILE_ONBOARDING_STEPS.slice(0, 5);
  const mobileDrawerSteps = MOBILE_ONBOARDING_STEPS.slice(5, 10);
  const mobileAiStep = MOBILE_ONBOARDING_STEPS[10];

  for (const step of mobileBottomSteps) {
    assert.equal(step.requiresMobileDrawer, false);
    assert.ok(step.targetSelector.startsWith('[data-tour="mobile-'));
    assert.ok(step.buttonLabel.length > 0);
  }

  for (const step of mobileDrawerSteps) {
    assert.equal(step.requiresMobileDrawer, true);
    assert.ok(step.targetSelector.startsWith('[data-tour="sidebar-'));
    assert.ok(step.buttonLabel.length > 0);
  }

  assert.equal(mobileAiStep.requiresMobileDrawer, false);
  assert.equal(mobileAiStep.targetSelector, '[data-tour="ai-study-helper"]');
  assert.equal(
    DESKTOP_ONBOARDING_STEPS[9].targetSelector,
    '[data-tour="ai-study-helper"]'
  );
});

test('shouldAutoShowOnboarding only returns true for new uncompleted accounts not locally dismissed', () => {
  assert.equal(shouldAutoShowOnboarding(null, false), false);
  assert.equal(shouldAutoShowOnboarding(undefined, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: true }, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: undefined }, false), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: false }, true), false);
  assert.equal(shouldAutoShowOnboarding({ onboardingCompleted: false }, false), true);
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
  // Mobile bottom nav Scan button centered at x=195 on 390x844 phone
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

  // Near bottom of drawer: prefers 'bottom' but must flip to 'top' cleanly
  const drawerBottomLayout = computeSpotlightLayout(
    { top: 640, left: 16, width: 256, height: 48 },
    { width: 390, height: 844 },
    { width: 336, height: 220 },
    'bottom'
  );
  assert.equal(drawerBottomLayout.placement, 'top');
  assert.ok(drawerBottomLayout.top >= 12);
});
