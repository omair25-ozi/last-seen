// The booth flow: attract, nine reads, card, initials, leaderboard, and every way back to attract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, playSession } from '../src/bots.js';
import { Session } from '../src/session.js';
import { SCORES_KEY, STATS_KEY, BENCHMARK_KEY, LIVE_KEY, createLeaderboard, createMemoryStorage } from '../src/leaderboard.js';
import { liveText, newLeader, startBoard } from '../src/board.js';
import { ABANDON_IDLE, CARD_DONE, INTRO_TIME, DEMO_TIME, TURN_TIME } from '../src/config.js';
import { makeApp, playThrough, tickFor, DT } from './helpers.js';

const FIRST_START = INTRO_TIME + DEMO_TIME + TURN_TIME; // from the title screen: ghost demo and YOUR TURN first

test('full flow: attract -> three waves -> card -> initials -> leaderboard -> attract', () => {
  const posts = [];
  const { app, storage } = makeApp({ sync: { post: (type, data) => posts.push([type, data]) } });
  assert.equal(app.mode, 'attract');
  app.pointer(960, 540);
  assert.equal(app.mode, 'play');
  assert.deepEqual(playThrough(app, BOTS.good, 'p1'), [1, 2, 3]);
  assert.equal(app.mode, 'card');
  assert.equal(app.report.reads.length, 9);
  assert.deepEqual([app.report.benchmark.label, app.report.event, app.report.date], ['PRO BOT', 'FAN BOOTH', '2026-12-22']);
  assert.ok(app.report.benchmark.score > 5000);

  app.typeLetter('A');
  assert.equal(app.entry.letters, '', 'initials open only after the replay');
  tickFor(app, CARD_DONE + 0.1);
  assert.equal(app.submitInitials(), false);
  assert.equal(app.entry.error, 'ENTER 3 LETTERS');
  for (const c of 'ASS') app.typeLetter(c);
  assert.equal(app.submitInitials(), false, 'blocked word');
  for (const c of 'omr') app.typeLetter(c);
  assert.equal(app.submitInitials(), true);
  assert.deepEqual(app.entry.rank, { position: 1, total: 1 });
  const [top] = app.topScores({ tab: 'day' });
  const { score, title, timingMs, readPx, baited } = app.report;
  assert.deepEqual([top.i, top.s, top.r, top.m, top.d, top.b], ['OMR', score, title, timingMs, readPx, baited]);
  assert.equal(app.stats.get('2026-12-22').players, 1);

  tickFor(app, 19.5);
  assert.equal(app.mode, 'card');
  tickFor(app, 1);
  assert.equal(app.mode, 'attract');
  assert.equal(app.session, null);
  assert.equal(JSON.parse(storage.getItem(SCORES_KEY)).length, 1);
  const live = posts.filter(([t]) => t === 'live').map(([, d]) => d);
  assert.deepEqual(live.map((d) => d.wave || d.mode).filter((v, i, a) => v !== a[i - 1]),
    ['attract', 'play', 1, 2, 3, 'card', 'attract'], 'the second screen hears every step');
  const points = live.filter((d) => d.wave).map((d) => d.points);
  assert.deepEqual(points, points.slice().sort((a, b) => a - b), 'and the score of the run while it grows');
  assert.equal(points.at(-1), app.leaderboard.all()[0].s);
});

test('the click that starts a run is not a shot, nor are clicks during the intro or before the enemy moves', () => {
  const { app } = makeApp();
  app.startGame({ again: true });
  for (let t = 0; t < INTRO_TIME + 0.5; t += DT) { app.tick(DT); assert.equal(app.pointer(700, 600), null); }
  assert.deepEqual([app.session.phase, app.session.drill.early, app.session.points], ['drill', null, 0]);
  tickFor(app, 0.5);
  assert.equal(app.pointer(700, 600).label, 'TOO EARLY', 'once it runs, clicks count');
});

