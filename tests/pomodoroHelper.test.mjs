import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POMODORO_LIMITS,
  clampMinutes,
  valueToAngle,
  angleToValue,
  getRemainingMs,
  advancePhase,
  enterRingingState,
  stopAlarmAndAdvance,
  rollDailyStats,
  formatMMSS,
} from '../.tmp-test/lib/pomodoroHelper.js';

test('POMODORO_LIMITS and clampMinutes enforce study (5-90) and break (1-30) bounds', () => {
  assert.deepEqual(POMODORO_LIMITS, {
    study: { min: 5, max: 90, default: 25 },
    break: { min: 1, max: 30, default: 5 },
  });

  assert.equal(clampMinutes('study', 2), 5);
  assert.equal(clampMinutes('study', 120), 90);
  assert.equal(clampMinutes('study', 42.6), 43);
  assert.equal(clampMinutes('study', Number.NaN), 25);

  assert.equal(clampMinutes('break', 0), 1);
  assert.equal(clampMinutes('break', 45), 30);
  assert.equal(clampMinutes('break', 15), 15);
  assert.equal(clampMinutes('break', Number.POSITIVE_INFINITY), 5);
});

test('valueToAngle and angleToValue map 270-deg sweep (-135..+135) and clamp dead-zone without wraparound', () => {
  // Endpoints and midpoint (0 deg = 12 o'clock)
  assert.equal(valueToAngle(5, 5, 90), -135);
  assert.equal(valueToAngle(90, 5, 90), 135);
  assert.equal(valueToAngle(15, 5, 25), 0);

  assert.equal(angleToValue(-135, 5, 90), 5);
  assert.equal(angleToValue(0, 5, 25), 15);
  assert.equal(angleToValue(135, 5, 90), 90);

  // Dead-zone clamping (bottom arc 135..225 / -180..-135)
  assert.equal(angleToValue(155, 5, 90), 90);
  assert.equal(angleToValue(180, 5, 90), 90);
  assert.equal(angleToValue(-155, 5, 90), 5);
  assert.equal(angleToValue(225, 5, 90), 5);
  assert.equal(angleToValue(200, 5, 90), 5);

  // Step snapping
  assert.equal(angleToValue(0, 0, 100, 5), 50);
  assert.equal(angleToValue(67.5, 0, 100, 5), 75);
});

test('getRemainingMs computes idle, running, and paused remaining milliseconds', () => {
  const settings = { studyMinutes: 25, breakMinutes: 5 };
  const idleState = {
    phase: 'study',
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: 0,
    dayKey: '2026-12-05',
  };
  assert.equal(getRemainingMs(idleState, settings, 1_000_000), 25 * 60 * 1000);

  const runningState = {
    phase: 'study',
    status: 'running',
    phaseEndsAt: 1_060_000,
    remainingMsWhenPaused: null,
    completedToday: 1,
    dayKey: '2026-12-05',
  };
  assert.equal(getRemainingMs(runningState, settings, 1_000_000), 60_000);
  assert.equal(getRemainingMs(runningState, settings, 1_080_000), 0);

  const pausedState = {
    phase: 'break',
    status: 'paused',
    phaseEndsAt: null,
    remainingMsWhenPaused: 123_456,
    completedToday: 2,
    dayKey: '2026-12-05',
  };
  assert.equal(getRemainingMs(pausedState, settings, 9_999_999), 123_456);
});

test('advancePhase transitions study -> break (incrementing completedToday) and break -> study, rolling dayKey', () => {
  const settings = { studyMinutes: 30, breakMinutes: 10 };
  const nowMs = new Date(2026, 11, 5, 14, 0, 0).getTime();

  const studyState = {
    phase: 'study',
    status: 'running',
    phaseEndsAt: nowMs,
    remainingMsWhenPaused: null,
    completedToday: 2,
    dayKey: '2026-12-05',
  };

  const toBreak = advancePhase(studyState, settings, nowMs, true);
  assert.equal(toBreak.phase, 'break');
  assert.equal(toBreak.status, 'running');
  assert.equal(toBreak.completedToday, 3);
  assert.equal(toBreak.phaseEndsAt, nowMs + 10 * 60 * 1000);
  assert.equal(toBreak.remainingMsWhenPaused, null);
  assert.equal(toBreak.dayKey, '2026-12-05');

  const toStudyIdle = advancePhase(toBreak, settings, nowMs, false);
  assert.equal(toStudyIdle.phase, 'study');
  assert.equal(toStudyIdle.status, 'idle');
  assert.equal(toStudyIdle.completedToday, 3);
  assert.equal(toStudyIdle.phaseEndsAt, null);

  // Advancing across midnight resets yesterday's counter before incrementing
  const yesterdayStudy = {
    phase: 'study',
    status: 'running',
    phaseEndsAt: nowMs,
    remainingMsWhenPaused: null,
    completedToday: 4,
    dayKey: '2026-12-04',
  };
  const rolledBreak = advancePhase(yesterdayStudy, settings, nowMs, true);
  assert.equal(rolledBreak.dayKey, '2026-12-05');
  assert.equal(rolledBreak.completedToday, 1);
});

