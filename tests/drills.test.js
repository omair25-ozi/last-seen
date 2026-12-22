import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../src/session.js';
import { FlickDrill, EDGE, FLICK_TIME } from '../src/flick.js';
import {
  SmokeDrill, generateReads, enemyAt, smokeDepth, readPoints, smokeTiming, READS, WATCH, GRACE, ERROR_CAP,
} from '../src/smoke.js';
import { HoldDrill, generateHold, GAP_MIN, GAP_MAX, HOLD_TIME } from '../src/hold.js';
import { BOTS, playSession } from '../src/bots.js';
import { LEVELS, LEVEL_IDS } from '../src/levels.js';
import { createRng, dailySeed, fixedSeed } from '../src/rng.js';
import { W, H, TOP_BAR, ABANDON_IDLE } from '../src/config.js';
import { runUntil, DT } from './helpers.js';

const SEEDS = Array.from({ length: 300 }, (_, i) => `seed-${i}`);
const T = smokeTiming(LEVELS.normal.smoke);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

// ---------- determinism ----------
test('rng and seeds: repeatable, daily by local date, ?seed= is validated', () => {
  const a = createRng('x'), b = createRng('x'), c = createRng('y');
  const s = Array.from({ length: 50 }, () => a.next());
  assert.deepEqual(s, Array.from({ length: 50 }, () => b.next()));
  assert.notDeepEqual(s, Array.from({ length: 50 }, () => c.next()));
  assert.equal(dailySeed(new Date(2026, 11, 22, 23, 59)), '2026-12-22');
  assert.equal(fixedSeed('?seed=finals'), 'finals');
  assert.equal(fixedSeed('?seed=<script>'), null);
  assert.equal(fixedSeed(''), null);
});

test('each drill is deterministic: same seed and same inputs give the same events and scores', () => {
  const log = (seed, level) => {
    const s = new Session({ seed, level });
    const out = [];
    for (const type of ['spawn', 'expired', 'shot', 'beat', 'now', 'reveal', 'ripple', 'tell', 'peek', 'missed']) {
      s.events.on(type, (p) => out.push([type, JSON.stringify(p)]));
    }
    playSession(s, BOTS.realFirstTimer, 'same-player');
    return { out, results: s.results, report: s.report };
  };
  for (const level of LEVEL_IDS) {
    const a = log('day#1', level), b = log('day#1', level), c = log('day#2', level);
    assert.ok(a.out.length > 50);
    assert.deepEqual(a, b, level);
    for (const type of ['spawn', 'reveal', 'tell']) { // FLICK, SMOKE, HOLD
      const pick = (l) => l.out.filter(([t]) => t === type);
      assert.notDeepEqual(pick(a), pick(c), `${type} depends on the seed`);
    }
  }
});

test('frame rate does not change what the drills throw at you', () => {
  const targets = (dt) => {
    const list = [];
    const d = new FlickDrill({ seed: 'fps', emit: (t, p) => { if (t === 'spawn') list.push([p.target.x, p.target.y, p.target.born.toFixed(9)]); } });
    while (!d.done) d.update(dt);
    return list;
  };
  assert.deepEqual(targets(1 / 144), targets(1 / 30));
});

// ---------- FLICK ----------
test('FLICK: targets stay on the field, shrink and die faster', () => {
  for (const seed of SEEDS.slice(0, 60)) {
    const seen = [];
    const d = new FlickDrill({ seed, emit: (t, p) => { if (t === 'spawn') seen.push(p.target); } });
    while (!d.done) d.update(DT);
    near(d.t, FLICK_TIME, DT);
    for (const g of seen) {
      assert.ok(g.x >= EDGE && g.x <= W - EDGE && g.y >= TOP_BAR + EDGE && g.y <= H - EDGE);
      assert.ok(g.life <= 2 && g.life >= 1 && g.r <= 60 && g.r >= 34);
    }
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i].r < seen[i - 1].r && seen[i].life < seen[i - 1].life);
    assert.ok(seen.at(-1).r < 38 && seen[0].r > 59.5);
  }
});

