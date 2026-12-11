import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIGITAL_ZOOM_CAPS,
  MAX_HARDWARE_ZOOM,
  resolveCameraZoomCapabilities,
  clampZoomValue,
  getZoomPresets,
  computePinchZoom,
  computeDigitalCropRect,
  formatZoomLabel,
} from '../.tmp-test/lib/cameraZoomHelper.js';

test('resolveCameraZoomCapabilities extracts hardware zoom range, caps at 8x, and detects torch', () => {
  const hw = resolveCameraZoomCapabilities({
    zoom: { min: 1, max: 12, step: 0.1 },
    torch: true,
  });
  assert.deepEqual(hw, {
    mode: 'hardware',
    min: 1,
    max: MAX_HARDWARE_ZOOM,
    step: 0.1,
    supportsTorch: true,
  });

  const sub1Min = resolveCameraZoomCapabilities({
    zoom: { min: 0.6, max: 4.5, step: 0.2 },
    torch: false,
  });
  assert.deepEqual(sub1Min, {
    mode: 'hardware',
    min: 0.6,
    max: 4.5,
    step: 0.2,
    supportsTorch: false,
  });

  const missingZoom = resolveCameraZoomCapabilities({ torch: true });
  assert.deepEqual(missingZoom, {
    ...DEFAULT_DIGITAL_ZOOM_CAPS,
    supportsTorch: true,
  });

  const flatRange = resolveCameraZoomCapabilities({
    zoom: { min: 1, max: 1, step: 0.1 },
  });
  assert.deepEqual(flatRange, {
    ...DEFAULT_DIGITAL_ZOOM_CAPS,
    supportsTorch: false,
  });

  assert.deepEqual(resolveCameraZoomCapabilities(null), {
    ...DEFAULT_DIGITAL_ZOOM_CAPS,
    supportsTorch: false,
  });
});

test('clampZoomValue clamps to bounds and snaps cleanly to step precision', () => {
  assert.equal(clampZoomValue(0.2, 1, 5, 0.1), 1);
  assert.equal(clampZoomValue(9, 1, 5, 0.1), 5);
  assert.equal(clampZoomValue(2.34, 1, 5, 0.1), 2.3);
  assert.equal(clampZoomValue(1.37, 1, 5, 0.25), 1.25);
  assert.equal(clampZoomValue(Number.NaN, 1, 5, 0.1), 1);
});

test('getZoomPresets returns presets within camera zoom bounds', () => {
  assert.deepEqual(getZoomPresets(1, 8), [1, 2, 3, 5]);
  assert.deepEqual(getZoomPresets(0.6, 5), [1, 2, 3, 5]);
  assert.deepEqual(getZoomPresets(1, 3.5), [1, 2, 3]);
  assert.deepEqual(getZoomPresets(1, 2.4), [1, 2]);
  assert.deepEqual(getZoomPresets(1.5, 4), [2, 3]);
});

test('computePinchZoom scales proportionally from initial distance and clamps safely', () => {
  assert.equal(computePinchZoom(1, 100, 200, 1, 5, 0.1), 2);
  assert.equal(computePinchZoom(2, 200, 100, 1, 5, 0.1), 1);
  assert.equal(computePinchZoom(3, 100, 300, 1, 5, 0.1), 5);
  assert.equal(computePinchZoom(2, 0, 150, 1, 5, 0.1), 2);
  assert.equal(computePinchZoom(2, 100, -10, 1, 5, 0.1), 2);
});

test('computeDigitalCropRect computes centered 1/zoom source rect cleanly', () => {
  assert.deepEqual(computeDigitalCropRect(1920, 1080, 1), {
    sx: 0,
    sy: 0,
    sw: 1920,
    sh: 1080,
  });
  assert.deepEqual(computeDigitalCropRect(1920, 1080, 2), {
    sx: 480,
    sy: 270,
    sw: 960,
    sh: 540,
  });
  assert.deepEqual(computeDigitalCropRect(1000, 1000, 4), {
    sx: 375,
    sy: 375,
    sw: 250,
    sh: 250,
  });
});

test('formatZoomLabel formats clean x suffixes', () => {
  assert.equal(formatZoomLabel(1), '1x');
  assert.equal(formatZoomLabel(1.0), '1x');
  assert.equal(formatZoomLabel(1.5), '1.5x');
  assert.equal(formatZoomLabel(2.34), '2.3x');
});
