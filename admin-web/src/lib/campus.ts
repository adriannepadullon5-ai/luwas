export interface CampusLandmark {
  name: string;
  lat: number;
  lng: number;
}

export interface CampusConfig {
  name: string;
  center: { lat: number; lng: number };
  zoom: number;
  landmarks: CampusLandmark[];
}

// Campus defaults (mirrors server/campus.json). Keep in sync when the campus
// moves; server/campus.json is authoritative for the sync server.
export const CAMPUS: CampusConfig = {
  name: 'Luwas',
  center: { lat: 10.297, lng: 123.895 },
  zoom: 16,
  landmarks: [
    { name: 'Campus Main Gate', lat: 10.2974, lng: 123.8937 },
    { name: 'Main Library', lat: 10.2968, lng: 123.8946 },
    { name: 'Administration Building', lat: 10.2983, lng: 123.8929 },
    { name: 'Nursing Building', lat: 10.2989, lng: 123.8925 },
    { name: 'Engineering Building', lat: 10.2977, lng: 123.8962 },
    { name: 'IT Building', lat: 10.2961, lng: 123.8931 },
    { name: 'Gymnasium', lat: 10.2996, lng: 123.8912 },
    { name: 'Student Center', lat: 10.2971, lng: 123.8954 },
    { name: 'Cafeteria', lat: 10.2986, lng: 123.8948 },
    { name: 'University Chapel', lat: 10.2958, lng: 123.8922 },
    { name: 'Sports Field', lat: 10.3002, lng: 123.8931 },
    { name: 'Parking Lot A', lat: 10.2964, lng: 123.892 },
  ],
};

export const CAMPUS_CENTER = CAMPUS.center;
export const CAMPUS_ZOOM = CAMPUS.zoom;

const EARTH_RADIUS_M = 6_371_000;
const toRad = (value: number) => (value * Math.PI) / 180;

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function nearestLandmark(lat: number, lng: number): CampusLandmark | null {
  let best = CAMPUS.landmarks[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const landmark of CAMPUS.landmarks) {
    const distance = distanceMeters({ lat, lng }, landmark);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = landmark;
    }
  }
  if (bestDistance > 450) return null;
  return best;
}

export function landmarkLabel(lat: number, lng: number): string {
  const best = nearestLandmark(lat, lng);
  if (!best) return 'Off-campus location';
  const distance = distanceMeters({ lat, lng }, best);
  if (distance < 45) return best.name;
  return `Near ${best.name}`;
}