test('FLICK: hit, headshot, miss and expired are all recorded', () => {
  const d = new FlickDrill({ seed: 'flick' });
  const next = () => { runUntil(d, () => d.target); return d.target; };
  let g = next();
  runUntil(d, () => d.t >= g.born + 0.3);
  const head = d.click(g.x + g.r * 0.34, g.y);
  assert.equal(head.label, 'HEADSHOT');
  near(head.ms, (d.t - g.born) * 1000);
  g = next();
  const body = d.click(g.x + g.r * 0.9, g.y);
  assert.equal(body.kind, 'hit');
  assert.equal(body.head, false);
  g = next();
  assert.equal(d.click(g.x + g.r + 1, g.y).kind, 'miss');
  assert.equal(d.target, g, 'a miss leaves the target up');
  runUntil(d, () => d.target !== g);
  const r = d.result();
  assert.deepEqual([r.hits, r.headshots, r.misses, r.expired], [2, 1, 1, 1]);
  near(r.accuracy, 2 / 4);
  assert.equal(d.records[0].result, 'hit');
  assert.equal(d.records[2].result, 'expired');
});

// ---------- READ THE SMOKE ----------
test('SMOKE: slow count, a beep on each beat, five reads in 32 s or less', () => {
  near(WATCH, 1.4);
  near(T.beat, 0.75);
  near(T.now - T.count, 3 * 0.75);
  near(T.late - T.now, 1);
  for (const level of LEVEL_IDS) {
    let t = 0;
    const beats = [], nows = [];
    const d = new SmokeDrill({ seed: 'len', cfg: LEVELS[level].smoke, emit: (type) => { if (type === 'beat') beats.push(t); if (type === 'now') nows.push(t); } });
    for (; !d.done; t += DT) d.update(DT); // nobody shoots: the longest it can take
    assert.ok(t <= 32, `${level} lasts ${t.toFixed(1)} s`);
    assert.deepEqual([beats.length, nows.length], [3 * READS, READS]);
    for (let i = 0; i < 3; i++) near([...beats.slice(1, 3), nows[0]][i] - beats[i], LEVELS[level].smoke.beat, 2 * DT);
  }
});

test('SMOKE: enemy is on the field, and the smoke always covers the hidden path, on every level', () => {
  for (const level of LEVEL_IDS) {
    const cfg = LEVELS[level].smoke;
    const tm = smokeTiming(cfg);
    for (const seed of SEEDS) {
      const reads = generateReads(seed, cfg);
      assert.equal(reads.length, READS);
      assert.deepEqual(reads.map((r) => r.ghost), cfg.ghosts);
      assert.deepEqual(reads.map((r) => r.type), ['straight', 'straight', 'straight', 'slow', 'turn']);
      for (const r of reads) {
        near(smokeDepth(r.smoke, enemyAt(r, WATCH).x, enemyAt(r, WATCH).y), 1, 1e-3); // enters exactly when WATCH ends
        for (let t = 0; t < WATCH - 0.02; t += 0.05) {
          const p = enemyAt(r, t);
          assert.ok(smokeDepth(r.smoke, p.x, p.y) > 1, 'visible while watching');
        }
        for (let t = 0; t <= tm.late; t += 0.05) {
          const p = enemyAt(r, t);
          assert.ok(p.x > 40 && p.x < W - 40 && p.y > TOP_BAR + 60 && p.y < H - 40, `${level} ${seed} read ${r.index} leaves the field`);
          if (t > WATCH + 0.01) assert.ok(smokeDepth(r.smoke, p.x, p.y) < 1, `${level} ${seed} read ${r.index} leaves the smoke at ${t}`);
        }
        for (const t of [tm.now, tm.late]) { // the whole body, not just its centre
          const p = enemyAt(r, t);
          for (let a = 0; a < 6.28; a += 0.5) assert.ok(smokeDepth(r.smoke, p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34) < 1);
        }
      }
    }
  }
});