test('rollDailyStats resets completedToday to 0 when local YYYY-MM-DD dayKey changes', () => {
  const prev = {
    phase: 'study',
    status: 'idle',
    phaseEndsAt: null,
    remainingMsWhenPaused: null,
    completedToday: 5,
    dayKey: '2026-12-04',
  };

  const sameDay = rollDailyStats(prev, new Date(2026, 11, 4, 23, 59, 0));
  assert.equal(sameDay.completedToday, 5);
  assert.equal(sameDay.dayKey, '2026-12-04');

  const nextDay = rollDailyStats(prev, new Date(2026, 11, 5, 0, 1, 0));
  assert.equal(nextDay.completedToday, 0);
  assert.equal(nextDay.dayKey, '2026-12-05');
});

test('formatMMSS clamps >= 0 and formats ceil seconds as MM:SS', () => {
  assert.equal(formatMMSS(25 * 60 * 1000), '25:00');
  assert.equal(formatMMSS(5 * 60 * 1000), '05:00');
  assert.equal(formatMMSS(61_000), '01:01');
  assert.equal(formatMMSS(1), '00:01');
  assert.equal(formatMMSS(0), '00:00');
  assert.equal(formatMMSS(-2500), '00:00');
});

test('enterRingingState enters ringing with 0ms remaining and increments completedToday for study only', () => {
  const settings = { studyMinutes: 25, breakMinutes: 5 };
  const nowMs = new Date(2026, 11, 5, 14, 30, 0).getTime();

  const runningStudy = {
    phase: 'study',
    status: 'running',
    phaseEndsAt: nowMs,
    remainingMsWhenPaused: null,
    completedToday: 1,
    dayKey: '2026-12-05',
  };

  const ringingStudy = enterRingingState(runningStudy, nowMs);
  assert.equal(ringingStudy.phase, 'study');
  assert.equal(ringingStudy.status, 'ringing');
  assert.equal(ringingStudy.phaseEndsAt, null);
  assert.equal(ringingStudy.remainingMsWhenPaused, 0);
  assert.equal(ringingStudy.completedToday, 2);
  assert.equal(getRemainingMs(ringingStudy, settings, nowMs + 5000), 0);

  const runningBreak = {
    phase: 'break',
    status: 'running',
    phaseEndsAt: nowMs,
    remainingMsWhenPaused: null,
    completedToday: 2,
    dayKey: '2026-12-05',
  };

  const ringingBreak = enterRingingState(runningBreak, nowMs);
  assert.equal(ringingBreak.phase, 'break');
  assert.equal(ringingBreak.status, 'ringing');
  assert.equal(ringingBreak.completedToday, 2);
});

test('stopAlarmAndAdvance queues break/study in idle (or running) without double-counting completedToday', () => {
  const settings = { studyMinutes: 25, breakMinutes: 7 };
  const nowMs = new Date(2026, 11, 5, 15, 0, 0).getTime();

  const ringingStudy = {
    phase: 'study',
    status: 'ringing',
    phaseEndsAt: null,
    remainingMsWhenPaused: 0,
    completedToday: 2,
    dayKey: '2026-12-05',
  };

  const breakIdle = stopAlarmAndAdvance(ringingStudy, settings, nowMs, false);
  assert.equal(breakIdle.phase, 'break');
  assert.equal(breakIdle.status, 'idle');
  assert.equal(breakIdle.phaseEndsAt, null);
  assert.equal(breakIdle.remainingMsWhenPaused, null);
  assert.equal(breakIdle.completedToday, 2);
  assert.equal(getRemainingMs(breakIdle, settings, nowMs), 7 * 60 * 1000);

  const breakRunning = stopAlarmAndAdvance(ringingStudy, settings, nowMs, true);
  assert.equal(breakRunning.phase, 'break');
  assert.equal(breakRunning.status, 'running');
  assert.equal(breakRunning.phaseEndsAt, nowMs + 7 * 60 * 1000);
  assert.equal(breakRunning.completedToday, 2);

  const ringingBreak = {
    phase: 'break',
    status: 'ringing',
    phaseEndsAt: null,
    remainingMsWhenPaused: 0,
    completedToday: 2,
    dayKey: '2026-12-05',
  };
  const studyIdle = stopAlarmAndAdvance(ringingBreak, settings, nowMs, false);
  assert.equal(studyIdle.phase, 'study');
  assert.equal(studyIdle.status, 'idle');
  assert.equal(studyIdle.completedToday, 2);
});
