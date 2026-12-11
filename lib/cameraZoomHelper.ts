export type ZoomControlMode = 'hardware' | 'digital';

export interface CameraZoomCapabilities {
  mode: ZoomControlMode;
  min: number;
  max: number;
  step: number;
  supportsTorch: boolean;
}

export interface RawTrackZoomCapability {
  min?: number;
  max?: number;
  step?: number;
}

export interface RawTrackCapabilitiesInput {
  zoom?: RawTrackZoomCapability | null;
  torch?: boolean;
}

export interface DigitalCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const MAX_HARDWARE_ZOOM = 8;

export const DEFAULT_DIGITAL_ZOOM_CAPS: Omit<
  CameraZoomCapabilities,
  'supportsTorch'
> = {
  mode: 'digital',
  min: 1,
  max: 5,
  step: 0.1,
};

const BASE_ZOOM_PRESETS = [1, 2, 3, 5];

function roundToPrecision(value: number, step: number): number {
  const safeStep = Number.isFinite(step) && step > 0 ? step : 0.1;
  const inv = Math.round(1 / safeStep);
  if (inv > 0 && Math.abs(inv * safeStep - 1) < 1e-6) {
    return Math.round(value * inv) / inv;
  }
  return Math.round(value * 100) / 100;
}

/**
 * Clamps a requested zoom factor within [min, max] and snaps to the step increment.
 */
export function clampZoomValue(
  value: number,
  min: number,
  max: number,
  step = 0.1
): number {
  const safeMin = Number.isFinite(min) && min > 0 ? min : 1;
  const safeMax = Number.isFinite(max) && max >= safeMin ? max : safeMin;
  const safeStep = Number.isFinite(step) && step > 0 ? step : 0.1;

  if (!Number.isFinite(value)) {
    return safeMin;
  }

  const clamped = Math.min(safeMax, Math.max(safeMin, value));
  const steps = Math.round((clamped - safeMin) / safeStep);
  const snapped = safeMin + steps * safeStep;
  const finalVal = Math.min(safeMax, Math.max(safeMin, snapped));
  return roundToPrecision(finalVal, safeStep);
}

/**
 * Resolves optical hardware zoom capabilities (capped at MAX_HARDWARE_ZOOM) and torch support,
 * falling back cleanly to 1x-5x center-crop digital zoom when hardware zoom is unavailable.
 */
export function resolveCameraZoomCapabilities(
  rawCaps?: RawTrackCapabilitiesInput | null
): CameraZoomCapabilities {
  const supportsTorch = Boolean(rawCaps && rawCaps.torch === true);
  const rawZoom = rawCaps?.zoom;

  if (
    rawZoom &&
    typeof rawZoom.min === 'number' &&
    typeof rawZoom.max === 'number' &&
    Number.isFinite(rawZoom.min) &&
    Number.isFinite(rawZoom.max) &&
    rawZoom.min > 0 &&
    rawZoom.max > rawZoom.min
  ) {
    const min = roundToPrecision(rawZoom.min, 0.1);
    const max = Math.min(MAX_HARDWARE_ZOOM, roundToPrecision(rawZoom.max, 0.1));
    if (max > min) {
      const rawStep =
        typeof rawZoom.step === 'number' &&
        Number.isFinite(rawZoom.step) &&
        rawZoom.step > 0
          ? rawZoom.step
          : 0.1;
      return {
        mode: 'hardware',
        min,
        max,
        step: Math.min(rawStep, 0.5),
        supportsTorch,
      };
    }
  }

  return {
    ...DEFAULT_DIGITAL_ZOOM_CAPS,
    supportsTorch,
  };
}

/**
 * Returns quick-tap zoom preset values available within [min, max].
 */
export function getZoomPresets(min: number, max: number): number[] {
  const safeMin = Number.isFinite(min) ? min : 1;
  const safeMax = Number.isFinite(max) ? max : 5;
  return BASE_ZOOM_PRESETS.filter(
    (p) => p >= safeMin - 1e-6 && p <= safeMax + 1e-6
  );
}

/**
 * Scales initialZoom proportionally by pinch gesture distance ratio and clamps safely.
 */
export function computePinchZoom(
  initialZoom: number,
  initialDistance: number,
  currentDistance: number,
  min: number,
  max: number,
  step = 0.1
): number {
  if (
    !Number.isFinite(initialDistance) ||
    !Number.isFinite(currentDistance) ||
    initialDistance <= 0 ||
    currentDistance <= 0
  ) {
    return clampZoomValue(initialZoom, min, max, step);
  }

  const ratio = currentDistance / initialDistance;
  return clampZoomValue(initialZoom * ratio, min, max, step);
}

/**
 * Computes the centered source rectangle for high-resolution digital crop decoding.
 */
export function computeDigitalCropRect(
  videoWidth: number,
  videoHeight: number,
  zoom: number
): DigitalCropRect {
  const w = Math.max(1, Math.round(videoWidth));
  const h = Math.max(1, Math.round(videoHeight));
  if (!Number.isFinite(zoom) || zoom <= 1) {
    return { sx: 0, sy: 0, sw: w, sh: h };
  }

  const sw = Math.max(1, Math.round(w / zoom));
  const sh = Math.max(1, Math.round(h / zoom));
  const sx = Math.max(0, Math.round((w - sw) / 2));
  const sy = Math.max(0, Math.round((h - sh) / 2));

  return { sx, sy, sw, sh };
}

/**
 * Formats a numeric zoom level as a clean UI label ('1x', '1.5x', '2.3x').
 */
export function formatZoomLabel(zoom: number): string {
  const rounded = Math.round(zoom * 10) / 10;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(/\.0$/, '');
  return `${text}x`;
}