test('SMOKE: read 4 brakes before the smoke and stops inside; read 5 turns once towards the ripple', () => {
  for (const seed of SEEDS.slice(0, 50)) {
    const [, , , slow, turn] = generateReads(seed);
    const v = (r, t) => Math.hypot(enemyAt(r, t + 0.01).x - enemyAt(r, t).x, enemyAt(r, t + 0.01).y - enemyAt(r, t).y) / 0.01;
    near(v(slow, slow.slowFrom - 0.1), slow.speed, 0.5);
    assert.ok(v(slow, WATCH - 0.02) < slow.speed * 0.7, 'braking is visible before the smoke');
    near(v(slow, slow.slowStop + 0.1), 0, 1e-6);
    assert.ok(slow.slowStop < T.now, 'it stands still before NOW');
    const a = enemyAt(turn, turn.turnAt), b = enemyAt(turn, T.late);
    near(Math.atan2(turn.ripple.y - a.y, turn.ripple.x - a.x), Math.atan2(b.y - a.y, b.x - a.x), 1e-6);
    near(smokeDepth(turn.smoke, turn.ripple.x, turn.ripple.y), 1, 1e-3);
    for (let t = 0; t < T.late; t += DT) { // it turns smoothly: no sudden jump of the body
      assert.ok(Math.abs(enemyAt(turn, t + DT).angle - enemyAt(turn, t).angle) < 0.12);
    }
  }
});

test('SMOKE: TOO EARLY scores 0, a shot at the enemy is a BULLSEYE, no shot is TOO LATE', () => {
  const log = [];
  const d = new SmokeDrill({ seed: 'smoke', emit: (type, p) => log.push([type, p]) });
  runUntil(d, () => d.rt > T.count + 0.2);
  assert.equal(d.click(500, 500).label, 'TOO EARLY');
  assert.equal(d.click(500, 500), null, 'one shot per read');
  runUntil(d, () => d.phase === 'reveal');
  assert.equal(d.outcome.label, 'TOO EARLY');
  assert.equal(d.outcome.points, 0);

  runUntil(d, () => d.index === 1 && d.phase === 'now');
  const e = d.enemy();
  const hit = d.click(e.x + 10, e.y);
  assert.equal(hit.label, 'BULLSEYE');
  near(hit.error, 10);
  assert.ok(hit.ms >= 0 && hit.ms < 50);

  runUntil(d, () => d.index === 2 && d.phase === 'reveal');
  assert.equal(d.outcome.label, 'TOO LATE');
  near(d.revealAt, T.late);

  runUntil(d, () => d.done);
  const r = d.result();
  assert.deepEqual([r.early, r.late, r.onTime, r.reads.length], [1, 3, 1, 5]);
  near(r.avgError, 10);
  near(r.ratedError, (10 + 4 * ERROR_CAP) / 5);
  assert.deepEqual(log.filter(([t, p]) => t === 'beat' && p.read.index === 1).map(([, p]) => p.n), [3, 2, 1]);
});

test('SMOKE: a click up to 0.15 s before NOW is on time and scored at the NOW position', () => {
  near(GRACE, 0.15);
  const at = (before) => {
    const d = new SmokeDrill({ seed: 'grace' });
    while (d.rt < T.now - before) d.update(0.001);
    const e = enemyAt(d.read, T.now);
    return { d, shot: d.click(e.x, e.y) };
  };
  const { d, shot } = at(0.14);
  assert.equal(shot.label, 'BULLSEYE');
  near(shot.error, 0);
  near(shot.ms, 0);
  near(d.enemy().x, enemyAt(d.read, T.now).x);
  assert.equal(at(0.16).shot.label, 'TOO EARLY');
});

test('SMOKE: labels at 30 and 90 px, points never rise with error', () => {
  assert.equal(readPoints(0), 1000);
  let last = Infinity;
  for (let e = 0; e < 600; e++) { const p = readPoints(e); assert.ok(p <= last && p >= 0 && Number.isInteger(p)); last = p; }
  const label = (off) => {
    const d = new SmokeDrill({ seed: 'labels' });
    runUntil(d, () => d.phase === 'now');
    const e = d.enemy();
    return d.click(e.x, e.y + off).label;
  };
  assert.deepEqual([29, 31, 89, 91].map(label), ['BULLSEYE', 'CLOSE', 'CLOSE', 'MISS']);
});

