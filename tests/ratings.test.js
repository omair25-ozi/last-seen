import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aimRating, senseRating, disciplineRating, overall, roleFor, tierFor, ROLES } from '../src/ratings.js';

const ok = (v) => assert.ok(Number.isInteger(v) && v >= 0 && v <= 99, `bad rating ${v}`);
const r = (aim, sense, discipline) => ({ aim, sense, discipline });

test('ratings are integers 0-99, even for extreme or missing input', () => {
  for (const avgMs of [null, 0, 150, 400, 5000]) {
    for (const v of [0, 0.5, 1]) {
      ok(aimRating({ avgMs, accuracy: v, headShare: v }));
      for (const n of [0, 3, 50]) ok(disciplineRating({ hitShare: v, avgMs, baited: n, wild: n }));
    }
  }
  for (const ratedError of [0, 30, 320, 1e6]) ok(senseRating({ ratedError }));
  assert.equal(aimRating({ avgMs: 150, accuracy: 1, headShare: 1 }), 99);
  assert.equal(senseRating({ ratedError: 0 }), 99);
  assert.equal(senseRating({ ratedError: 320 }), 0);
  assert.equal(disciplineRating({ hitShare: 1, avgMs: 150, baited: 0, wild: 0 }), 99);
});

test('a better input never lowers a rating', () => {
  const up = (values) => values.reduce((a, v) => { assert.ok(v >= a, `${v} < ${a}`); return v; }, -1);
  const N = Array.from({ length: 101 }, (_, i) => i / 100);
  up(N.map((u) => aimRating({ avgMs: 900 - 800 * u, accuracy: 0.8, headShare: 0.3 })));
  up(N.map((u) => aimRating({ avgMs: 350, accuracy: u, headShare: 0.3 })));
  up(N.map((u) => aimRating({ avgMs: 350, accuracy: 0.8, headShare: u })));
  up(N.map((u) => senseRating({ ratedError: 400 * (1 - u) })));
  up(N.map((u) => disciplineRating({ hitShare: u, avgMs: 350, baited: 1, wild: 0 })));
  up(N.map((u) => disciplineRating({ hitShare: 1, avgMs: 900 - 800 * u, baited: 1, wild: 0 })));
  up([4, 3, 2, 1, 0].map((baited) => disciplineRating({ hitShare: 1, avgMs: 350, baited, wild: 0 })));
});

test('OVR is the rounded mean', () => {
  assert.equal(overall(r(80, 70, 61)), 70);
  assert.equal(overall(r(80, 70, 62)), 71);
  assert.equal(overall(r(99, 99, 99)), 99);
});

test('role: highest rating wins, FLEX when max - min <= 8', () => {
  assert.equal(ROLES[roleFor(r(90, 70, 60))], 'ENTRY FRAGGER');
  assert.equal(ROLES[roleFor(r(60, 90, 70))], 'SHOT CALLER');
  assert.equal(ROLES[roleFor(r(60, 70, 90))], 'ANCHOR');
  assert.equal(ROLES[roleFor(r(78, 70, 74))], 'FLEX');
  assert.equal(ROLES[roleFor(r(79, 70, 74))], 'ENTRY FRAGGER');
  assert.equal(ROLES[roleFor(r(50, 50, 50))], 'FLEX');
});

test('tiers switch at 50, 70 and 85', () => {
  assert.deepEqual([0, 49, 50, 69, 70, 84, 85, 99].map(tierFor),
    ['ROOKIE', 'ROOKIE', 'RANKED', 'RANKED', 'SEMI-PRO', 'SEMI-PRO', 'PRO PROSPECT', 'PRO PROSPECT']);
});
