require('ts-node/register/transpile-only');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { usage, percentage } = require('../src/modules/analytics/occupancy');
const route = {
  cuLy: 160,
  tuyenTrams: [0, 60, 100, 160].map((kmTichLuy, i) => ({ kmTichLuy, thuTuDung: i + 1 })),
};
const sales = [
  [1, 1, 3],
  [1, 3, 4],
  [2, 1, 2],
  [2, 2, 4],
  [3, 1, 2],
  [3, 3, 4],
  [4, 2, 4],
].map(([maGhe, thuTuLen, thuTuXuong]) => ({ maGhe, thuTuLen, thuTuXuong }));
test('KT09: seven tickets on four seats', () => {
  const r = usage(route, 4, sales);
  assert.deepEqual(
    r.segments.map((s) => s.sold),
    [3, 3, 4],
  );
  assert.equal(r.passengerKm, 540);
  assert.equal(r.seatKm, 640);
  assert.equal(r.percent, 84.375);
  assert.equal(r.peak.from, 3);
  assert.equal(percentage(r.passengerKm, r.seatKm + 160), 67.5);
});
test('incomplete distance, zero capacity and overlaps cannot produce valid KPIs', () => {
  assert.equal(usage(route, 0, sales), null);
  assert.equal(usage(route, 4, [...sales, sales[0]]), null);
  assert.equal(
    usage({ ...route, tuyenTrams: route.tuyenTrams.map((s) => ({ ...s, kmTichLuy: null })) }, 4, sales),
    null,
  );
  assert.equal(usage(route, 4, []).percent, 0);
  assert.equal(percentage(0, 0), null);
});