test('abandoned run: 18 s without a click or a mouse movement returns to attract and saves nothing', () => {
  const { app, storage } = makeApp();
  app.pointer(1, 1);
  tickFor(app, FIRST_START + ABANDON_IDLE - 0.2); // the demo does not count towards it
  assert.equal(app.mode, 'play');
  tickFor(app, 0.4);
  assert.equal(app.mode, 'attract');

  app.pointer(1, 1);                      // this one leaves later
  tickFor(app, FIRST_START + 10);
  app.moved();
  tickFor(app, ABANDON_IDLE - 0.2);
  assert.equal(app.mode, 'play', 'moving the mouse shows somebody is there');
  app.pointer(1, 1);
  tickFor(app, ABANDON_IDLE + 0.2);
  assert.equal(app.mode, 'attract');
  assert.equal(storage.getItem(SCORES_KEY), null);
  assert.equal(storage.getItem(STATS_KEY), null);
  assert.equal(app.report, null);
});

test('a moving mouse does not keep the result card open', () => {
  const { app } = makeApp();
  app.startGame();
  playThrough(app, BOTS.good, 'x');
  for (let t = 0; t < 20.2; t += DT) { app.tick(DT); app.moved(); }
  assert.equal(app.mode, 'attract');
});

test('skipping leaves an anonymous score; the card resets after 20 s and PLAY AGAIN starts clean', () => {
  const { app, storage } = makeApp();
  app.startGame();
  playThrough(app, BOTS.realFirstTimer, 'x');
  tickFor(app, CARD_DONE + 0.1);
  app.skipInitials();
  assert.equal(app.entry.closed, true);
  const anonymous = JSON.parse(storage.getItem(SCORES_KEY));
  assert.equal(anonymous.length, 1);
  assert.equal(anonymous[0].i, '---');
  assert.equal(app.startGame({ again: true }), true);
  assert.deepEqual([app.session.points, app.entry.letters, app.entry.closed, app.report], [0, '', false, null]);
  playThrough(app, BOTS.realFirstTimer, 'y');
  tickFor(app, 20.1);
  assert.equal(app.mode, 'attract');
  assert.equal(JSON.parse(storage.getItem(SCORES_KEY)).length, 2);
});

