import { test } from 'node:test';
import assert from 'node:assert/strict';
import { App } from '../src/app.js';
import { BOTS } from '../src/bots.js';
import {
  BENCHMARK_KEY, SCORES_KEY, createLeaderboard, createMemoryStorage,
} from '../src/leaderboard.js';
import {
  benchmarkLabel, cornerGesture, createOperatorPanel, createOperatorSettings, createOperatorStats, takeHomeOn, toCSV,
} from '../src/operator.js';
import { makeApp, playThrough, tickFor } from './helpers.js';
import { CARD_DONE } from '../src/config.js';

test('operator settings survive reload and default to nine reads with sound on', () => {
  const storage = createMemoryStorage();
  const first = createOperatorSettings(storage);
  assert.deepEqual(first.get(), { soundOn: true, readsPerRun: 9, takeHome: true });
  first.update({ soundOn: false, readsPerRun: 6 });
  assert.deepEqual(createOperatorSettings(storage).get(), { soundOn: false, readsPerRun: 6, takeHome: true });
  first.update({ takeHome: false });
  assert.equal(takeHomeOn(storage), false);
});

test('clearing today removes only today rows and preserves all-time entries', () => {
  const lb = createLeaderboard(createMemoryStorage());
  const add = (seed, t) => lb.add({ initials: 'ABC', score: 100 + t, title: 'reader', seed, t });
  add('today', 2);
  add('yesterday', 1);
  assert.equal(lb.clearToday('today'), true);
  assert.deepEqual(lb.all().map((entry) => entry.seed), ['yesterday']);
});

test('CSV exports the displayed title, UTC and local times, and a legacy title fallback', () => {
  const csv = toCSV([{ i: 'ABC', s: 7, m: -12, d: 24, b: 1, r: 'trigger', titleText: 'TRIGGER HAPPY', l: 'normal', n: 6, t: 0 }]);
  const [header, row] = csv.split('\r\n');
  assert.equal(header, 'initials,score,timing ms,read px,baited,title,level,reads,date-time UTC,local date-time');
  const fields = row.split(',');
  assert.equal(fields[5], 'TRIGGER HAPPY');
  assert.equal(fields[7], '6');
  assert.equal(fields[8], new Date(0).toISOString());
  assert.match(fields[9], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}$/);
  const legacy = toCSV([{ i: '---', s: 1, r: 'trigger', l: 'normal', t: 0 }]).split('\r\n')[1].split(',');
  assert.deepEqual([legacy[5], legacy[7]], ['TRIGGER HAPPY', '9']);
});

test('sample and real benchmark labels stay distinct from the PRO BOT fallback', () => {
  assert.equal(benchmarkLabel({ source: 'sample', name: 'PRO' }), 'SAMPLE PRO (placeholder)');
  assert.equal(benchmarkLabel({ source: 'real', name: 'ACE' }), 'ACE');
});

test('corrupt JSON is backed up and quota errors drop scores before failing', () => {
  const storage = createMemoryStorage();
  storage.setItem(SCORES_KEY, '{broken');
  assert.deepEqual(createLeaderboard(storage).all(), []);
  assert.ok(storage.keys().some((key) => key.startsWith('lastseen.corrupt-')));

  const backupErrors = [];
  const backupFailure = {
    getItem: (key) => key === SCORES_KEY ? '{broken' : null,
    setItem() { throw new Error('quota'); },
    removeItem() {},
  };
  assert.deepEqual(createLeaderboard(backupFailure, { onStorageError: (error) => backupErrors.push(error) }).all(), []);
  assert.ok(backupErrors[0].key.startsWith('lastseen.corrupt-'));

  const backing = createMemoryStorage();
  let blocked = true;
  const quota = {
    getItem: (key) => backing.getItem(key),
    setItem(key, value) {
      if (key === SCORES_KEY && blocked && JSON.parse(value).length > 1) {
        const error = new Error('quota');
        error.name = 'QuotaExceededError';
        throw error;
      }
      backing.setItem(key, value);
    },
    removeItem: (key) => backing.removeItem(key),
  };
  const lb = createLeaderboard(quota);
  for (const [seed, t] of [['old', 1], ['mid', 2], ['new', 3]]) {
    lb.add({ initials: 'ABC', score: t, title: 'reader', seed, t });
  }
  blocked = false;
  assert.ok(JSON.parse(backing.getItem(SCORES_KEY)).length <= 1);
});

test('score persistence reports a storage failure without crashing the run', () => {
  const backing = createMemoryStorage();
  const errors = [];
  const storage = {
    getItem: (key) => backing.getItem(key),
    setItem(key, value) {
      if (key === SCORES_KEY) throw new Error('storage unavailable');
      backing.setItem(key, value);
    },
    removeItem: (key) => backing.removeItem(key),
  };
  const lb = createLeaderboard(storage, { onStorageError: (error) => errors.push(error) });
  const saved = lb.add({ anonymous: true, score: 100, title: 'reader', seed: 'today', t: 1 });
  assert.ok(saved);
  assert.equal(errors.length, 1);
  assert.equal(lb.all()[0].id, saved.id);
});

test('the five-click operator gesture expires after three seconds', () => {
  let now = 0, opened = 0;
  const click = cornerGesture(() => opened++, () => now);
  for (let i = 0; i < 4; i++) click();
  now = 3001;
  click();
  assert.equal(opened, 0);
  for (let i = 0; i < 4; i++) click();
  assert.equal(opened, 1);
});

