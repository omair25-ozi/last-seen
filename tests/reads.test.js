// The game itself: nine reads in three waves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';
import {
  SmokeDrill, generateReads, enemyAt, decoyAt, hiddenPath, smokeDepth, smokeTiming, readPoints, bandFor, streakMult,
  READS, PER_WAVE, DECOYS, GRACE, GAP, HIT_PX, MAX_SCORE, MAX_STREAK_MULT,
} from '../src/smoke.js';
import { BOTS, playSession } from '../src/bots.js';
import { LEVELS, LEVEL_IDS } from '../src/levels.js';
import { createRng, dailySeed, fixedSeed, eventName } from '../src/rng.js';
import { W, H, TOP_BAR, WAVE_TIME, ABANDON_IDLE } from '../src/config.js';
import { runUntil, DT } from './helpers.js';

const SEEDS = Array.from({ length: 300 }, (_, i) => `seed-${i}`);
const T = smokeTiming(LEVELS.normal);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const allReads = (fn) => { for (const level of LEVEL_IDS) for (const seed of SEEDS) for (const r of generateReads(seed, LEVELS[level])) fn(r, smokeTiming(LEVELS[level]), `${level} ${seed} read ${r.index} (${r.type})`); };
const toRead = (d, i, phase) => runUntil(d, () => d.index === i && d.phase === phase);

// ---------- determinism ----------
test('rng, seeds and event name: repeatable, daily by local date, cleaned', () => {
  const a = createRng('x'), b = createRng('x'), c = createRng('y');
  const s = Array.from({ length: 50 }, () => a.next());
  assert.deepEqual(s, Array.from({ length: 50 }, () => b.next()));
  assert.notDeepEqual(s, Array.from({ length: 50 }, () => c.next()));
  assert.equal(dailySeed(new Date(2026, 11, 22, 23, 59)), '2026-12-22');
  assert.equal(fixedSeed('?seed=finals'), 'finals');
  assert.equal(fixedSeed('?seed=<script>'), null);
  assert.equal(fixedSeed(''), null);
  assert.equal(eventName('?event=City+Games+%3Cb%3E26', 'X'), 'CITY GAMES B26');
  assert.equal(eventName('', 'X'), 'X');
});

test('a run is deterministic: same seed and same inputs give the same events and the same card', () => {
  const log = (seed, level) => {
    const s = new Session({ seed, level });
    const out = [];
    for (const type of ['wave', 'read', 'step', 'beat', 'now', 'shot', 'reveal', 'ripple', 'decoy', 'decoyStep']) s.events.on(type, (p) => out.push([type, JSON.stringify(p)]));
    playSession(s, BOTS.realFirstTimer, 'same-player');
    return { out, report: s.report };
  };
  for (const level of LEVEL_IDS) {
    const a = log('day#1', level), b = log('day#1', level), c = log('day#2', level);
    assert.ok(a.out.length > 80);
    assert.deepEqual(a, b, level);
    assert.notDeepEqual(a.out.filter(([t]) => t === 'read'), c.out.filter(([t]) => t === 'read'), 'reads depend on the seed');
  }
});

test('frame rate does not change the reads, the footsteps or the decoys', () => {
  const log = (dt) => {
    const out = [];
    const d = new SmokeDrill({ seed: 'fps', emit: (t, p) => { if (['wave', 'read', 'step', 'beat', 'ripple', 'decoy', 'decoyStep'].includes(t)) out.push(t + JSON.stringify(p)); } });
    while (!d.done) d.update(dt);
    return out.sort();
  };
  assert.deepEqual(log(1 / 144), log(1 / 30));
});

// ---------- the plan ----------
test('three waves of three: straight and faster, one of each trick, then a mix with two decoys', () => {
  const orders = new Set(), calm = new Set();
  for (const level of LEVEL_IDS) for (const seed of SEEDS) {
    const reads = generateReads(seed, LEVELS[level]);
    assert.equal(reads.length, READS);
    assert.deepEqual(reads.map((r) => r.wave), [1, 1, 1, 2, 2, 2, 3, 3, 3]);
    const [w1, w2, w3] = [0, 3, 6].map((i) => reads.slice(i, i + PER_WAVE));
    assert.ok(w1.every((r) => r.type === 'straight') && w1[0].speed < w1[1].speed && w1[1].speed < w1[2].speed);
    assert.deepEqual(w1.map((r) => r.ghost), LEVELS[level].ghosts);
    assert.deepEqual(w2.map((r) => r.type).sort(), ['back', 'slow', 'turn']);
    assert.equal(w3.filter((r) => r.type === 'straight').length, 1);
    assert.equal(new Set(w3.map((r) => r.type)).size, 3);
    assert.equal(w3.filter((r) => r.decoy).length, DECOYS);
    assert.ok([...w1, ...w2].every((r) => !r.decoy) && [...w2, ...w3].every((r) => !r.ghost));
    orders.add(w2.map((r) => r.type).join());
    calm.add(w3.findIndex((r) => !r.decoy));
  }
  assert.deepEqual([orders.size, calm.size], [6, 3], 'nobody can learn the order');
});

