// SOAK: 500 full games in a row through the booth state machine (attract -> play -> results
// -> initials -> attract), with simulated clicks and the real renderer drawing into a fake canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { App } from '../src/app.js';
import { Renderer } from '../src/render.js';
import { createMemoryStorage, MAX_SCORES } from '../src/leaderboard.js';
import { roundCacheSize } from '../src/rounds.js';
import { createRng } from '../src/rng.js';
import { STRATEGIES, clickTime, fakeCanvas } from './helpers.js';

const GAMES = 500;
const DT = 1 / 30;

test(`soak: ${GAMES} games back to back, no leaks, no exceptions`, (t) => {
  // Count any timer use: the app must not rely on setTimeout/setInterval at all.
  const realTimeout = globalThis.setTimeout, realInterval = globalThis.setInterval;
  let timers = 0;
  globalThis.setTimeout = (...a) => { timers++; return realTimeout(...a); };
  globalThis.setInterval = (...a) => { timers++; return realInterval(...a); };

  const storage = createMemoryStorage();
  let posts = 0;
  const sync = { post() { posts++; }, on() { return () => {}; } };
  let sounds = 0;
  const audio = { sfx() { sounds++; }, ensure() {} };
  const app = new App({ seed: '2026-12-22', storage, sync, audio, now: () => 1766400000000 + posts });
  const canvas = fakeCanvas();
  const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d'), makeCanvas: fakeCanvas });
  renderer.resize(1920, 1080, 1, { x: 8, y: 90, w: 1904, h: 982 });

  const rng = createRng('soak');
  const names = Object.keys(STRATEGIES);
  const appListeners0 = app.events.count();
  let gameListeners0 = null;
  let maxFx = 0;
  let frames = 0;
  let simSeconds = 0;
  let bytesAt100 = 0;
  let bytesAt450 = 0;
  const heap0 = process.memoryUsage().heapUsed;
  let heapAt100 = 0;
  const t0 = performance.now();

  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      app.tick(DT);
      if (frames % 3 === 0) renderer.draw(app, DT, simSeconds);
      frames++;
      simSeconds += DT;
      maxFx = Math.max(maxFx, renderer.fx.length);
    }
  };

  try {
    for (let gi = 0; gi < GAMES; gi++) {
      // a few attract frames between players
      step(10 + Math.floor(rng.next() * 30));
      assert.equal(app.mode, 'attract');
      assert.ok(app.startGame(), 'game should start from attract');
      const g = app.game;
      // full reset every game
      assert.equal(g.results.length, 0);
      assert.equal(g.total, 0);
      assert.equal(g.roundIndex, 0);
      assert.equal(g.streak, 0);
      assert.equal(app.summary, null);
      assert.equal(app.entry.letters, '');
      assert.equal(app.demo, null, 'demo disposed while playing');
      if (gameListeners0 === null) gameListeners0 = g.events.count();
      assert.equal(g.events.count(), gameListeners0, 'game listeners constant');
      assert.equal(app.events.count(), appListeners0, 'app listeners constant');

      const strat = STRATEGIES[names[gi % names.length]];
      const lateRound = gi % 7 === 0 ? rng.int(0, 9) : -1;
      let plan = null;
      let guard = 0;
      while (app.mode === 'play' && guard++ < 20000) {
        step();
        if (g.phase === 'fog') {
          if (!plan || plan.i !== g.roundIndex) plan = { i: g.roundIndex, at: clickTime(g.round, rng), p: strat(g.round, rng) };
          if (g.roundIndex !== lateRound && g.roundT >= plan.at) app.pointer(plan.p.x, plan.p.y);
        } else if (g.phase === 'reveal' && g.phaseT > 0.9 && rng.chance(0.3)) {
          app.pointer(0, 0); // impatient players skip the reveal
        }
      }
      assert.equal(app.mode, 'results', `game ${gi} did not reach results`);
      assert.equal(g.results.length, 10);
      assert.ok(app.summary && typeof app.summary.insight.text === 'string');
      assert.ok(app.summary.total >= 0 && app.summary.total <= 14000);

      // results screen: enter initials (sometimes a blocked word first), skip, or walk away
      const r = gi % 4;
      if (r === 0) { for (const c of 'ASS') app.typeLetter(c); app.submitInitials(); for (const c of 'OMR') app.typeLetter(c); assert.ok(app.submitInitials()); }
      else if (r === 1) { for (const c of 'AB') app.typeLetter(c); app.backspace(); app.typeLetter('Z'); app.typeLetter('Q'); app.submitInitials(); }
      else if (r === 2) app.skipInitials();
      step(Math.ceil(21 / DT)); // idle -> back to attract
      assert.equal(app.mode, 'attract', 'results screen returns to attract after ~20 s idle');
      assert.equal(app.game, null, 'finished game released');
      assert.equal(g.events.count(), 0, 'finished game has no listeners left');

      if (gi === 449) bytesAt450 = storage.bytes();
      if (gi === 99) {
        bytesAt100 = storage.bytes();
        heapAt100 = process.memoryUsage().heapUsed;
      }
    }
  } finally {
    globalThis.setTimeout = realTimeout;
    globalThis.setInterval = realInterval;
  }

  const ms = performance.now() - t0;
  const bytes = storage.bytes();
  const heap = process.memoryUsage().heapUsed;
  const scores = JSON.parse(storage.getItem('lastseen.v1.scores')).length;
  t.diagnostic(`${GAMES} games, ${frames} frames (${(simSeconds / 3600).toFixed(2)} h simulated) in ${(ms / 1000).toFixed(2)} s real time (${(ms / GAMES).toFixed(1)} ms per game)`);
  t.diagnostic(`storage ${bytesAt100} bytes after 100 games, ${bytesAt450} after 450, ${bytes} after ${GAMES} (caps reached); ${scores} leaderboard rows kept`);
  t.diagnostic(`heap ${(heap0 / 1e6).toFixed(1)} MB start, ${(heapAt100 / 1e6).toFixed(1)} MB at game 100, ${(heap / 1e6).toFixed(1)} MB at end (no forced GC)`);
  t.diagnostic(`timers created: ${timers}; max particles alive: ${maxFx}; round cache: ${roundCacheSize()}; sounds requested: ${sounds}; sync posts: ${posts}`);

  assert.equal(timers, 0, 'no setTimeout/setInterval used by the game loop');
  assert.equal(app.events.count(), appListeners0);
  assert.ok(maxFx <= 180, 'particle pool is capped');
  assert.ok(roundCacheSize() <= 8, 'round cache is capped');
  assert.ok(scores <= MAX_SCORES + 60, 'leaderboard is capped');
  assert.ok(bytes - bytesAt450 < 10000, `storage still growing fast after caps: ${bytesAt450} -> ${bytes}`);
  assert.ok(bytes < 400000, 'storage stays under 400 KB (localStorage quota is ~5 MB)');
  assert.ok(heap - heap0 < 80e6, 'heap growth stays small');
});
