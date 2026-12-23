// Booth tools: operator hooks, clip recorder, autobot, soak report and chart, second-screen news, web package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import * as ops from '../src/operator-hooks.js';
import { createRecorder, clipName } from '../src/recorder.js';
import { Autobot, SoakMeter, autobotCount, CHECK_EVERY } from '../src/autobot.js';
import { createSync } from '../src/sync.js';
import { createMemoryStorage } from '../src/leaderboard.js';
import { iniText } from '../src/ui.js';
import { packageWeb, crc32 } from '../tools/package.mjs';
import { soakChart } from '../tools/soak-chart.mjs';
import { makeApp, playThrough, tickFor } from './helpers.js';
import { BOTS } from '../src/bots.js';
import { CARD_DONE } from '../src/config.js';

test('operator hooks exist, do nothing until installed, and are safe to call twice', () => {
  const names = ['startRecording', 'stopRecording', 'toggleRecording', 'isRecording', 'openBoardWindow', 'setSkin', 'getSkin'];
  for (const n of names) for (let i = 0; i < 2; i++) assert.doesNotThrow(() => ops[n]('debug'), n);
  assert.equal(ops.startRecording(), false);
  assert.equal(ops.getSkin(), 'default');

  const calls = [];
  let on = false;
  const off = ops.installHooks({ startRecording: () => { calls.push('start'); on = true; return true; }, stopRecording: () => { calls.push('stop'); on = false; return true; }, isRecording: () => on, setSkin: (n) => { calls.push(n); return true; } });
  ops.startRecording(); ops.startRecording(); ops.toggleRecording(); ops.toggleRecording(); ops.setSkin('debug');
  assert.deepEqual(calls, ['start', 'start', 'stop', 'start', 'debug']);
  assert.equal(ops.openBoardWindow(), false, 'a hook this window does not have');
  off();
  assert.equal(ops.startRecording(), false);
});

