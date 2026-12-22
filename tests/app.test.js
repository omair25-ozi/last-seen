// The booth flow: attract, three drills, card, initials, leaderboard, and every way back to attract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOTS } from '../src/bots.js';
import { SCORES_KEY, STATS_KEY, BENCHMARK_KEY, LIVE_KEY } from '../src/leaderboard.js';
import { liveText } from '../src/board.js';
import { CARD_DONE, INTRO_TIME, COUNT_TIME } from '../src/config.js';
import { makeApp, playThrough, tickFor, DT } from './helpers.js';

const START = INTRO_TIME + COUNT_TIME;

test('full flow: attract -> FLICK -> SMOKE -> HOLD -> card -> initials -> leaderboard -> attract', () => {
  const posts = [];
  const { app, storage } = makeApp({ sync: { post: (type, data) => posts.push([type, data]) } });
  assert.equal(app.mode, 'attract');
  app.pointer(960, 540);
  assert.equal(app.mode, 'play');
  assert.deepEqual(playThrough(app, BOTS.good, 'p1'), ['flick', 'smoke', 'hold']);
  assert.equal(app.mode, 'card');
  assert.equal(app.report.benchmark.label, 'SAMPLE PRO (placeholder)');
  assert.equal(app.report.benchmark.ovr, 88);

  app.typeLetter('A');
  assert.equal(app.entry.letters, '', 'initials open only after the reveal');
  tickFor(app, CARD_DONE + 0.1);
  assert.equal(app.submitInitials(), false);
  assert.equal(app.entry.error, 'ENTER 3 LETTERS');
  for (const c of 'ASS') app.typeLetter(c);
  assert.equal(app.submitInitials(), false, 'blocked word');
  for (const c of 'omr') app.typeLetter(c);
  assert.equal(app.submitInitials(), true);
  assert.deepEqual(app.entry.rank, { position: 1, total: 1 });
  const [top] = app.topScores('day');
  assert.deepEqual([top.i, top.o, top.p, top.r], ['OMR', app.report.ovr, app.report.points, app.report.role]);
  assert.equal(app.stats.get('2026-12-22').players, 1);

  tickFor(app, 19.5);
  assert.equal(app.mode, 'card');
  tickFor(app, 1);
  assert.equal(app.mode, 'attract');
  assert.equal(app.session, null);
  assert.equal(JSON.parse(storage.getItem(SCORES_KEY)).length, 1);
  assert.deepEqual(posts.filter(([t]) => t === 'live').map(([, d]) => d.drill || d.mode),
    ['attract', 'play', 'flick', 'smoke', 'hold', 'card', 'attract'], 'the second screen hears every step');
});

test('the click that starts a run is not a shot, nor are clicks during the intro and countdown', () => {
  const { app } = makeApp();
  app.pointer(700, 600);
  for (let t = 0; t < START - 0.05; t += DT) { app.tick(DT); assert.equal(app.pointer(700, 600), null); }
  const d = app.session.drill;
  assert.equal(d.kind, 'flick');
  assert.deepEqual([d.misses, d.records.length, d.points, app.session.totalPoints], [0, 0, 0, 0]);
  tickFor(app, 0.3);
  app.pointer(-50, -50);
  assert.equal(app.session.drill.misses, 1, 'once the drill runs, clicks count');
});

test('abandoned session: 12 s without a click in any drill returns to attract and saves nothing', () => {
  const { app, storage } = makeApp();
  app.pointer(1, 1);
  tickFor(app, START + 11.8);
  assert.equal(app.mode, 'play');
  tickFor(app, 0.4);
  assert.equal(app.mode, 'attract');

  app.pointer(1, 1);                      // this one leaves in the second drill
  tickFor(app, START + 6);
  app.pointer(1, 1);
  tickFor(app, 11.8);
  assert.equal(app.mode, 'play', 'any click restarts the 12 s');
  app.pointer(1, 1);
  for (let i = 0; app.session && app.session.kind === 'flick' && i < 3000; i++) { app.tick(DT); if (i % 300 === 0) app.pointer(1, 1); }
  assert.equal(app.session.kind, 'smoke');
  tickFor(app, START + 12.2);
  assert.equal(app.mode, 'attract');
  assert.equal(storage.getItem(SCORES_KEY), null);
  assert.equal(storage.getItem(STATS_KEY), null);
  assert.equal(app.report, null);
});