test('clear confirmation label expires and the next click only re-arms it', () => {
  const storage = createMemoryStorage();
  let now = 1000, clears = 0;
  const handlers = new Map();
  const panel = {
    hidden: true, querySelectorAll: () => [], focus() {},
    addEventListener: (type, fn) => handlers.set(type, fn),
    removeEventListener: (type) => handlers.delete(type),
  };
  const nodes = new Map(['op-status', 'op-stats', 'op-benchmark-source', 'op-benchmark-name', 'op-benchmark-timing', 'op-benchmark-read', 'op-benchmark-score', 'op-sound', 'op-qr', 'op-skin', 'op-record', 'op-clear-today']
    .map((id) => [id, { textContent: '', value: '', disabled: false, dataset: {}, classList: { toggle() {} }, blur() {} }]));
  const button = nodes.get('op-clear-today');
  button.dataset.op = 'clear-today';
  const app = {
    operatorSettings: createOperatorSettings(storage), operatorStats: createOperatorStats(storage),
    day: 'today', storageError: '', paused: false,
    events: { on: () => () => {} },
    setPaused(value) { this.paused = value; },
    clearTodayBoard() { clears++; return true; },
  };
  const doc = { getElementById: (id) => id === 'operator' ? panel : nodes.get(id) };
  const operator = createOperatorPanel({
    doc, win: { performance: { now: () => now } }, app, storage, audio: { setSoundMuted() {} },
    setSkin() {}, getSkin: () => 'default', openBoard() {}, now: () => now,
  });
  const click = () => handlers.get('click')({ target: { closest: () => button } });

  operator.open();
  click();
  assert.equal(button.textContent, 'CLICK AGAIN TO CLEAR TODAY');
  now = 6001;
  operator.frame();
  assert.equal(button.textContent, "CLEAR TODAY'S BOARD");
  click();
  assert.equal(clears, 0, 'the first click after expiry only arms confirmation');
  assert.equal(button.textContent, 'CLICK AGAIN TO CLEAR TODAY');
  now = 7000;
  click();
  assert.equal(clears, 1);
  operator.detach();
});

test('operator stats persist session, duration, and abandonment counts', () => {
  const storage = createMemoryStorage();
  const stats = createOperatorStats(storage);
  stats.start('today');
  stats.finish('today', 12, false);
  stats.start('today');
  stats.finish('today', 5, true);
  assert.deepEqual(createOperatorStats(storage).get('today'), { sessions: 2, averageSeconds: 9, abandoned: 1 });
});

test('opening the operator panel pauses app time; completed score persists before initials', () => {
  const { app, storage } = makeApp();
  const panel = {
    hidden: true,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    focus() {},
  };
  const controls = new Map(['op-status', 'op-stats', 'op-benchmark-source', 'op-benchmark-name', 'op-benchmark-timing', 'op-benchmark-read', 'op-benchmark-score', 'op-sound', 'op-qr', 'op-skin', 'op-record', 'op-clear-today']
    .map((id) => [id, { textContent: '', value: '', disabled: false }]));
  const doc = { getElementById: (id) => id === 'operator' ? panel : controls.get(id) };
  const operator = createOperatorPanel({
    doc, win: { performance: { now: () => 0 } }, app, storage, audio: { setSoundMuted() {} },
    setSkin() {}, getSkin: () => 'default', openBoard() {},
  });
  app.startGame({ again: true });
  tickFor(app, 0.3);
  const phaseT = app.session.phaseT;
  operator.open();
  assert.equal(panel.hidden, false);
  assert.equal(app.paused, true);
  tickFor(app, 2);
  assert.equal(app.session.phaseT, phaseT);
  operator.close();
  assert.equal(panel.hidden, true);
  assert.equal(app.paused, false);
  playThrough(app, BOTS.good, 'operator');
  const before = createLeaderboard(storage).all();
  assert.equal(before.length, 1);
  assert.equal(before[0].i, '---');
  const id = before[0].id;
  tickFor(app, CARD_DONE + 0.1);
  for (const letter of 'ABC') app.typeLetter(letter);
  assert.equal(app.submitInitials(), true);
  const after = createLeaderboard(storage).all();
  assert.equal(after.length, 1);
  assert.equal(after[0].id, id);
  assert.equal(after[0].i, 'ABC');
  operator.detach();
});

test('the default run still contains nine reads', () => {
  const { app } = makeApp();
  app.startGame({ again: true });
  assert.equal(app.session.drill.reads.length, 9);
});

test('six-read runs generate six reads and do not compare against nine-read benchmarks', () => {
  const storage = createMemoryStorage();
  createOperatorSettings(storage).update({ readsPerRun: 6 });
  storage.setItem(BENCHMARK_KEY, JSON.stringify({ source: 'real', name: 'ACE', score: 8000, timingMs: 20, readPx: 30, readsPerRun: 9 }));
  const app = new App({ storage, now: () => Date.UTC(2026, 11, 22, 12) });
  app.boot();
  app.startGame({ again: true });
  assert.equal(app.session.drill.reads.length, 6);
  playThrough(app, BOTS.good, 'six');
  assert.equal(app.report.reads.length, 6);
  assert.equal(app.report.benchmark.label, 'PRO BOT');
});
