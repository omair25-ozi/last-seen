// Difficulty levels: the numbers Omair approved, in the right order, and what the drills do with them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_IDS, levelId } from '../src/levels.js';
import { generateHold, HOLD_TIME, GAP_MIN, GAP_MAX } from '../src/hold.js';
import { forLevel } from '../src/ratings.js';
import { ABANDON_IDLE } from '../src/config.js';

test('EASY is never harder than NORMAL, NORMAL never harder than PRO, parameter by parameter', () => {
  const easier = { // bigger = easier for all of these
    'flick life start': (l) => l.flick.life[0], 'flick life end': (l) => l.flick.life[1],
    'flick radius start': (l) => l.flick.radius[0], 'flick radius end': (l) => l.flick.radius[1],
    'smoke beat': (l) => l.smoke.beat, 'smoke window': (l) => l.smoke.window,
    ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`smoke ghost ${i + 1}`, (l) => l.smoke.ghosts[i]])),
    'hold peek start': (l) => l.hold.up[0], 'hold peek end': (l) => l.hold.up[1],
    'hold fakes': (l) => -l.hold.fakes,
  };
  for (const [name, f] of Object.entries(easier)) {
    const [e, n, p] = LEVEL_IDS.map((id) => f(LEVELS[id]));
    assert.ok(e >= n && n >= p, `${name}: ${e}, ${n}, ${p}`);
  }
  assert.deepEqual(LEVEL_IDS.map((id) => LEVELS[id].mult), [0.85, 1, 1.1]);
});

test('unknown or missing levels are NORMAL; multipliers give integers capped at 99', () => {
  assert.deepEqual([undefined, null, 'x', 'toString', 'easy', 'pro'].map(levelId), ['normal', 'normal', 'normal', 'normal', 'easy', 'pro']);
  assert.deepEqual([forLevel(99, 'easy'), forLevel(99, 'normal'), forLevel(99, 'pro'), forLevel(50, 'pro')], [84, 99, 99, 55]);
  for (let v = 0; v <= 99; v++) for (const id of LEVEL_IDS) assert.ok(Number.isInteger(forLevel(v, id)) && forLevel(v, id) <= 99);
});

test('HOLD on every level: right share of fakes, fits 25 s, never mistakes a careful player for one who left', () => {
  for (const id of LEVEL_IDS) {
    const cfg = LEVELS[id].hold;
    let fakes = 0, all = 0;
    for (let i = 0; i < 300; i++) {
      const ev = generateHold(`h${i}`, { cfg });
      assert.equal(ev[0].kind, 'real');
      let prev = 0, lastReal = 0;
      for (const e of ev) {
        const gap = e.start - prev;
        assert.ok(gap >= GAP_MIN - 1e-6 && gap <= GAP_MAX + 1e-6, `${id} gap ${gap}`);
        prev = e.over;
        all++;
        if (e.kind !== 'real') { fakes++; continue; }
        assert.ok(e.up <= cfg.up[0] + 1e-9 && e.up >= cfg.up[1] - 1e-9);
        assert.ok(e.peek - lastReal < ABANDON_IDLE, `${id}: ${e.peek - lastReal} s without a real peek`);
        lastReal = e.peek;
      }
      assert.ok(HOLD_TIME - lastReal < ABANDON_IDLE && prev <= HOLD_TIME);
    }
    assert.ok(Math.abs(fakes / all - cfg.fakes) < 0.05, `${id} fake share ${fakes / all}`);
  }
});
