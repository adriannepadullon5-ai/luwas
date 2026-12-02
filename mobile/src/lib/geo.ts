import { CAMPUS_CENTER, CAMPUS_LANDMARKS, CAMPUS_RADIUS_METERS } from './campus';

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearestLandmark(lat: number, lng: number): string {
  if (distanceMeters({ lat, lng }, CAMPUS_CENTER) > CAMPUS_RADIUS_METERS) return 'Off-campus location';
  let best = CAMPUS_LANDMARKS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const landmark of CAMPUS_LANDMARKS) {
    const distance = distanceMeters({ lat, lng }, landmark);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = landmark;
    }
  }
  if (bestDistance < 45) return best.name;
  return `Near ${best.name}`;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/** encodeURIComponent leaves ( and ) alone; encode them too so the link survives chat apps. */
const encodeQuery = (value: string) =>
  encodeURIComponent(value).replace(/[()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function mapsUrl(lat: number, lng: number, label?: string): string {
  // Encode the whole query: a raw space or parenthesis in a URL can make openURL fail on some phones.
  const query = label ? `${lat},${lng} (${label})` : `${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeQuery(query)}`;
}
