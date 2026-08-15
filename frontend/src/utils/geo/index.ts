// Geo helpers: haversine distance + formatting for the tactical HUD.

export interface Coord {
  latitude: number;
  longitude: number;
}

const R = 6371000; // earth radius meters
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: Coord, b: Coord): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(m: number | null | undefined): string {
  if (m === null || m === undefined || Number.isNaN(m)) return "----";
  if (m < 1000) return `${Math.round(m)} M`;
  return `${(m / 1000).toFixed(2)} KM`;
}

export function formatCoord(c: Coord | null | undefined): string {
  if (!c) return "--.------, --.------";
  const lat = c.latitude.toFixed(6);
  const lon = c.longitude.toFixed(6);
  return `${lat}, ${lon}`;
}

// latitudeDelta suitable for framing a circle of `radius` meters.
export function deltaForRadius(radius: number): number {
  const d = (radius * 3.2) / 111000;
  return Math.max(0.004, d);
}
