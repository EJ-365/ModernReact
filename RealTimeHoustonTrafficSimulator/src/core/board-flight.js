/**
 * Airport-board row filter.
 * Live ADS-B flights are rebuilt into board rows with no schedule times.
 * Their status text is altitude and speed ("28000 ft · 450 kts", "Departing IAH · …"),
 * which is not a schedule status, so they must still count as current while airborne.
 */

function parseMaybeTime(t) {
  if (t == null || t === '') return null;
  if (typeof t === 'number') return t > 1e12 ? t : t * 1000;
  const n = Date.parse(t);
  return Number.isFinite(n) ? n : null;
}

/**
 * @param {object|null|undefined} f
 * @param {number} [now]
 * @returns {boolean}
 */
export function isBoardFlightCurrent(f, now = Date.now()) {
  if (!f) return false;
  const ata = parseMaybeTime(f.ata);
  if (ata && now - ata > 20 * 60000) return false;
  const st = String(f.status || '').toLowerCase();
  if (/arrived|cancelled|canceled|diverted/.test(st) && (!ata || now - ata > 10 * 60000)) return false;
  const eta = parseMaybeTime(f.eta);
  const etd = parseMaybeTime(f.atd) || parseMaybeTime(f.etd);
  if (eta && now - eta > 2 * 3600000) return false;
  if (etd && now - etd > 16 * 3600000 && (!eta || eta < now - 30 * 60000)) return false;
  if (eta && eta >= now - 30 * 60000 && eta <= now + 12 * 3600000) return true;
  if (etd && etd >= now - 4 * 3600000 && etd <= now + 8 * 3600000) return true;
  if (/en route|airborne|departed|taxi|approach|landing|scheduled|filed/.test(st)) return true;
  if (f.kind === 'live' && !f.onGround) return true;
  return false;
}

/**
 * Rows the board actually draws. Header count and the empty state must use this,
 * not the unfiltered pack, or the header reports flights the list does not show.
 * @param {object[]|null|undefined} rows
 * @param {number} [now]
 * @param {number} [limit]
 */
export function currentBoardRows(rows, now = Date.now(), limit = 14) {
  const out = [];
  for (const f of rows || []) {
    if (!isBoardFlightCurrent(f, now)) continue;
    out.push(f);
    if (out.length >= limit) break;
  }
  return out;
}