test('skip saves no score; the card resets by itself after 20 s; PLAY AGAIN starts clean', () => {
  const { app, storage } = makeApp();
  app.startGame();
  playThrough(app, BOTS.firstTimer, 'x');
  tickFor(app, CARD_DONE + 0.1);
  app.skipInitials();
  assert.equal(app.entry.closed, true);
  assert.equal(storage.getItem(SCORES_KEY), null);
  assert.equal(app.startGame(), true);
  assert.deepEqual([app.session.points, app.entry.letters, app.entry.closed, app.report], [0, '', false, null]);
  playThrough(app, BOTS.firstTimer, 'y');
  tickFor(app, 20.1);
  assert.equal(app.mode, 'attract');
});

test('a click skips the card reveal, but not in the first second (leftover drill clicks)', () => {
  const { app } = makeApp();
  app.startGame();
  playThrough(app, BOTS.good, 'x');
  tickFor(app, 0.5);
  app.pointer(5, 5);
  assert.ok(app.cardT < 1);
  tickFor(app, 0.7);
  app.pointer(5, 5);
  tickFor(app, 1);
  assert.equal(app.cardReady, true);
});

test('normal days give each player a fresh sequence; ?seed= gives everyone the same one', () => {
  const seeds = (opts) => {
    const { app } = makeApp(opts);
    return [0, 1].map(() => { app.startGame(); const s = app.session.seed; app.toAttract(); return s; });
  };
  const [a, b] = seeds();
  assert.notEqual(a, b);
  assert.deepEqual(seeds({ seed: 'finals' }), ['finals', 'finals']);
});

test('left on overnight, the TODAY board rolls over to the new day', () => {
  let t = new Date(2026, 11, 22, 23, 50).getTime();
  const { app } = makeApp({ now: () => t });
  assert.equal(app.day, '2026-12-22');
  t = new Date(2026, 11, 23, 9, 0).getTime();
  app.startGame();
  assert.equal(app.day, '2026-12-23');
});

test('attract: the bot plays all three drills on a loop and stores nothing', () => {
  const { app, storage } = makeApp();
  const kinds = new Set();
  const first = app.demo;
  let hits = 0;
  first.events.on('shot', (s) => { if (s.kind === 'hit') hits++; });
  for (let i = 0; i < 60 * 60 && app.demo === first; i++) { app.tick(DT); kinds.add(app.demo.kind); }
  assert.deepEqual([...kinds], ['flick', 'smoke', 'hold']);
  assert.notEqual(app.demo, first, 'loops');
  assert.ok(hits > 5, 'the demo looks like someone good');
  assert.equal(storage.getItem(SCORES_KEY), null);
  assert.equal(storage.getItem(STATS_KEY), null);
});

test('a stored pro benchmark replaces the placeholder; a broken one does not', () => {
  const { app, storage } = makeApp();
  const label = (v) => { storage.setItem(BENCHMARK_KEY, v); app.startGame(); playThrough(app, BOTS.pro, 'x'); return app.report.benchmark; };
  assert.deepEqual(label('{"label":"PRO","ovr":93}'), { label: 'PRO', ovr: 93 });
  assert.equal(label('{"label":"PRO","ovr":"93<b>"}').ovr, 88);
});

test('second screen status line', () => {
  const { app, storage } = makeApp();
  const line = (t = 0) => { const l = JSON.parse(storage.getItem(LIVE_KEY)); return liveText(l, l.t + t).text; };
  app.startGame();
  assert.equal(line(), 'NOW PLAYING: FLICK');
  assert.equal(line(60000), 'NEXT PLAYER: YOU?', 'stale news is dropped');
  playThrough(app, BOTS.good, 'x', { onTick() { if (app.mode === 'play' && app.session.kind !== 'flick') assert.equal(line(), `NOW PLAYING: ${app.session.kind.toUpperCase()}`); } });
  assert.equal(liveText(null, 0).on, false);
});
