// The two screens together: a real App and a real second screen on one storage, connected like two windows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startBoard, withEarly } from '../src/board.js';
import { createLeaderboard, createMemoryStorage, SCORES_KEY, LIVE_KEY } from '../src/leaderboard.js';
import { CARD_DONE, RESULTS_IDLE } from '../src/config.js';
import { BOTS } from '../src/bots.js';
import { makeApp, playThrough, tickFor, DT } from './helpers.js';

const NOON = Date.UTC(2026, 11, 22, 12);

function booth({ rows = [], ...opts } = {}) {
  const clock = { t: NOON };
  const storage = createMemoryStorage();
  const listeners = new Set();
  const sync = { post: (type, data) => { for (const fn of listeners) fn({ type, data: structuredClone(data) }); }, on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
  const el = Object.fromEntries(['board', 'view', 'b-day', 'b-protop', 'b-title', 'b-card', 'b-players', 'b-px', 'b-banner', 'b-live']
    .map((id) => [id, { hidden: false, textContent: '', innerHTML: '', classList: { toggle() {} } }]));
  const { app } = makeApp({ storage, sync, now: () => clock.t, ...opts });
  for (const [initials, score, more] of rows) app.leaderboard.add({ initials, score, title: 'reader', seed: app.day, t: NOON - 9e5, ...more });
  let poll = null;
  startBoard({ doc: { title: '', body: { dataset: {} }, getElementById: (id) => el[id] }, win: { setInterval: (fn) => { poll = fn; return 1; }, clearInterval() {} }, storage, sync, seed: opts.seed || null, now: () => clock.t });
  const go = (s) => { for (let t = 0; t < s - DT / 2; t += DT) { clock.t += DT * 1000; app.tick(DT); } poll(); };
  const play = (skill, seed) => { playThrough(app, skill, seed, { onTick() { clock.t += DT * 1000; } }); poll(); };
  const list = () => [...el['b-day'].innerHTML.matchAll(/class="ini">([^<]*)<\/span><span class="role">([^<]*)<\/span><span class="score">([^<]*)</g)].filter((m) => m[3] !== '-').map((m) => m.slice(1).join(' '));
  return { app, el, clock, storage, go, play, list, poll: () => poll() };
}
const text = (n) => n.toLocaleString('en-US');
const typeName = (app, name) => { for (const c of name) app.typeLetter(c); return app.submitInitials(); };

test('second screen: the result stays a secret until the card has shown it', () => {
  const b = booth({ rows: [['ZED', 900]] });
  b.app.startGame({ again: true });
  b.play(BOTS.pro, 'p');
  assert.equal(b.app.mode, 'card');
  const score = text(b.app.report.score);
  const quiet = () => {
    assert.equal(b.el['b-banner'].hidden, true, 'no NEW #1 yet');
    assert.match(b.el['b-card'].innerHTML, /ZED/, 'LATEST RUN is still the one before');
    assert.deepEqual(b.list(), [`NOW PLAYING ${score}`, 'ZED SMOKE READER 900'], 'the run keeps the place it had when it ended');
  };
  quiet();
  b.go(CARD_DONE - 0.3);
  quiet();
  b.go(0.4);
  assert.match(b.el['b-banner'].innerHTML, /class="ask">ENTER YOUR INITIALS</);
  assert.ok(b.el['b-card'].innerHTML.includes(score));
  assert.match(b.el['b-card'].innerHTML, /TYPE YOUR INITIALS/);
  assert.equal(b.list()[0], `NOW TYPING NAME ${score}`);
  assert.equal(typeName(b.app, 'OMR'), true);
  assert.match(b.el['b-banner'].innerHTML, /OMR/);
  assert.doesNotMatch(b.el['b-banner'].innerHTML, /ENTER YOUR/);
  assert.match(b.list()[0], /^OMR /);
  assert.equal(b.list().length, 2, 'the live row is gone');
  assert.equal(b.el['b-live'].textContent, 'NEXT PLAYER: YOU?');
});

test('second screen: a saved name is there at once, also while the storage of the other window is still behind', () => {
  let old = null;                        // what this window still reads
  const storage = createMemoryStorage();
  const read = storage.getItem;
  storage.getItem = (k) => (k === SCORES_KEY && old !== null ? old : read(k));
  const row = { l: 'normal', i: '---', anonymous: true, s: 4000, r: 'reader', m: 20, d: 40, b: 0, seed: 'd', k: 'd#0.1', t: 5, id: 'a' };
  storage.setItem(SCORES_KEY, JSON.stringify([row]));
  old = read(SCORES_KEY);
  let early = { ...row, i: 'OMR', anonymous: false };
  const lb = createLeaderboard(withEarly(storage, () => early));
  assert.equal(lb.latest('d').i, 'OMR');
  assert.deepEqual(lb.top({ seed: 'd', level: 'normal', reads: 9, n: 10 }).map((e) => e.i), ['OMR']);
  assert.equal(lb.all().length, 1);
  early = null;
  assert.equal(lb.latest('d').i, '---', 'only for a moment');
  old = null;
  storage.setItem(SCORES_KEY, JSON.stringify([{ ...row, i: 'OMS', anonymous: false }]));
  early = { ...row, i: 'OMR', anonymous: false };
  assert.equal(lb.latest('d').i, 'OMS', 'the stored name wins as soon as it is there');
});

test('second screen: the code of a run, but never of a fixed challenge', () => {
  const end = (opts) => { const b = booth(opts); b.app.startGame({ again: true }); b.play(BOTS.pro, 'p'); b.go(CARD_DONE + 0.1); typeName(b.app, 'OMR'); b.poll(); return b.el['b-card'].innerHTML; };
  assert.match(end({}), /TAKE IT HOME/);
  assert.doesNotMatch(end({ seed: 'finals' }), /TAKE IT HOME|<svg/);
});

test('second screen: the banner never stays for the next player', () => {
  const start = () => { const b = booth({ rows: [['ZED', 900]] }); b.app.startGame({ again: true }); b.play(BOTS.pro, 'p'); b.go(CARD_DONE + 0.1); assert.equal(b.el['b-banner'].hidden, false); return b; };
  const away = start();
  away.go(RESULTS_IDLE);
  assert.equal(away.app.mode, 'attract');
  assert.equal(away.el['b-banner'].hidden, true, 'the player walked away');
  const skip = start();
  skip.app.skipInitials();
  assert.equal(skip.el['b-banner'].hidden, true, 'no NEW #1 without a name, and ZED is no news');
  assert.deepEqual(skip.list(), ['ZED SMOKE READER 900']);
  const clear = start();
  clear.app.clearTodayBoard();
  assert.equal(clear.el['b-banner'].hidden, true, 'staff cleared the board');
  const next = start();
  typeName(next.app, 'OMR');
  next.go(0.7);
  assert.equal(next.app.playAgain(), true);
  let points = false;
  for (let t = 0; t < 9 && !points; t += 0.2) { next.go(0.2); points = !!next.el['b-banner'].hidden; }
  assert.ok(points, 'gone after nine seconds at the latest');
});

test('second screen: the list follows the level that is being played, then returns to NORMAL', () => {
  const b = booth({ rows: [['ZED', 900], ['PRA', 700, { level: 'pro' }]] });
  assert.equal(b.el['b-title'].textContent, 'TODAY: NORMAL');
  b.app.startGame({ level: 'pro' });
  b.play(BOTS.pro, 'p');
  assert.equal(b.el['b-title'].textContent, 'TODAY: PRO');
  assert.match(b.list()[0], /^NOW PLAYING/);
  assert.match(b.list()[1], /^PRA/);
  b.app.toAttract();
  assert.equal(b.el['b-title'].textContent, 'TODAY: NORMAL');
  assert.match(b.list()[0], /^ZED/);
});

test('second screen: the game window closes in the middle of a run', () => {
  const b = booth();
  b.app.startGame({ again: true });
  b.go(10);
  assert.match(b.el['b-live'].textContent, /NOW PLAYING/);
  b.app.dispose();
  assert.equal(b.el['b-live'].textContent, 'NEXT PLAYER: YOU?');
});

test('runs without a name stand on no board: place, list and names to beat agree', () => {
  const { app, clock } = booth({ rows: [['', 13000, { anonymous: true }], ['', 13000, { anonymous: true }], ['LOW', 10]] });
  app.startGame({ again: true });
  assert.equal(app.rival(20), null, 'nobody with a name is ahead');
  playThrough(app, BOTS.good, 'g', { onTick() { clock.t += DT * 1000; } });
  tickFor(app, CARD_DONE + 0.1);
  typeName(app, 'OMR');
  assert.deepEqual([app.entry.rank.position, app.topScores().map((e) => e.i)], [1, ['OMR', 'LOW']]);
  assert.equal(app.topScores({ also: 'x' }).length, 2);
});

test('a player who skips still finds the own run in the list', () => {
  const { app } = booth({ rows: [['LOW', 10]] });
  app.startGame({ again: true });
  playThrough(app, BOTS.good, 'g');
  tickFor(app, CARD_DONE + 0.1);
  app.skipInitials();
  assert.deepEqual(app.topScores({ also: app.entry.saved.id }).map((e) => e.i), ['---', 'LOW']);
  assert.deepEqual(app.topScores().map((e) => e.i), ['LOW']);
});

test('SAVE pressed twice does not start a run; PLAY AGAIN and NEXT PLAYER work a moment later', () => {
  for (const [press, mode] of [['playAgain', 'play'], ['nextPlayer', 'attract']]) {
    const { app } = booth();
    app.startGame({ level: 'pro' });
    playThrough(app, BOTS.good, 'g');
    assert.equal(app[press](), false, 'not while the card is on its way');
    tickFor(app, CARD_DONE + 0.1);
    typeName(app, 'OMR');
    tickFor(app, 0.3);
    assert.equal(app[press](), false);
    assert.equal(app.mode, 'card');
    tickFor(app, 0.4);
    assert.equal(app[press](), true);
    assert.deepEqual([app.mode, app.level], [mode, mode === 'play' ? 'pro' : 'normal']);
  }
});

test('clearing today\'s board also clears the places and the names to beat', () => {
  const { app } = booth({ rows: [['KAI', 3000]] });
  const run = (name) => { app.startGame({ again: true }); playThrough(app, BOTS.good, 'g'); tickFor(app, CARD_DONE + 0.1); typeName(app, name); return app.entry.rank; };
  run('AAA');
  assert.equal(app.clearTodayBoard(), true);
  assert.equal(app.entry.rank, null, 'the card on the screen does not keep an old place');
  assert.deepEqual(run('BBB'), { position: 1, total: 1 });
  app.startGame({ again: true });
  app.clearTodayBoard();
  assert.deepEqual(app.ladder, []);
  playThrough(app, BOTS.good, 'h');
  app.clearTodayBoard();                 // while the card opens: the run comes back with its name
  tickFor(app, CARD_DONE + 0.1);
  typeName(app, 'CCC');
  assert.deepEqual(app.topScores().map((e) => e.i), ['CCC']);
});

test('midnight on the title screen: the board starts again without a visitor', () => {
  const { app, clock, storage } = booth({ rows: [['ZED', 900]] });
  let news = 0;
  app.events.on('leaderboard', () => news++);
  assert.equal(app.topScores().length, 1);
  clock.t += 864e5;
  tickFor(app, 60);
  assert.deepEqual([news, app.topScores().length], [1, 0]);
  assert.equal(JSON.parse(storage.getItem(LIVE_KEY)).seed, app.day);
});

test('6 or 9 reads: the title screen shows the right boards at once, a run is left alone', () => {
  const { app } = booth({ rows: [['NIN', 900], ['SIX', 600, { reads: 6 }]] });
  app.operatorSettings.update({ readsPerRun: 6 });
  app.readsChanged();
  assert.deepEqual(app.topScores().map((e) => e.i), ['SIX']);
  app.startGame({ again: true });
  app.operatorSettings.update({ readsPerRun: 9 });
  app.readsChanged();
  assert.equal(app.readCount, 6);
});

test('full storage: the best run of all time and the newest one are dropped last', () => {
  const backing = createMemoryStorage();
  const storage = { ...backing, setItem(key, value) {
    if (key === SCORES_KEY && JSON.parse(value).length > 3) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    backing.setItem(key, value);
  } };
  const lb = createLeaderboard(storage);
  [['BST', 9000, 'mon'], ['OLD', 50, 'mon'], ['ONE', 400, 'tue'], ['TWO', 300, 'tue'], ['NEW', 5, 'tue']].forEach(([initials, score, seed], t) => lb.add({ initials, score, title: 'reader', seed, t }));
  assert.deepEqual(lb.all().map((e) => e.i).sort(), ['BST', 'NEW', 'ONE']);
});
