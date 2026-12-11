/**
 * The house model is shown only on 16623 Red Gully Dr, Sugar Land, TX 77498.
 * Any other GPS fix (Houston, Austin, anywhere) must get the plain pin, no house.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HOME_LOT, isAtHomeLot, metersBetween } from '../src/core/home-lot.js';

describe('home lot check', () => {
  it('is true exactly on the home coordinates', () => {
    assert.equal(isAtHomeLot(HOME_LOT.lat, HOME_LOT.lng), true);
  });

  it('is true for a phone fix a few metres away', () => {
    assert.equal(isAtHomeLot(HOME_LOT.lat + 0.00023, HOME_LOT.lng, 10), true);
  });

  it('is false for downtown Houston', () => {
    assert.equal(isAtHomeLot(29.7604, -95.3698, 10), false);
  });

  it('is false for a neighbour block (~300 m away)', () => {
    assert.equal(isAtHomeLot(HOME_LOT.lat + 0.0027, HOME_LOT.lng, 10), false);
  });

  it('is false for Sugar Land city centre, a different place in the same town', () => {
    assert.equal(isAtHomeLot(29.6196, -95.6349, 10), false);
  });

  it('does not match a very coarse fix just because accuracy is large', () => {
    assert.equal(isAtHomeLot(29.7604, -95.3698, 5000), false);
  });

  it('rejects bad numbers', () => {
    assert.equal(isAtHomeLot(NaN, -95.67), false);
    assert.equal(isAtHomeLot(29.64, undefined), false);
  });

  it('haversine distance is sane (1 degree latitude ~ 111 km)', () => {
    const d = metersBetween(29, -95, 30, -95);
    assert.ok(Math.abs(d - 111195) < 300, `got ${d}`);
  });
});
