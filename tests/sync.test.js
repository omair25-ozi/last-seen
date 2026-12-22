import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSync, BUS_KEY } from '../src/sync.js';
import { createMemoryStorage } from '../src/leaderboard.js';

const fakeWindow = () => {
  const on = new Set();
  return { addEventListener: (_, f) => on.add(f), removeEventListener: (_, f) => on.delete(f), fire: (e) => on.forEach((f) => f(e)), count: () => on.size };
};

test('sync: a post reaches another window through storage events, once, and never echoes', () => {
  const storage = createMemoryStorage();
  const winA = fakeWindow(), winB = fakeWindow();
  const saved = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined;  // the file:// fallback path on its own
  try {
    const a = createSync({ storage, win: winA }), b = createSync({ storage, win: winB });
    const gotA = [], gotB = [];
    a.on((m) => gotA.push(m.type));
    const off = b.on((m) => gotB.push(m.type));
    a.post('score', { seed: 'd' });
    const ev = { key: BUS_KEY, newValue: storage.getItem(BUS_KEY) };
    winA.fire(ev); winB.fire(ev); winB.fire(ev);
    winB.fire({ key: BUS_KEY, newValue: '{broken' });
    assert.deepEqual([gotA, gotB], [[], ['score']]);
    off();
    assert.equal(b.listenerCount(), 0);
    a.close(); b.close();
    assert.equal(winA.count() + winB.count(), 0);
  } finally {
    globalThis.BroadcastChannel = saved;
  }
});
