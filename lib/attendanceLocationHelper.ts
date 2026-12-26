import type { AttendanceLocationStatus, ClassEntry } from './types';

export const CAMPUS_GEOFENCE_RADIUS_M = 500;
export const NOMINATIM_TIMEOUT_MS = 3000;

export interface CampusGeofence {
  id: string;
  name: string;
  shortName: string;
  lat: number;
  lng: number;
  radiusM: number;
}

export const UNIKL_CAMPUS_GEOFENCES: readonly CampusGeofence[] = [
  {
    id: 'ubis-qcm',
    name: 'UniKL UBIS — Quill City Mall (QCM)',
    shortName: 'UniKL UBIS (QCM)',
    lat: 3.159641,
    lng: 101.699972,
    radiusM: CAMPUS_GEOFENCE_RADIUS_M,
  },
  {
    id: 'ubis-gurney',
    name: 'UniKL UBIS — Jalan Gurney (Kg. Datuk Keramat)',
    shortName: 'UniKL UBIS (Jalan Gurney)',
    lat: 3.167070,
    lng: 101.720520,
    radiusM: CAMPUS_GEOFENCE_RADIUS_M,
  },
];

export interface GpsCoordinates {
  lat: number;
  lng: number;
  accuracyM?: number;
}

export interface LocationVerificationResult {
  status: AttendanceLocationStatus;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  campusName?: string;
  distanceM?: number;
  locationLabel?: string;
  verifiedAt: string;
}

const EARTH_RADIUS_M = 6_371_000;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes the great-circle Haversine distance in meters between two WGS84 points.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !isFiniteNumber(lat1) ||
    !isFiniteNumber(lng1) ||
    !isFiniteNumber(lat2) ||
    !isFiniteNumber(lng2)
  ) {
    return Infinity;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const radLat1 = toRadians(lat1);
  const radLat2 = toRadians(lat2);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);

  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(radLat1) * Math.cos(radLat2) * sinHalfLng * sinHalfLng;
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  const distance = EARTH_RADIUS_M * c;

  return Number.isFinite(distance) && distance >= 0 ? distance : 0;
}

/**
 * Returns true for Online / MS Teams classes that do not require on-campus GPS check-in.
 */
export function isOnlineClassEntry(
  entry: Pick<ClassEntry, 'isOnline' | 'room'> | null | undefined
): boolean {
  if (!entry) return false;
  if (entry.isOnline === true) return true;
  const room = typeof entry.room === 'string' ? entry.room.toLowerCase() : '';
  return room.includes('ms teams') || room.includes('online');
}

/**
 * Evaluates captured GPS coordinates against UniKL UBIS campus geofences (500 m radius each).
 */
export function evaluateCampusGeofence(
  coords: GpsCoordinates,
  verifiedAt = new Date().toISOString()
): LocationVerificationResult {
  const safeAccuracy =
    isFiniteNumber(coords.accuracyM) && coords.accuracyM >= 0
      ? Math.round(coords.accuracyM)
      : undefined;

  if (
    !isFiniteNumber(coords.lat) ||
    !isFiniteNumber(coords.lng) ||
    coords.lat < -90 ||
    coords.lat > 90 ||
    coords.lng < -180 ||
    coords.lng > 180
  ) {
    return {
      status: 'off_campus_flagged',
      accuracyM: safeAccuracy,
      verifiedAt,
    };
  }

  let nearest = UNIKL_CAMPUS_GEOFENCES[0];
  let minDistance = Infinity;

  for (const campus of UNIKL_CAMPUS_GEOFENCES) {
    const dist = haversineDistanceMeters(
      coords.lat,
      coords.lng,
      campus.lat,
      campus.lng
    );
    if (dist < minDistance) {
      minDistance = dist;
      nearest = campus;
    }
  }

  const distanceM = Math.max(0, Math.round(minDistance));

  if (minDistance <= nearest.radiusM) {
    return {
      status: 'on_campus',
      lat: coords.lat,
      lng: coords.lng,
      accuracyM: safeAccuracy,
      campusName: nearest.name,
      distanceM,
      locationLabel: `${nearest.shortName} (${distanceM} m)`,
      verifiedAt,
    };
  }

  return {
    status: 'off_campus_flagged',
    lat: coords.lat,
    lng: coords.lng,
    accuracyM: safeAccuracy,
    campusName: nearest.name,
    distanceM,
    locationLabel: undefined,
    verifiedAt,
  };
}

/**
 * Formats off-campus distance in kilometers for the bold red badge.
 */
export function formatOffCampusDistanceLabel(distanceM?: number | null): string {
  if (!isFiniteNumber(distanceM) || distanceM < 0) {
    return 'unknown distance';
  }
  const km = distanceM / 1000;
  if (distanceM >= 1000) {
    return `${km.toFixed(1)} km away`;
  }
  return `${km.toFixed(2)} km away`;
}

/**
 * Builds a Google Maps pin URL for valid coordinates, or null if invalid.
 */
export function buildGoogleMapsUrl(lat: number, lng: number): string | null {
  if (
    !isFiniteNumber(lat) ||
    !isFiniteNumber(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

interface NominatimAddress {
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  city_district?: string;
  town?: string;
  city?: string;
  state?: string;
}

interface NominatimResponse {
  name?: string;
  display_name?: string;
  address?: NominatimAddress;
}

/**
 * Reverse-geocodes coordinates to a concise area label via OpenStreetMap Nominatim
 * with a strict timeout (default 3s) and graceful null fallback.
 */
export async function reverseGeocodeAreaName(
  lat: number,
  lng: number,
  timeoutMs = NOMINATIM_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch
): Promise<string | null> {
  if (
    !isFiniteNumber(lat) ||
    !isFiniteNumber(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    typeof fetchImpl !== 'function'
  ) {
    return null;
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const safeTimeout =
    isFiniteNumber(timeoutMs) && timeoutMs > 0 ? timeoutMs : NOMINATIM_TIMEOUT_MS;
  const timerId = controller
    ? setTimeout(() => {
        controller.abort();
      }, safeTimeout)
    : null;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6)
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&zoom=16&addressdetails=1`;

    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res || !res.ok) {
      return null;
    }

    const data = (await res.json()) as NominatimResponse | null;
    if (!data || typeof data !== 'object') {
      return null;
    }

    const addr = data.address;
    if (addr && typeof addr === 'object') {
      const primary = [
        addr.suburb,
        addr.neighbourhood,
        addr.quarter,
        addr.city_district,
        addr.town,
        addr.city,
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find((v) => v.length > 0);

      const secondary = [addr.city, addr.state]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find(
          (v) =>
            v.length > 0 &&
            (!primary || v.toLowerCase() !== primary.toLowerCase())
        );

      if (primary && secondary) {
        return `${primary}, ${secondary}`;
      }
      if (primary) {
        return primary;
      }
      if (secondary) {
        return secondary;
      }
    }

    if (typeof data.name === 'string' && data.name.trim()) {
      return data.name.trim();
    }

    if (typeof data.display_name === 'string' && data.display_name.trim()) {
      const segments = data.display_name
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length > 0) {
        return segments.slice(0, 2).join(', ');
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  }
}
