/**
 * Demo mode lets the app run without a server, using the bundled mock directory.
 * It is on in development builds and off in production builds unless you opt in with
 * EXPO_PUBLIC_DEMO_MODE=true (for example for a capstone defence build).
 */
export const DEMO_ENABLED: boolean =
  __DEV__ || process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

/**
 * Map tiles come from a keyless provider. The app's map renderer is custom
 * (`TileMap`); it requests standard XYZ tiles for all three callers.
 *
 * Set EXPO_PUBLIC_TILE_URL in mobile/.env. Keep the {z}, {x} and {y} placeholders.
 * EXPO_PUBLIC_TILE_API_KEY is optional and is appended as `key=` only when present.
 * Example: https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=YOUR_KEY
 */
export const TILE_MAX_ZOOM = 19;
const configuredTileUrl = (process.env.EXPO_PUBLIC_TILE_URL ?? '').trim();
const configuredAttribution = (process.env.EXPO_PUBLIC_TILE_ATTRIBUTION ?? '').trim();
const configuredTileApiKey = (process.env.EXPO_PUBLIC_TILE_API_KEY ?? '').trim();

export const TILE_URL_TEMPLATE =
  configuredTileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = configuredAttribution || '© OpenStreetMap contributors';

export const TILES_CONFIGURED: boolean =
  TILE_URL_TEMPLATE.includes('{z}') &&
  TILE_URL_TEMPLATE.includes('{x}') &&
  TILE_URL_TEMPLATE.includes('{y}');

/** Returns null when no usable provider is configured, so the map can show its fallback. */
export function tileUrlFor(z: number, x: number, y: number): string | null {
  if (!TILES_CONFIGURED) return null;
  const withPlaceholders = TILE_URL_TEMPLATE.replace(/\{z\}/g, String(z))
    .replace(/\{x\}/g, String(x))
    .replace(/\{y\}/g, String(y));
  if (!configuredTileApiKey) return withPlaceholders;
  return `${withPlaceholders}${withPlaceholders.includes('?') ? '&' : '?'}key=${encodeURIComponent(configuredTileApiKey)}`;
}
