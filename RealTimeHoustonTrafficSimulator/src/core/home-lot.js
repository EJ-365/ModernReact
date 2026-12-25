/**
 * Owner's home lot: 16623 Red Gully Dr, Sugar Land, TX 77498.
 * The house model and house-pin are shown ONLY when the GPS fix is on this lot.
 * Every other location gets the plain location pin (no house).
 */
export const HOME_LOT = Object.freeze({
  lat: 29.640889,
  lng: -95.671661,
  label: 'Home', /* the street address is never shipped to the page */
});

const METERS_PER_MILE = 1609.344;
const BASE_RADIUS_M = 60;   // house-sized lot margin
const MAX_ACC_PAD_M = 150;  // GPS accuracy can widen the match, capped so coarse fixes stay honest

/** Great-circle distance in metres (haversine). */
export function metersBetween(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * True only when the fix is on the owner's lot.
 * accuracyM (optional) widens the match a little for noisy fixes, up to MAX_ACC_PAD_M.
 */
export function isAtHomeLot(lat, lng, accuracyM = 0, home = HOME_LOT) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const pad = Number.isFinite(accuracyM) ? Math.min(Math.max(accuracyM, 0), MAX_ACC_PAD_M) : 0;
  return metersBetween(lat, lng, home.lat, home.lng) <= BASE_RADIUS_M + pad;
}

export { METERS_PER_MILE };
