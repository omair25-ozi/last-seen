// SOAK: 500 full bot sessions in a row through the booth state machine (attract -> play -> card ->
// initials -> attract) with the real renderer drawing into a fake canvas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Renderer, MAX_FX } from '../src/render.js';
import { BOTS } from '../src/bots.js';
import { SCORES_KEY, MAX_SCORES } from '../src/leaderboard.js';
import { CARD_DONE } from '../src/config.js';
import { LEVEL_IDS } from '../src/levels.js';
import { makeApp, playThrough, tickFor, fakeCanvas } from './helpers.js';

const SESSIONS = 500;
const DT = 1 / 60;
v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');
const heapMB = () => { gc(); return process.memoryUsage().heapUsed / 1e6; };

test(`soak: ${SESSIONS} sessions back to back, no leaks, no exceptions`, (t) => {
  const real = [globalThis.setTimeout, globalThis.setInterval];
  let timers = 0;
  globalThis.setTimeout = (...a) => { timers++; return real[0](...a); };
  globalThis.setInterval = (...a) => { timers++; return real[1](...a); };
  let clock = new Date(2026, 11, 22, 9).getTime();
  const { app, storage } = makeApp({ now: () => (clock += 1000) });
  const canvas = fakeCanvas();
  const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d'), makeCanvas: fakeCanvas });
  renderer.resize(1920, 1080, 1);
  app.events.on('session', ({ session }) => renderer.attach(session));
  const listeners = app.events.count();
  const names = Object.keys(BOTS);
  let frames = 0, maxFx = 0, saved = 0, sessionListeners = 0;
  const draw = () => {
    if (frames++ % 4 === 0) renderer.draw(app, DT * 4);
    maxFx = Math.max(maxFx, renderer.fx.length);
  };
  const t0 = performance.now();
  let heap0 = 0, heapMid = 0, bytes400 = 0;
  try {
    for (let i = 0; i < SESSIONS; i++) {
      if (i === 20) heap0 = heapMB();      // after warm-up
      if (i === SESSIONS / 2) heapMid = heapMB();
      if (i === 400) bytes400 = storage.bytes();
      for (let k = 0; k < 20; k++) { app.tick(DT); draw(); }
      assert.equal(app.mode, 'attract');
      if (i % 3) app.startGame({ level: LEVEL_IDS[Math.floor(i / 3) % 3] }); else app.pointer(960, 540);
      const s = app.session;
      assert.deepEqual([s.points, s.wave, app.report, app.entry.letters, app.demo], [0, 1, null, '', null], 'clean start');
      if (!sessionListeners) sessionListeners = s.events.count();
      assert.equal(s.events.count(), sessionListeners);
      playThrough(app, BOTS[names[i % 4]], `soak-${i}`, { onTick: draw });
      assert.equal(app.mode, 'card', `session ${i}`);
      tickFor(app, CARD_DONE + 0.1, 0.05);
      if (i % 5 === 4) app.skipInitials();
      else { for (const c of 'BOT') app.typeLetter(c); assert.ok(app.submitInitials()); saved++; }
      draw();
      tickFor(app, app.idleLimit + 0.2, 0.05);
      assert.equal(app.mode, 'attract');
      assert.equal(s.events.count(), 0, 'finished session released');
      assert.equal(app.events.count(), listeners);
    }
  } finally {
    [globalThis.setTimeout, globalThis.setInterval] = real;
  }
  const heap1 = heapMB();
  const rows = JSON.parse(storage.getItem(SCORES_KEY)).length;
  t.diagnostic(`${SESSIONS} sessions, ${(frames / 60 / 3600).toFixed(1)} h of play in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  t.diagnostic(`heap after GC: ${heap0.toFixed(1)} MB start, ${heapMid.toFixed(1)} MB at ${SESSIONS / 2}, ${heap1.toFixed(1)} MB end`);
  t.diagnostic(`storage ${(bytes400 / 1024).toFixed(1)} KB at 400, ${(storage.bytes() / 1024).toFixed(1)} KB at end; ${rows} rows; max effects ${maxFx}/${MAX_FX}; timers ${timers}`);
  assert.equal(timers, 0, 'no setTimeout/setInterval in game logic');
  assert.ok(heap1 - heap0 < 3, `heap grew ${(heap1 - heap0).toFixed(1)} MB`);
  assert.ok(maxFx <= MAX_FX);
  assert.ok(rows <= MAX_SCORES);
  assert.ok(storage.bytes() < 100 * 1024, 'far below the ~5 MB localStorage quota');
  assert.equal(app.stats.get(app.day).saved, saved);
});
