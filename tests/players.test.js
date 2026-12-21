// Skill matters: simulated players run the real state machine on many daily seeds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playGame, STRATEGIES, mean, sd } from './helpers.js';
import { rankTitle } from '../src/scoring.js';

const SEEDS = 200;

test('ideal >> naive >> random (average total over many seeds)', (t) => {
  const t0 = performance.now();
  const totals = {};
  for (const name of Object.keys(STRATEGIES)) totals[name] = [];
  for (let i = 0; i < SEEDS; i++) {
    const seed = `sim-${i}`;
    for (const [name, strat] of Object.entries(STRATEGIES)) totals[name].push(playGame(seed, strat, { rngSeed: name }).total);
  }
  const rows = Object.entries(totals).map(([name, arr]) => ({ name, mean: mean(arr), sd: sd(arr), se: sd(arr) / Math.sqrt(arr.length) }));
  for (const r of rows) {
    t.diagnostic(`${r.name.padEnd(7)} mean ${r.mean.toFixed(0).padStart(6)}  sd ${r.sd.toFixed(0).padStart(5)}  (rank: ${rankTitle(r.mean)})`);
  }
  t.diagnostic(`${SEEDS} seeds x ${rows.length} players in ${(performance.now() - t0).toFixed(0)} ms`);
  const m = Object.fromEntries(rows.map((r) => [r.name, r]));
  // ordering, with a margin of many standard errors
  assert.ok(m.ideal.mean > 5 * m.naive.mean, 'ideal should be far above naive');
  assert.ok(m.naive.mean > 1.5 * m.random.mean, 'naive should be clearly above random');
  assert.ok(m.naive.mean - m.random.mean > 6 * Math.hypot(m.naive.se, m.random.se));
  assert.ok(m.human.mean > m.linear.mean && m.linear.mean > m.naive.mean, 'reading corridors and tells beats straight-line guessing');
  assert.equal(m.ideal.sd, 0, 'the ideal predictor is perfect on every seed (every round is fair)');
});

test('ideal player scores the maximum; nobody exceeds it', () => {
  const g = playGame('max-check', STRATEGIES.ideal);
  assert.equal(g.total, 10 * 1250 + 50 + 100 + 150 + 200 * 6);
  assert.ok(g.results.every((r) => r.perfect));
});
