import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  scoreDistance, streakBonus, rankTitle, maxTotal, gradeFor,
  MAX_ROUND_POINTS, PERFECT_RADIUS, PERFECT_BONUS, RANKS,
} from '../src/scoring.js';
import { BODY } from '../src/config.js';

test('score is monotonic (never increases) as the miss distance grows', () => {
  let prev = Infinity;
  for (let d = 0; d <= 3000; d += 0.25) {
    const { points } = scoreDistance(d);
    assert.ok(points <= prev, `score rose at d=${d}: ${prev} -> ${points}`);
    prev = points;
  }
});

test('score is bounded to [0, MAX_ROUND_POINTS] and integer', () => {
  for (let d = 0; d <= 5000; d += 3.7) {
    const { points } = scoreDistance(d);
    assert.ok(Number.isInteger(points));
    assert.ok(points >= 0 && points <= MAX_ROUND_POINTS);
  }
  assert.equal(scoreDistance(0).points, MAX_ROUND_POINTS);
  assert.equal(scoreDistance(Infinity).points, 0);
  assert.equal(scoreDistance(NaN).points, 0);
  assert.equal(scoreDistance(-5).points, 0);
  assert.ok(scoreDistance(5000).points === 0);
});

test('perfect bonus only inside half a body-length', () => {
  assert.equal(scoreDistance(PERFECT_RADIUS).perfect, true);
  assert.equal(scoreDistance(PERFECT_RADIUS + 0.01).perfect, false);
  const jump = scoreDistance(PERFECT_RADIUS).points - scoreDistance(PERFECT_RADIUS + 0.01).points;
  assert.ok(jump >= PERFECT_BONUS - 1);
});

test('smooth falloff: being 1 body off is much better than 5 bodies off', () => {
  const s1 = scoreDistance(BODY).points, s3 = scoreDistance(3 * BODY).points, s5 = scoreDistance(5 * BODY).points, s10 = scoreDistance(10 * BODY).points;
  assert.ok(s1 > 700 && s3 > 300 && s5 > 100 && s10 > 20, `${s1} ${s3} ${s5} ${s10}`);
  assert.ok(s1 > s3 && s3 > s5 && s5 > s10);
});

test('grades', () => {
  assert.equal(gradeFor(0), 'PERFECT');
  assert.equal(gradeFor(1.2 * BODY), 'GREAT');
  assert.equal(gradeFor(2.5 * BODY), 'GOOD');
  assert.equal(gradeFor(5 * BODY), 'CLOSE');
  assert.equal(gradeFor(20 * BODY), 'MISS');
  assert.equal(gradeFor(Infinity), 'LATE');
});

test('streak bonus grows then caps; totals are bounded', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 9].map(streakBonus), [0, 0, 50, 100, 150, 200, 200, 200]);
  assert.equal(maxTotal(10), 10 * MAX_ROUND_POINTS + 50 + 100 + 150 + 200 * 6);
});

test('rank titles are ordered', () => {
  assert.equal(rankTitle(0), 'ROOKIE');
  assert.equal(rankTitle(99999), 'ORACLE');
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i - 1].min > RANKS[i].min);
});
