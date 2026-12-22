// Difficulty levels, in the right order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_IDS, levelId } from '../src/levels.js';

test('EASY is never harder than NORMAL, NORMAL never harder than PRO, parameter by parameter', () => {
  const easier = { beat: (l) => l.beat, window: (l) => l.window, ...Object.fromEntries([0, 1, 2].map((i) => [`ghost ${i + 1}`, (l) => l.ghosts[i]])) };
  for (const [name, f] of Object.entries(easier)) {
    const [e, n, p] = LEVEL_IDS.map((id) => f(LEVELS[id]));
    assert.ok(e >= n && n >= p, `${name}: ${e}, ${n}, ${p}`);
  }
  assert.ok(LEVEL_IDS.every((id) => LEVELS[id].ghosts[0] > 0), 'the first read always shows a ghost');
  const [e, n, p] = LEVEL_IDS.map((id) => LEVELS[id].mult);
  assert.ok(e <= n && n === 1 && n <= p);
});

test('unknown or missing levels are NORMAL', () => {
  assert.deepEqual([undefined, null, 'x', 'toString', 'easy', 'pro'].map(levelId), ['normal', 'normal', 'normal', 'normal', 'easy', 'pro']);
});