test('the enemy is on the field, and the smoke always covers the hidden path, on every level', () => {
  allReads((r, tm, name) => {
    near(smokeDepth(r.smoke, enemyAt(r, tm.watch).x, enemyAt(r, tm.watch).y), 1, 1e-3); // enters exactly when WATCH ends
    for (let t = 0; t <= tm.late; t += 0.05) {
      const p = enemyAt(r, t);
      assert.ok(p.x > 40 && p.x < W - 40 && p.y > TOP_BAR + 60 && p.y < H - 40, `${name} leaves the field`);
      if (t < tm.watch - 0.02) assert.ok(smokeDepth(r.smoke, p.x, p.y) > 1, `${name} is visible in the open`);
      if (t > tm.watch + 0.01) assert.ok(smokeDepth(r.smoke, p.x, p.y) < 1, `${name} leaves the smoke at ${t}`);
    }
    for (const t of [tm.now, tm.late]) {  // the whole body, not just its centre
      const p = enemyAt(r, t);
      for (let a = 0; a < 6.28; a += 0.5) assert.ok(smokeDepth(r.smoke, p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34) < 1, `${name} sticks out`);
    }
  });
});

test('the cloud never gives the trick away: in waves 2 and 3 its height says nothing about the type', () => {
  const height = {};
  allReads((r) => { if (r.wave > 1) (height[r.type] ||= []).push(r.smoke.b); });
  for (const list of Object.values(height)) assert.ok(Math.min(...list) >= 355 && Math.max(...list) <= 385 && Math.min(...list) < 357 && Math.max(...list) > 383);
});

test('brakes: visible before the smoke, standing still before NOW', () => {
  allReads((r, tm) => {
    if (r.type !== 'slow') return;
    const v = (t) => Math.hypot(enemyAt(r, t + 0.01).x - enemyAt(r, t).x, enemyAt(r, t + 0.01).y - enemyAt(r, t).y) / 0.01;
    near(v(r.slowFrom - 0.1), r.speed, 0.5);
    assert.ok(v(tm.watch - 0.02) < r.speed * 0.7);
    near(v(r.slowStop + 0.1), 0, 1e-6);
    assert.ok(r.slowStop < tm.now);
  });
});

test('turns and doubling back: the ripple at the edge shows the new direction, and the body turns smoothly', () => {
  allReads((r, tm) => {
    if (r.type !== 'turn' && r.type !== 'back') { assert.equal(r.ripple, null); return; }
    const a = enemyAt(r, r.turnAt), b = enemyAt(r, r.turnAt + 0.3);
    near(Math.cos(Math.atan2(r.ripple.y - a.y, r.ripple.x - a.x) - Math.atan2(b.y - a.y, b.x - a.x)), 1, 1e-6);
    near(smokeDepth(r.smoke, r.ripple.x, r.ripple.y), 1, 1e-3);
    assert.ok(r.turnAt > tm.count && r.turnAt < tm.now - 0.9 * tm.beat, 'at least most of a beat to react');
    for (let t = 0; t < tm.late; t += DT) assert.ok(Math.abs(enemyAt(r, t + DT).angle - enemyAt(r, t).angle) < 0.28);
  });
});

test('doubles back: runs in, reverses at a seeded time, and comes back towards the entrance without leaving', () => {
  const times = new Set();
  let far = 0, n = 0;
  allReads((r, tm) => {
    if (r.type !== 'back') return;
    const along = (t) => { const e = enemyAt(r, t), i = enemyAt(r, tm.watch); return (e.x - i.x) * Math.cos(r.angle) + (e.y - i.y) * Math.sin(r.angle); };
    const deepest = along(r.turnAt);
    assert.ok(deepest > 140, `turned after only ${deepest}`);
    assert.ok(along(r.turnAt - 0.1) < deepest && along(r.turnAt + 0.1) < deepest);
    assert.ok(along(tm.now) < deepest - 40 && along(tm.late) >= 99, 'on its way back, still inside');
    far += enemyAt({ ...r, type: 'straight' }, tm.now).x - enemyAt(r, tm.now).x > 0 === Math.cos(r.angle) > 0 ? 1 : 0;
    n++;
    times.add((r.turnAt - tm.count).toFixed(2));
  });
  assert.equal(far, n, 'behind where a straight run would be');
  assert.ok(times.size > 50, 'the time is seeded, not fixed');
});