// ---------- HOLD ----------
test('HOLD: 6-8 events, about 40% fakes, gaps 0.8-2.5 s, first is real, fits the 25 s', () => {
  let fakes = 0, all = 0;
  for (const seed of SEEDS) {
    const ev = generateHold(seed);
    assert.ok(ev.length >= 6 && ev.length <= 8);
    assert.equal(ev[0].kind, 'real');
    let prev = 0, lastReal = 0;
    for (const e of ev) {
      const gap = e.start - prev;
      assert.ok(gap >= GAP_MIN - 1e-6 && gap <= GAP_MAX + 1e-6, `gap ${gap}`);
      prev = e.over;
      all++;
      if (e.kind === 'real') {
        assert.ok(e.up <= 0.7 + 1e-9 && e.up >= 0.45 - 1e-9);
        assert.ok(e.peek - lastReal < ABANDON_IDLE, 'a careful player is never mistaken for one who left');
        lastReal = e.peek;
      } else fakes++;
      if (e.kind === 'jiggle') near(e.up, 0.12);
    }
    assert.ok(HOLD_TIME - lastReal < ABANDON_IDLE);
    assert.ok(prev <= HOLD_TIME && prev > HOLD_TIME - 3);
    const ups = ev.filter((e) => e.kind === 'real').map((e) => e.up);
    for (let i = 1; i < ups.length; i++) assert.ok(ups[i] < ups[i - 1], 'peeks get shorter');
  }
  assert.ok(fakes / all > 0.35 && fakes / all < 0.45, `fake share ${fakes / all}`);
});

function holdAt(kind) { // a drill whose current event is of this kind, just started
  for (const seed of SEEDS) {
    const d = new HoldDrill({ seed });
    const i = d.events.findIndex((e, k) => e.kind === kind && (kind !== 'real' || k === 0));
    if (i < 0) continue;
    runUntil(d, () => d.cur === i);
    return d;
  }
  throw new Error(`no ${kind}`);
}

test('HOLD: a click on a real peek is a hit with its reaction time', () => {
  const d = holdAt('real');
  runUntil(d, () => d.t >= d.event.peek + 0.25);
  const s = d.click(1000, 500);
  assert.equal(s.kind, 'hit');
  near(s.ms, (d.t - d.event.peek) * 1000);
  assert.equal(d.click(1000, 500), null, 'the second half of a double click is ignored');
  assert.deepEqual([d.result().hits, d.result().baited, d.result().missed], [1, 0, 0]);
});

test('HOLD: BAITED during a fake and after it, once per fake', () => {
  for (const kind of ['flicker', 'step', 'jiggle']) {
    const during = holdAt(kind);
    during.update(0.2);
    assert.equal(during.click(1000, 500).label, 'BAITED!', kind);
    assert.equal(during.result().baited, 1);
    const after = holdAt(kind);
    runUntil(after, () => after.t > after.event.over + 0.2);
    assert.equal(after.click(1000, 500).label, 'BAITED!', `after ${kind}`);
    after.update(0.35);
    assert.equal(after.click(1000, 500).kind, 'wild');
    assert.equal(after.result().baited, 1);
  }
  const shadow = holdAt('real');
  assert.equal(shadow.click(1000, 500).kind, 'bait', 'shooting the shadow of a real peek is also bait');
});

test('HOLD: MISSED when a real peek gets no click; a slightly late click is not a bait', () => {
  const log = [];
  const d = holdAt('real');
  d.emit = (t) => log.push(t);
  runUntil(d, () => d.t > d.event.end + 0.1);
  assert.deepEqual(log, ['peek', 'missed']);
  assert.equal(d.click(1000, 500).label, 'TOO LATE');
  assert.deepEqual([d.result().missed, d.result().baited, d.result().wild], [1, 0, 0]);
});
