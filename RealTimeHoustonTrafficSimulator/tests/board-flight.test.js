import test from 'node:test';
import assert from 'node:assert/strict';
import { isBoardFlightCurrent, currentBoardRows } from '../src/core/board-flight.js';

const NOW = Date.parse('2026-12-08T18:00:00Z');

function adsb(status, extra = {}) {
  return {
    kind: 'live',
    onGround: false,
    status,
    eta: null,
    etd: null,
    atd: null,
    ata: null,
    cs: 'UAL123',
    ...extra,
  };
}

test('airborne ADS-B rows with altitude status stay on the board', () => {
  const statuses = [
    'Live ADS-B',
    '28000 ft · 450 kts',
    'Climbing IAH · 4000 ft · 180 kts',
    'Departing HOU · 800 ft · 160 kts',
    'Final IAH · 2500 ft · 140 kts',
  ];
  for (const status of statuses) {
    assert.equal(isBoardFlightCurrent(adsb(status), NOW), true, status);
  }
});

test('parked, cancelled, and stale-ETA flights stay off the board', () => {
  assert.equal(isBoardFlightCurrent(adsb('1200 ft · 8 kts', { onGround: true }), NOW), false);
  assert.equal(isBoardFlightCurrent(adsb('Cancelled'), NOW), false);
  assert.equal(isBoardFlightCurrent(adsb('Arrived'), NOW), false);
  assert.equal(
    isBoardFlightCurrent(adsb('28000 ft · 450 kts', { eta: NOW - 3 * 3600000 }), NOW),
    false,
  );
});

test('schedule window and schedule status still qualify', () => {
  assert.equal(isBoardFlightCurrent(adsb('Live ADS-B', { eta: NOW + 3600000 }), NOW), true);
  assert.equal(
    isBoardFlightCurrent({ kind: 'board', status: 'Scheduled', eta: null, etd: null }, NOW),
    true,
  );
});

test('header count uses the rows the board will draw', () => {
  const rows = [
    adsb('28000 ft · 450 kts', { cs: 'UAL1' }),
    adsb('Climbing IAH · 4000 ft · 180 kts', { cs: 'SWA2' }),
    adsb('Cancelled', { cs: 'DAL3' }),
    adsb('800 ft · 20 kts', { onGround: true, cs: 'N123' }),
  ];
  const show = currentBoardRows(rows, NOW);
  assert.deepEqual(show.map((f) => f.cs), ['UAL1', 'SWA2']);
  assert.notEqual(show.length, rows.length);
});