test('the drawn path starts at the entrance and ends at the enemy; the way back is drawn beside the way in', () => {
  allReads((r, tm) => {
    const p = hiddenPath(r, tm.watch, tm.now);
    const i = enemyAt(r, tm.watch), e = enemyAt(r, tm.now);
    near(Math.hypot(p[0].x - i.x, p[0].y - i.y), 0);
    near(Math.hypot(p.at(-1).x - e.x, p.at(-1).y - e.y), r.type === 'back' ? 18 : 0, 1e-6);
  });
});

test('decoys break out during the count, run in the open and stay on the field', () => {
  allReads((r, tm, name) => {
    if (!r.decoy) return;
    const { at, end } = r.decoy;
    assert.ok(at > tm.count && at < tm.now - 2 * tm.beat, name);
    assert.equal(decoyAt(r, at - 0.01), null);
    assert.equal(decoyAt(r, end + 0.01), null);
    assert.ok(smokeDepth(r.smoke, decoyAt(r, at).x, decoyAt(r, at).y) < 1, 'comes out of the smoke');
    for (let t = at + 0.5; t < end; t += 0.1) {
      const p = decoyAt(r, t);
      assert.ok(smokeDepth(r.smoke, p.x, p.y) > 1, `${name}: easy to see`);
      assert.ok(p.x > 50 && p.x < W - 50 && p.y > TOP_BAR + 60 && p.y < H - 50, `${name} leaves the field`);
    }
  });
});

// ---------- timing ----------
test('slow count: a beep on each beat, three beats of 0.75 s on NORMAL, a card between waves', () => {
  near(T.now - T.count, 3 * 0.75);
  near(T.late - T.now, 1);
  let t = 0;
  const beats = [], nows = [], waves = [], finals = [];
  const d = new SmokeDrill({ seed: 'len', emit: (type, p) => { if (type === 'beat') beats.push(t); if (type === 'now') nows.push(t); if (type === 'wave') waves.push([p.wave, p.card]); if (type === 'finale') finals.push(p.read.index); } });
  let card = 0;
  for (; !d.done; t += DT) { d.update(DT); if (d.phase === 'wave') { card += DT; assert.equal(d.click(5, 5), null, 'no shot during a wave card'); } }
  assert.deepEqual([beats.length, nows.length], [3 * READS, READS]);
  assert.deepEqual(waves, [[1, false], [2, true], [3, true]]);
  assert.deepEqual(finals, [READS - 1], 'the last cloud has its own card');
  near(card, 3 * WAVE_TIME, 4 * DT);
  for (let i = 0; i < 3; i++) near([...beats.slice(1, 3), nows[0]][i] - beats[i], 0.75, 2 * DT);
});

test('one shot in every read is never far enough apart to look like someone walked away', () => {
  for (const level of LEVEL_IDS) {
    const tm = smokeTiming(LEVELS[level]);
    const longest = tm.now + tm.reveal + GAP - tm.spot + WAVE_TIME + tm.late; // first moment of one read, last moment of the next
    assert.ok(longest < ABANDON_IDLE - 1, `${level}: ${longest}`);
  }
});

// ---------- shots ----------
test('TOO EARLY scores 0 and shows the truth at NOW; a shot at the enemy is a HEADSHOT; no shot is TOO LATE', () => {
  const log = [];
  const d = new SmokeDrill({ seed: 'smoke', emit: (type, p) => log.push([type, p]) });
  runUntil(d, () => d.rt > 0.3);
  assert.equal(d.click(500, 500), null, 'nothing to shoot while the enemy has not moved yet');
  runUntil(d, () => d.rt > T.count + 0.2);
  assert.equal(d.click(500, 500).label, 'TOO EARLY');
  assert.equal(d.click(500, 500), null, 'one shot per read');
  toRead(d, 0, 'reveal');
  assert.deepEqual([d.outcome.label, d.outcome.points, d.outcome.x], ['TOO EARLY', 0, 500]);
  near(d.truthAt, T.now);
  assert.ok(d.outcome.offMs < -1500);

  toRead(d, 1, 'now');
  const e = d.enemy();
  const hit = d.click(e.x + 10, e.y);
  assert.equal(hit.label, 'HEADSHOT');
  near(hit.error, 10);
  assert.ok(hit.offMs >= 0 && hit.offMs < 50);

  toRead(d, 2, 'reveal');
  assert.equal(d.outcome.label, 'TOO LATE');
  near(d.revealAt, T.late);
  runUntil(d, () => d.done);
  assert.deepEqual(d.records.map((r) => r.band), ['early', 'head', ...Array(7).fill('late')]);
  assert.equal(log.filter(([t]) => t === 'reveal').length, READS);
});

