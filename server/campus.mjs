// Campus configuration loader. Source of truth: server/campus.json
// (campus name, map center/zoom, landmark list). Falls back to the default
// sample below when the file is missing or malformed.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const FALLBACK = {
  name: 'Luwas',
  map: { center: { lat: 10.297, lng: 123.895 }, zoom: 16 },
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

let cached = null;

export function loadCampusConfig() {
  if (cached) return cached;
  try {
    cached = JSON.parse(readFileSync(join(__dirname, 'campus.json'), 'utf8')).campus ?? FALLBACK;
  } catch {
    cached = FALLBACK;
  }
  return cached;
}

export const CAMPUS = loadCampusConfig();
export const CAMPUS_CENTER = CAMPUS.map?.center ?? FALLBACK.map.center;
export const CAMPUS_ZOOM = CAMPUS.map?.zoom ?? FALLBACK.map.zoom;
export const CAMPUS_LANDMARKS = Array.isArray(CAMPUS.landmarks) && CAMPUS.landmarks.length > 0 ? CAMPUS.landmarks : FALLBACK.landmarks;
