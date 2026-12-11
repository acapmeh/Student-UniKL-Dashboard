import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_TOUR_STEPS,
  shouldAutoShowOnboarding,
} from '../.tmp-test/lib/onboardingHelper.js';

test('ONBOARDING_TOUR_STEPS covers all core UniKL Hub features cleanly', () => {
  assert.equal(ONBOARDING_TOUR_STEPS.length, 6);
  const ids = ONBOARDING_TOUR_STEPS.map((s) => s.id);
  assert.deepEqual(ids, [
    'dashboard-overview',
    'timetable-classes',
    'calendar-sync',
    'pomodoro-timer',
    'qr-attendance',
    'results-achievements',
  ]);
  for (const step of ONBOARDING_TOUR_STEPS) {
    assert.ok(step.title.length > 0);
    assert.ok(step.description.length > 0);
    assert.ok(step.highlights.length >= 2);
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