test('a click skips the truth replay, but not in the first second (leftover shots)', () => {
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

test('attract: title picture, then the bot plays a straight run, a trick and a decoy on a loop, and stores nothing', () => {
  const { app, storage } = makeApp();
  const first = app.demo;
  const reads = [];
  let hits = 0;
  first.events.on('read', ({ read }) => reads.push(read));
  first.events.on('reveal', (o) => { if (o.band === 'head' || o.band === 'hit' || o.band === 'close') hits++; });
  for (let i = 0; i < 60 * 60 && app.demo === first; i++) app.tick(DT);
  assert.notEqual(app.demo, first, 'loops');
  assert.equal(reads.length, 3);
  assert.ok(reads[0].type === 'straight' && reads[1].type !== 'straight' && reads[2].decoy);
  assert.ok(hits >= 1, 'the demo looks like someone good');
  assert.equal(storage.getItem(SCORES_KEY), null);
  assert.equal(storage.getItem(STATS_KEY), null);
});

test('a stored pro benchmark replaces the PRO BOT; a broken one does not', () => {
  const { app, storage } = makeApp();
  const label = (v) => { storage.setItem(BENCHMARK_KEY, v); app.startGame(); playThrough(app, BOTS.pro, 'x'); return app.report.benchmark; };
  assert.deepEqual(label('{"label":"PRO","score":9300,"timingMs":-12,"readPx":25}'), { label: 'PRO', score: 9300, timingMs: -12, readPx: 25 });
  assert.equal(label('{"label":"PRO","score":"93<b>","timingMs":1,"readPx":1}').label, 'PRO BOT');
});

test('second screen status line', () => {
  const { app, storage } = makeApp();
  const line = (t = 0) => { const l = JSON.parse(storage.getItem(LIVE_KEY)); return liveText(l, l.t + t).text; };
  app.startGame({ again: true });
  tickFor(app, INTRO_TIME + 0.1);
  assert.equal(line(), 'NOW PLAYING: WAVE 1');
  assert.equal(line(60000), 'NEXT PLAYER: YOU?', 'stale news is dropped');
  const lines = new Set();
  playThrough(app, BOTS.good, 'x', { onTick() { if (app.mode === 'play') lines.add(line()); } });
  assert.deepEqual([...lines], [...[1, 2, 3].map((n) => `NOW PLAYING: WAVE ${n}`), 'CLOUD 9: DOUBLE POINTS']);
  assert.equal(liveText(null, 0).on, false);
});

test('NEW #1 banner: only for a first place taken while the board is watching', () => {
  const a = { id: 'a' }, b = { id: 'b' };
  assert.equal(newLeader(null, { normal: a, pro: null }), null, 'the board has just opened');
  assert.equal(newLeader({ normal: a, pro: null }, { normal: a, pro: null }), null);
  assert.deepEqual(newLeader({ normal: a, pro: null }, { normal: b, pro: null }), { level: 'normal', entry: b });
  assert.deepEqual(newLeader({ normal: a, pro: null }, { normal: a, pro: b }), { level: 'pro', entry: b });
  assert.equal(newLeader({ normal: a }, { normal: null }), null, 'scores were cleared');
});

test('second-screen NEW #1 banner waits for initials, then reflects save or skip', () => {
  const storage = createMemoryStorage();
  const lb = createLeaderboard(storage);
  const elements = Object.fromEntries(['board', 'view', 'b-day', 'b-protop', 'b-title', 'b-card', 'b-players', 'b-px', 'b-banner', 'b-live']
    .map((id) => [id, { hidden: false, textContent: '', innerHTML: '', classList: { toggle() {} } }]));
  const doc = { title: '', body: { dataset: {} }, getElementById: (id) => elements[id] };
  const listeners = new Set();
  const sync = { on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
  let now = 10000;
  const stop = startBoard({ doc, win: { setInterval: () => 1, clearInterval() {} }, storage, sync, seed: 'today', now: () => now });
  const send = (type, data = null) => listeners.forEach((fn) => fn({ type, data }));

  const saved = lb.add({ anonymous: true, score: 11110, title: 'trigger', seed: 'today', t: now });
  send('score', { seed: 'today' });
  assert.match(elements['b-banner'].innerHTML, /ENTER YOUR INITIALS/);
  assert.doesNotMatch(elements['b-banner'].innerHTML, /---|11,110/);

  lb.updateInitials(saved.id, 'ABC');
  send('score', { seed: 'today' });
  assert.match(elements['b-banner'].innerHTML, /ABC/);
  assert.doesNotMatch(elements['b-banner'].innerHTML, /ENTER YOUR INITIALS/);

  now++;
  const skipped = lb.add({ anonymous: true, score: 12000, title: 'reader', seed: 'today', t: now });
  send('score', { seed: 'today' });
  assert.match(elements['b-banner'].innerHTML, /ENTER YOUR INITIALS/);
  send('card', { skipped: true, id: skipped.id });
  assert.match(elements['b-banner'].innerHTML, /---/);
  assert.doesNotMatch(elements['b-banner'].innerHTML, /ENTER YOUR INITIALS/);

  now++;
  lb.add({ anonymous: true, score: 13000, title: 'reader', seed: 'today', t: now });
  send('score', { seed: 'today' });
  assert.match(elements['b-banner'].innerHTML, /class="ask">ENTER YOUR INITIALS</, 'the long text has its own smaller size');
  lb.clearToday('today');
  send('leaderboard');
  assert.equal(elements['b-banner'].hidden, true, 'staff cleared the board: the banner goes at once');
  now++;
  lb.add({ anonymous: true, score: 0, title: 'trigger', seed: 'today', t: now });
  send('score', { seed: 'today' });
  assert.equal(elements['b-banner'].hidden, true, 'no banner for a score of 0 on an empty board');
  stop();
});

// ---------- ghost demo ----------
test('the first run shows the ghost demo once, before the first read; PLAY AGAIN skips it', () => {
  const { app } = makeApp();
  const phases = () => {
    const seen = [];
    app.session.events.on('phase', ({ phase }) => seen.push(phase));
    playThrough(app, BOTS.good, 'x');
    return seen;
  };
  app.pointer(5, 5);
  assert.deepEqual(phases(), ['demo', 'turn', 'drill', 'outro', 'over']);
  assert.equal(app.startGame({ again: true }), true);
  assert.deepEqual(phases(), ['drill', 'outro', 'over']);
});

test('the demo hits, never creates shots or scores, and a click only skips it', () => {
  const { app } = makeApp();
  app.pointer(5, 5);
  let s = app.session;
  const demo = [], real = [];
  s.events.on('demo', ({ type, payload }) => { if (type === 'shot') demo.push(payload.label); });
  s.events.on('shot', (p) => real.push(p));
  tickFor(app, INTRO_TIME + DEMO_TIME + 0.1);
  assert.deepEqual([s.phase, demo, real, s.points, s.drill.rt], ['turn', ['HEADSHOT'], [], 0, 0]);

  app.toAttract();
  app.pointer(5, 5);
  s = app.session;
  tickFor(app, INTRO_TIME + 0.5);
  assert.equal(s.phase, 'demo');
  assert.equal(app.pointer(700, 600), null);
  assert.equal(s.phase, 'turn');
  assert.equal(app.pointer(700, 600), null);
  assert.equal(s.phase, 'turn', 'a double click does not skip anything else');
  tickFor(app, TURN_TIME + 0.05);
  assert.deepEqual([s.phase, s.points, s.drill.early], ['drill', 0, null]);
});

test('the demo does not change the run that follows', () => {
  const [a, b] = [true, false].map((demos) => playSession(new Session({ seed: 'same', demos }), BOTS.good, 'same').report);
  assert.deepEqual(a, b);
});

// ---------- difficulty levels ----------
test('one click plays NORMAL; EASY and PRO start their level; PLAY AGAIN keeps it; the title returns to NORMAL', () => {
  const { app } = makeApp();
  assert.equal(app.demo.level, 'normal', 'the title demo plays NORMAL');
  app.pointer(960, 540);
  assert.equal(app.session.level, 'normal');
  for (const level of ['easy', 'pro']) {
    app.toAttract();
    app.startGame({ level });             // what the button does
    assert.equal(app.session.level, level);
    assert.deepEqual([app.session.phase, app.session.points, app.session.drill.records.length], ['intro', 0, 0], 'that click is not a shot');
    playThrough(app, BOTS.good, 'x');
    assert.equal(app.report.level, level);
    app.startGame({ again: true });
    assert.equal(app.session.level, level);
  }
  app.toAttract();
  assert.equal(app.level, 'normal');
});

test('each level has its own board and its own "today you are #N"', () => {
  const { app } = makeApp();
  const run = (level, name) => {
    app.toAttract();
    app.startGame({ level });
    playThrough(app, BOTS.good, name);
    tickFor(app, CARD_DONE + 0.1);
    for (const c of name) app.typeLetter(c);
    assert.ok(app.submitInitials());
    return app.entry.rank;
  };
  assert.deepEqual(run('normal', 'NOR'), { position: 1, total: 1 });
  assert.deepEqual(run('pro', 'PRO'), { position: 1, total: 1 });
  assert.deepEqual(run('easy', 'EZY'), { position: 1, total: 1 });
  assert.deepEqual(app.topScores().map((e) => e.i), ['EZY'], 'the card shows the board of the level played');
  assert.deepEqual(app.topScores({ level: 'normal' }).map((e) => e.i), ['NOR']);
  assert.deepEqual(app.topScores({ level: 'pro', tab: 'all', n: 3 }).map((e) => e.i), ['PRO']);
  assert.equal(app.stats.get(app.day).saved, 3);
});
