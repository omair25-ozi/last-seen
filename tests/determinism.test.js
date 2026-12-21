import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateRounds, PLAN } from '../src/rounds.js';
import { createRng, dailySeed, resolveSeed, hashString } from '../src/rng.js';
import { enemyPos } from '../src/enemy.js';
import { publicView, predictIdeal } from '../src/players.js';
import { dist } from '../src/geom.js';
import { TICK, ROUND_COUNT } from '../src/config.js';
import { playGame, STRATEGIES } from './helpers.js';

function fingerprint(rounds) {
  return JSON.stringify(rounds.map((r) => ({
    type: r.type, vis: r.visTicks, hid: r.hidTicks, ask: r.ask, tag: r.tag,
    obj: r.objective && r.objective.key, ping: r.ping && [r.ping.x, r.ping.y, r.ping.t],
    map: r.map.variant,
    enemies: r.enemies.map((e) => ({ v0: e.v0, mult: e.mult, pts: e.poly.pts, target: e.targetPos })),
  })));
}

test('rng: same seed gives the same sequence; different seeds differ', () => {
  const a = createRng('2026-12-22'), b = createRng('2026-12-22'), c = createRng('2026-12-23');
  const sa = Array.from({ length: 50 }, () => a.next());
  const sb = Array.from({ length: 50 }, () => b.next());
  const sc = Array.from({ length: 50 }, () => c.next());
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((x) => x >= 0 && x < 1));
  assert.equal(hashString('abc'), hashString('abc'));
});

test('daily seed is the local date; ?seed= overrides it safely', () => {
  const d = new Date(2026, 11, 22, 23, 59);
  assert.equal(dailySeed(d), '2026-12-22');
  assert.equal(resolveSeed('', d), '2026-12-22');
  assert.equal(resolveSeed('?seed=booth-7', d), 'booth-7');
  assert.equal(resolveSeed('?seed=<script>', d), '2026-12-22');
  assert.equal(resolveSeed('?screen=board&seed=abc', d), 'abc');
});

test('same seed -> identical rounds, paths and positions (fresh generation each time)', () => {
  for (const seed of ['2026-12-22', 'booth', 'x1']) {
    const a = fingerprint(generateRounds(seed, { count: ROUND_COUNT }));
    // a different count bypasses the cache, forcing a full regeneration
    const b = fingerprint(generateRounds(seed, { count: ROUND_COUNT + 1 }).slice(0, ROUND_COUNT));
    assert.equal(a, b, `seed ${seed} not deterministic`);
  }
  assert.notEqual(fingerprint(generateRounds('2026-12-22')), fingerprint(generateRounds('2026-12-23')));
});

test('enemy position is a pure function of time', () => {
  const r = generateRounds('pos-check')[3];
  const e = r.enemies[0];
  for (let t = 0; t <= r.tTarget; t += 0.1) {
    assert.deepEqual(enemyPos(e, t, r.tVis), enemyPos(e, t, r.tVis));
  }
  const end = enemyPos(e, r.tTarget, r.tVis);
  assert.ok(dist(end, r.target) < 1e-6, 'target equals the position when the ring closes');
});

test('the same clicks on the same seed give the same score', () => {
  const a = playGame('replay', STRATEGIES.human, { rngSeed: 'p1' });
  const b = playGame('replay', STRATEGIES.human, { rngSeed: 'p1' });
  assert.equal(a.total, b.total);
  assert.deepEqual(a.results.map((r) => r.points), b.results.map((r) => r.points));
});

test('difficulty ramp: 400 seeds generate every planned round type with no fallbacks', () => {
  const t0 = performance.now();
  let rounds = 0;
  for (let i = 0; i < 400; i++) {
    const rs = generateRounds(`ramp-${i}`);
    assert.equal(rs.length, ROUND_COUNT);
    const types = rs.map((r) => r.type);
    // fixed order of tiers; the pairs (4,5) and (6,7) may swap per seed
    assert.deepEqual(types.slice(0, 4), ['line', 'line', 'corner', 'corner']);
    assert.deepEqual(types.slice(4, 6).sort(), ['objective', 'ping']);
    assert.deepEqual(types.slice(6, 8), ['speed', 'speed']);
    assert.deepEqual(types.slice(8), ['duo', 'duo']);
    for (const r of rs) {
      rounds++;
      assert.equal(r.fallback, false);
      assert.ok(r.tVis >= 1.5 && r.tVis <= 2.5, 'visible 1.5-2.5 s');
      assert.ok(r.tHid >= 0.75 && r.tHid <= 2.0, 'hidden 0.75-2 s');
      assert.equal(r.enemies.length, r.type === 'duo' ? 2 : 1);
      if (r.type === 'speed') assert.ok(r.tag === 'SPRINT' || r.tag === 'WALK');
      if (r.type === 'ping') assert.ok(r.ping && r.ping.t > r.tVis && r.ping.t < r.tTarget - 0.4);
      if (r.type === 'objective') assert.ok(r.objective);
    }
  }
  assert.equal(PLAN.length, ROUND_COUNT);
  const ms = performance.now() - t0;
  assert.ok(ms < 5000, `generation too slow: ${ms} ms`);
});

test('fairness: a rule-following predictor that sees only the screen is exact on every round', (t) => {
  let worst = 0;
  let checked = 0;
  for (let i = 0; i < 300; i++) {
    for (const r of generateRounds(`fair-${i}`)) {
      for (let k = 0; k < r.enemies.length; k++) {
        const p = predictIdeal(publicView(r, k));
        const d = dist(p, r.enemies[k].targetPos);
        worst = Math.max(worst, d);
        checked++;
      }
    }
  }
  t.diagnostic(`checked ${checked} enemies over 300 seeds; worst ideal error ${worst.toFixed(6)} map units`);
  assert.ok(worst < 0.5, `ideal predictor missed by ${worst}`);
});

test('radar blips are evenly spaced in time (one per tick)', () => {
  const r = generateRounds('blips')[0];
  const v = publicView(r);
  assert.equal(v.samples.length, r.visTicks + 1);
  for (let k = 1; k < v.samples.length; k++) assert.ok(Math.abs(v.samples[k].t - v.samples[k - 1].t - TICK) < 1e-9);
});