test('keyboard shortcuts: Ctrl+Shift+R, B and K call the hooks and never reload the page', () => {
  const win = new EventTarget();
  const calls = [];
  const off = ops.installHooks({ startRecording: () => calls.push('rec'), openBoardWindow: () => calls.push('board'), setSkin: (n) => calls.push(n) });
  const detach = ops.attachShortcuts(win);
  const press = (code, more = {}) => {
    const ev = Object.assign(new Event('keydown', { cancelable: true }), { code, ctrlKey: true, shiftKey: true, altKey: false, repeat: false, ...more });
    win.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  assert.deepEqual([press('KeyR'), press('KeyB'), press('KeyK')], [true, true, true]);
  assert.equal(press('KeyR', { repeat: true }), true, 'holding the keys does not reload either');
  assert.equal(press('KeyR', { shiftKey: false }), false, 'plain Ctrl+R still reloads');
  assert.deepEqual(calls, ['rec', 'board', 'debug']);
  detach();
  press('KeyR');
  assert.equal(calls.length, 3);
  off();
});

test('the recorder loads and does nothing when MediaRecorder is missing', () => {
  const changes = [];
  const rec = createRecorder({ win: {}, doc: {}, onChange: (on) => changes.push(on) });
  assert.equal(rec.start(), false);
  assert.equal(rec.start(), false);
  assert.equal(rec.recording, false);
  assert.equal(rec.due(5), true, 'the game draws every frame as usual');
  assert.doesNotThrow(() => { rec.frame(5); rec.stop(); rec.stop(); });
  assert.deepEqual(changes, []);
  assert.match(clipName(new Date(2026, 11, 22, 7, 5, 9)), /^last-seen-clip-20261222-070509\.webm$/);
});

test('autobot plays N full sessions through the normal booth flow', () => {
  let clock = new Date(2026, 11, 22, 9).getTime();
  const { app, storage } = makeApp({ now: () => clock });
  const flow = [];
  const levels = [];
  app.events.on('mode', ({ mode }) => flow.push(mode));
  app.events.on('card', ({ report }) => levels.push(report.level));
  const listeners = app.events.count();
  const seen = [];
  const bot = new Autobot({ app, sessions: 10, onSession: (n) => seen.push(n) });
  let steps = 0;
  while (!bot.done) { bot.step(); clock += 1000 / 60; assert.ok(++steps < 2e5, 'it finishes'); }
  assert.deepEqual(seen, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(flow, Array.from({ length: 10 }, () => ['play', 'card', 'attract']).flat());
  assert.deepEqual([...new Set(levels)].sort(), ['easy', 'normal', 'pro']);
  assert.equal(bot.saved, 8, 'every fifth player skips the initials');
  assert.equal(app.stats.get(app.day).players, 10);
  assert.equal(app.events.count(), listeners);
  assert.equal(app.report, null);
  assert.ok(storage.bytes() < 20000);
  bot.step();
  assert.equal(bot.n, 10, 'and then it stops');
});

test('?autobot=N: 1000 by default, nonsense counts as the default', () => {
  assert.deepEqual(['', '?seed=x', '?autobot', '?autobot=25', '?autobot=-3', '?autobot=abc'].map(autobotCount), [0, 0, 1000, 25, 1000, 1000]);
});

test('soak report: lowest heap, average and slowest second; the chart draws both measures', () => {
  const m = new SoakMeter({ kind: 'browser', sessions: 100 });
  for (let k = 1; k <= 2; k++) {
    for (let i = 0; i < 120; i++) m.frame(1000 / 60);
    for (let i = 0; i < 60; i++) m.frame(1000 / 30);
    for (const mb of [14, 9.04, 12]) m.heap(mb + k);
    m.point(k * CHECK_EVERY, k * 3600, { domNodes: 200, storageKB: 5, listeners: 9 });
  }
  const { report } = m;
  assert.deepEqual([report.completed, report.points.length, report.gameHours], [100, 2, 2]);
  assert.deepEqual([report.points[0].heapMB, report.points[0].heapMaxMB, report.points[0].fpsAvg], [10, 15, 45]);
  assert.ok(report.points[0].fpsMin < 40 && report.points[0].fpsMin >= 30, `slowest second ${report.points[0].fpsMin}`);
  const svg = soakChart(report);
  assert.equal((svg.match(/<polyline/g) || []).length, 2);
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
  const node = soakChart({ ...report, kind: 'node', points: report.points.map((p) => ({ ...p, fpsAvg: null, fpsMin: null })) });
  assert.equal((node.match(/<polyline/g) || []).length, 1, 'no frame rate in Node, so no empty chart');
});

test('initials placeholder: "_ _ _" until letters are typed, on both screens', () => {
  assert.deepEqual(['', 'O', 'OM', 'OMR'].map(iniText), ['_ _ _', 'O _ _', 'O M _', 'OMR']);
  const posts = [];
  const { app } = makeApp({ sync: { post: (type, data) => posts.push([type, data]) } });
  const cards = () => posts.filter(([t]) => t === 'card').map(([, d]) => d);
  app.startGame({ again: true });
  playThrough(app, BOTS.good, 'x');
  tickFor(app, CARD_DONE - 0.2);
  assert.equal(cards().length, 0, 'the second screen does not spoil the reveal');
  tickFor(app, 0.4);
  const { level, score, title, timingMs, readPx, baited } = app.report;
  assert.deepEqual(cards(), [{ l: level, s: score, r: title, m: timingMs, d: readPx, b: baited }]);
  const entryId = app.entry.saved.id;
  app.skipInitials();
  assert.deepEqual(cards().at(-1), { skipped: true, id: entryId }, 'the board receives a score-specific skip notification');
});

test('embedded page (itch.io): news reaches the board window by postMessage, from its opener only', () => {
  const makeWin = (more) => Object.assign(new EventTarget(), { location: { origin: 'https://game.test' } }, more);
  const deliver = (to, from) => (data, origin) => to.dispatchEvent(Object.assign(new Event('message'), { data: structuredClone(data), origin, source: from }));
  const game = makeWin({ top: {} });
  const board = makeWin({ closed: false, opener: game });
  board.postMessage = deliver(board, game);
  game.postMessage = deliver(game, board);
  const channel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = undefined; // separate storage and channels, as in a real embed
  try {
    const a = createMemoryStorage(), b = createMemoryStorage();
    const from = createSync({ storage: a, win: game, shared: ['scores'] });
    const to = createSync({ storage: b, win: board, shared: ['scores'] });
    const got = [];
    to.on((m) => got.push(m.type));
    a.setItem('scores', '[1]');
    from.post('live', {});
    assert.deepEqual(got, [], 'not linked yet');
    from.linkBoard(board);
    to.hello();
    assert.equal(b.getItem('scores'), '[1]', 'a board that has just opened gets the scores');
    a.setItem('scores', '[1,2]');
    from.post('score', {});
    assert.deepEqual([got, b.getItem('scores')], [['hello', 'score'], '[1,2]']);
    deliver(board, {})({ lastSeen: 'news', msg: { id: 'x', type: 'score' }, store: { scores: '[666]' } }, 'https://game.test');
    deliver(board, game)({ lastSeen: 'news', msg: { id: 'y', type: 'score' }, store: { scores: '[666]' } }, 'https://other.test');
    assert.equal(b.getItem('scores'), '[1,2]', 'strangers are ignored');
    from.close();
    to.close();
  } finally {
    globalThis.BroadcastChannel = channel;
  }
});

test('npm run package: a zip with the game as index.html at its root', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'last-seen-web-'));
  try {
    const { page, zipPath } = await packageWeb({ outDir: dir, quiet: true });
    const html = await readFile(page);
    const z = await readFile(zipPath);
    assert.match(html.toString('utf8'), /<title>LAST SEEN<\/title>/);
    const end = z.length - 22;
    assert.equal(z.readUInt32LE(end), 0x06054b50);
    assert.equal(z.readUInt16LE(end + 10), 1, 'one file');
    const dirAt = z.readUInt32LE(end + 16);
    assert.equal(z.readUInt32LE(dirAt), 0x02014b50);
    assert.equal(z.toString('utf8', dirAt + 46, dirAt + 46 + z.readUInt16LE(dirAt + 28)), 'index.html');
    const at = z.readUInt32LE(dirAt + 42);
    assert.equal(z.readUInt32LE(at), 0x04034b50);
    const start = at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28);
    const data = inflateRawSync(z.subarray(start, start + z.readUInt32LE(dirAt + 20)));
    assert.ok(data.equals(html));
    assert.equal(z.readUInt32LE(dirAt + 16), crc32(html));
    assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926, 'the standard check value');
    t.diagnostic(`page ${(html.length / 1024).toFixed(1)} KB, zip ${(z.length / 1024).toFixed(1)} KB`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
