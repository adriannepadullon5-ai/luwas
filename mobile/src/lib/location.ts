import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { CAMPUS_CENTER } from '../data/seed';
import { LocationSource, SavedLocation } from '../types';
import { nearestLandmark } from './geo';

export interface LocationSnapshot {
  lat: number;
  lng: number;
  label: string;
  accuracy?: number;
  /**
   * gps          a fresh position fix
   * last-known   the most recent cached fix (see ageSeconds)
   * unavailable  no position at all; lat/lng are only a placeholder and must not be trusted
   */
  source: LocationSource;
  ageSeconds?: number;
}

export type LocationPermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export interface LocationPermissionInfo {
  status: LocationPermissionStatus;
  /** False when the OS will no longer show a permission prompt; the user must use Settings. */
  canAskAgain: boolean;
  label: string;
}

const FIX_TIMEOUT_MS = 8_000;
/** When the student already chose a landmark, do not make an SOS wait the full GPS timeout. */
const MANUAL_FIX_TIMEOUT_MS = 3_500;
const PERMISSION_TIMEOUT_MS = 12_000;
const MAX_LAST_KNOWN_AGE_MS = 10 * 60_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Location timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * Ask for permission without assuming the browser supports the Permissions API.
 * Some browsers reject `navigator.permissions.query({ name: 'geolocation' })` but can still
 * prompt when `getCurrentPosition` runs, so on web we fall through and let that call ask.
 */
async function ensureLocationPermission(): Promise<void> {
  let canAskAgain = true;
  try {
    const current = await withTimeout(
      Location.getForegroundPermissionsAsync(),
      PERMISSION_TIMEOUT_MS,
    );
    if (current.status === 'granted') return;
    canAskAgain = current.canAskAgain;
  } catch {
    // No Permissions API (or the query is unsupported). Try requesting directly below.
  }

  if (!canAskAgain) throw new Error('Location permission denied');

  try {
    const requested = await withTimeout(
      Location.requestForegroundPermissionsAsync(),
      PERMISSION_TIMEOUT_MS,
    );
    if (requested.status !== 'granted') throw new Error('Location permission denied');
  } catch (error) {
    // On the web, geolocation itself can prompt even when the Permissions API cannot.
    if (Platform.OS !== 'web') throw error;
  }
}

/**
 * Best-effort position for an SOS. It never invents a location: it tries a fresh fix, then the
 * last known fix, then a campus landmark the student chose themselves. If none is available it
 * says so, so responders know to call the student.
 */
export async function getLocationSnapshot(
  manualLocation?: SavedLocation | null,
): Promise<LocationSnapshot> {
  try {
    const services = await Location.hasServicesEnabledAsync();
    if (!services) throw new Error('Location services are off');

    await ensureLocationPermission();

    try {
      const position = await withTimeout(
        Location.getCurrentPositionAsync({
          // Desktop browsers usually have no GPS. A balanced request can still resolve from
          // Wi-Fi/cell positioning, while native devices keep the more precise fix.
          accuracy:
            Platform.OS === 'web' ? Location.Accuracy.Balanced : Location.Accuracy.High,
        }),
        manualLocation ? MANUAL_FIX_TIMEOUT_MS : FIX_TIMEOUT_MS,
      );
      return {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        label: nearestLandmark(position.coords.latitude, position.coords.longitude),
        accuracy: position.coords.accuracy ?? undefined,
        source: 'gps',
      };
    } catch {
      const cached = await Location.getLastKnownPositionAsync({
        maxAge: MAX_LAST_KNOWN_AGE_MS,
      });
      if (!cached) throw new Error('No cached position');
      const ageSeconds = Math.max(0, Math.round((Date.now() - cached.timestamp) / 1000));
      return {
        lat: cached.coords.latitude,
        lng: cached.coords.longitude,
        label: `${nearestLandmark(cached.coords.latitude, cached.coords.longitude)} (last known, ${formatAge(ageSeconds)} ago)`,
        accuracy: cached.coords.accuracy ?? undefined,
        source: 'last-known',
        ageSeconds,
      };
    }
  } catch {
    if (manualLocation) return manualLocationSnapshot(manualLocation);
    return {
      lat: CAMPUS_CENTER.lat,
      lng: CAMPUS_CENTER.lng,
      label: 'Location unavailable: contact the student directly',
      source: 'unavailable',
    };
  }
}

/** A snapshot for a landmark the student picked on the map. No GPS call is made. */
export function manualLocationSnapshot(saved: SavedLocation): LocationSnapshot {
  return {
    lat: saved.lat,
    lng: saved.lng,
    label: `${saved.name} (selected by student)`,
    source: 'manual',
  };
}

function formatAge(seconds: number): string {
  if (seconds < 90) return `${seconds}s`;
  return `${Math.round(seconds / 60)} min`;
}

/**
 * Reads the current permission without prompting. `unavailable` means the platform could not
 * report the permission, not that the user denied it.
 */
export async function getLocationPermission(): Promise<LocationPermissionInfo> {
  try {
    return toPermissionInfo(await Location.getForegroundPermissionsAsync());
  } catch {
    return { status: 'unavailable', canAskAgain: true, label: 'Location unavailable' };
  }
}

/** Ask the OS/browser for location access. Returns the permission after the prompt. */
export async function requestLocationPermission(): Promise<LocationPermissionInfo> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    return toPermissionInfo(permission);
  } catch {
    if (Platform.OS !== 'web') {
      return { status: 'unavailable', canAskAgain: true, label: 'Location unavailable' };
    }
    // Some browsers cannot query geolocation permission but can still prompt for it.
    try {
      await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        FIX_TIMEOUT_MS,
      );
      return { status: 'granted', canAskAgain: true, label: 'Location on' };
    } catch (error) {
      if (isPermissionDenied(error)) {
        return { status: 'denied', canAskAgain: false, label: 'Location off' };
      }
      return { status: 'unavailable', canAskAgain: true, label: 'Location unavailable' };
    }
  }
}

function isPermissionDenied(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 1
  );
}

function toPermissionInfo(permission: {
  status: string;
  canAskAgain: boolean;
}): LocationPermissionInfo {
  if (permission.status === 'granted') {
    return { status: 'granted', canAskAgain: permission.canAskAgain, label: 'Location on' };
  }
  if (permission.status === 'denied') {
    // Browsers do not show the prompt again after a denial; the user must change site settings.
    return {
      status: 'denied',
      canAskAgain: Platform.OS === 'web' ? false : permission.canAskAgain,
      label: 'Location off',
    };
  }
  return {
    status: 'undetermined',
    canAskAgain: permission.canAskAgain,
    label: 'Location not set',
  };
}

export const CAMPUS_FALLBACK = CAMPUS_CENTER;
