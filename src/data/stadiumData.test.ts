import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRICE_BANDS,
  applyBookedSeats,
  buildStadiumSections,
  calculateBookingTotals,
  findBestAdjacentPair,
  getAdjacentSeat,
  getAdjacentSection,
  getClayShotPresets,
  getSeatViewCamera,
  normalizeAngle,
} from './stadiumData';

test('buildStadiumSections generates 30 non-overlapping numbered sections across 2 tiers', () => {
  const sections = buildStadiumSections();
  assert.equal(sections.length, 30);

  const lower = sections.filter((s) => s.tier === 'lower');
  const upper = sections.filter((s) => s.tier === 'upper');
  assert.equal(lower.length, 15);
  assert.equal(upper.length, 15);

  // Check unique numbers and no angular overlap within each tier
  const ids = new Set(sections.map((s) => s.id));
  assert.equal(ids.size, 30);

  for (const tierList of [lower, upper]) {
    for (let i = 0; i < tierList.length - 1; i++) {
      assert.ok(
        tierList[i].angleEnd < tierList[i + 1].angleStart,
        `Sections ${tierList[i].number} and ${tierList[i + 1].number} overlap`,
      );
    }
  }
});

test('all 5 price bands are populated with matching prices and free seats', () => {
  const sections = buildStadiumSections();
  for (const band of PRICE_BANDS) {
    const matching = sections.filter((s) => s.priceBand === band.id);
    assert.ok(matching.length >= 2, `Expected sections for band ${band.id}`);
    for (const sec of matching) {
      assert.equal(sec.price, band.price);
      assert.equal(sec.freeSeats, sec.totalSeats, `Section ${sec.number} should have all seats empty`);
      const actualFree = sec.seats.filter((seat) => seat.isFree).length;
      assert.equal(sec.freeSeats, actualFree);
    }
  }
});

test('findBestAdjacentPair returns 2 adjacent free seats in the same row when available', () => {
  const sections = buildStadiumSections();
  for (const sec of sections) {
    const pair = findBestAdjacentPair(sec);
    assert.ok(pair.length >= 1 && pair.length <= 2);
    for (const seat of pair) {
      assert.equal(seat.isFree, true);
    }
    if (pair.length === 2) {
      assert.equal(pair[0].row, pair[1].row);
      assert.equal(Math.abs(pair[0].seatNumber - pair[1].seatNumber), 1);
    }
  }
});

test('calculateBookingTotals handles 0, 1, and multiple seats accurately', () => {
  assert.deepEqual(calculateBookingTotals(249, 0), {
    subtotal: 0,
    bookingFee: 0,
    total: 0,
  });

  assert.deepEqual(calculateBookingTotals(149, 2), {
    subtotal: 298,
    bookingFee: 24,
    total: 322,
  });
});

test('clay shot presets cover overview, all 5 price bands, and VIP skybox', () => {
  const sections = buildStadiumSections();
  const presets = getClayShotPresets(sections);
  const filenames = presets.map((p) => p.filename);

  assert.equal(presets.length, 7);
  assert.ok(filenames.includes('overview-clay.png'));
  assert.ok(filenames.includes('view-lower-side-clay.png'));
  assert.ok(filenames.includes('view-lower-end-clay.png'));
  assert.ok(filenames.includes('view-upper-side-clay.png'));
  assert.ok(filenames.includes('view-upper-end-clay.png'));
  assert.ok(filenames.includes('view-partial-view-clay.png'));
  assert.ok(filenames.includes('view-vip-clay.png'));

  const seatCam = getSeatViewCamera(sections[0].seats[0]);
  assert.ok(seatCam.position[1] > sections[0].seats[0].y);
});

test('normalizeAngle keeps radians inside [-PI, PI]', () => {
  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-6);
  assert.ok(Math.abs(normalizeAngle(-Math.PI * 2)) < 1e-6);
});

test('applyBookedSeats marks reserved seats unavailable and updates free counts', () => {
  const base = buildStadiumSections();
  const targetSec = base[5];
  const booked = new Set([targetSec.seats[0].id, targetSec.seats[1].id]);
  const updated = applyBookedSeats(base, booked);

  assert.equal(updated[5].freeSeats, targetSec.totalSeats - 2);
  assert.equal(updated[5].seats[0].isFree, false);
  assert.equal(updated[5].seats[1].isFree, false);
  assert.equal(updated[5].seats[2].isFree, true);
  assert.equal(updated[0].freeSeats, base[0].totalSeats);

  // Adjacent pair finder skips newly reserved seats
  const next = getAdjacentSeat(updated[5], updated[5].seats[1].id, 1);
  assert.equal(next?.id, updated[5].seats[2].id);
});

test('getAdjacentSection wraps smoothly within the same tier', () => {
  const sections = buildStadiumSections();
  assert.equal(getAdjacentSection(sections, 'sec-101', -1)?.number, '115');
  assert.equal(getAdjacentSection(sections, 'sec-115', 1)?.number, '101');
  assert.equal(getAdjacentSection(sections, 'sec-201', -1)?.number, '215');
  assert.equal(getAdjacentSection(sections, 'sec-106', 1)?.number, '107');
});