test('decoy: shooting it before NOW is BAITED, shooting before it is out is TOO EARLY, waiting is scored as normal', () => {
  const at = (when) => {
    const d = new SmokeDrill({ seed: 'decoy' });
    runUntil(d, () => d.read.decoy && d.phase !== 'wave' && d.rt >= when(d.read.decoy));
    return d;
  };
  const before = at((c) => c.at - 0.1);
  assert.equal(before.click(400, 400).label, 'TOO EARLY');
  const d = at((c) => c.at + 0.3);
  const p = decoyAt(d.read, d.rt);
  const shot = d.click(p.x, p.y);
  assert.deepEqual([shot.label, shot.points], ['BAITED', 0]);
  near(shot.decoy.x, p.x);
  runUntil(d, () => d.phase === 'reveal');
  assert.equal(d.outcome.label, 'BAITED');
  near(d.outcome.tx, enemyAt(d.read, T.now).x);
  const calm = at(() => T.now + 0.001);
  const e = calm.enemy();
  assert.equal(calm.click(e.x, e.y).label, 'HEADSHOT', 'the real enemy is still in the smoke');
  const grace = at(() => T.now - GRACE + 0.02);
  assert.notEqual(grace.click(400, 400).band, 'bait', 'the grace before NOW counts here too');
});

test('a click up to 0.15 s before NOW is on time and scored at the NOW position', () => {
  near(GRACE, 0.15);
  const at = (before) => {
    const d = new SmokeDrill({ seed: 'grace' });
    while (d.rt < T.now - before) d.update(0.001);
    const e = enemyAt(d.read, T.now);
    return { d, shot: d.click(e.x, e.y) };
  };
  const { d, shot } = at(0.14);
  assert.equal(shot.label, 'HEADSHOT');
  near(shot.error, 0);
  near(shot.offMs, -140, 1.1);
  near(d.enemy().x, enemyAt(d.read, T.now).x);
  assert.equal(at(0.16).shot.label, 'TOO EARLY');
});

test('bands at 30, 60 and 120 px; points never rise with the error or with the time off the beat', () => {
  assert.deepEqual([29, 31, 59, 61, 119, 121].map(bandFor), ['head', 'hit', 'hit', 'close', 'close', 'miss']);
  assert.equal(readPoints(0, 0), 1000);
  assert.equal(readPoints(500, 0), 0, 'good timing alone is worth nothing');
  assert.ok(readPoints(119.9) > 600);
  assert.equal(readPoints(120), 0, 'a MISS is a miss');
  let last = Infinity;
  for (let e = 0; e < 600; e++) { const p = readPoints(e); assert.ok(p <= last && p >= 0 && Number.isInteger(p)); last = p; }
  last = Infinity;
  for (let ms = 0; ms < 1300; ms += 10) { const p = readPoints(20, ms); assert.ok(p <= last && p === readPoints(20, -ms)); last = p; }
});

test('streak: from the third good read on, x1.1 up to x1.5 and never more; anything else ends it', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7, 8, 100].map(streakMult), [1, 1, 1, 1.1, 1.2, 1.5, 1.5, MAX_STREAK_MULT]);
  assert.equal(MAX_STREAK_MULT, 1.5);
  const play = (miss, level = 'normal') => {
    const d = new SmokeDrill({ seed: 'streak', cfg: LEVELS[level] });
    for (let i = 0; i < READS; i++) {
      toRead(d, i, 'now');
      const e = d.enemy();
      d.click(e.x + (i === miss ? HIT_PX + 5 : 0), e.y);
    }
    return d;
  };
  const perfect = play(-1);
  assert.deepEqual(perfect.records.map((r) => r.streak), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(perfect.records.map((r) => r.points), [1000, 1000, 1100, 1200, 1300, 1400, 1500, 1500, 3000], 'the last cloud pays double');
  assert.equal(perfect.points, MAX_SCORE);
  assert.deepEqual(play(4).records.map((r) => r.streak), [1, 2, 3, 4, 0, 1, 2, 3, 4], 'a CLOSE is not a hit');
  assert.ok(Math.abs(play(-1, 'pro').points / MAX_SCORE - LEVELS.pro.mult) < 0.001);
});
