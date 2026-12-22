// v3.1: the words never cover the smoke, the card shows one read, the debug handle is hidden, sound is ready before the click.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calloutSpot, boxClear, PLAY_AREA, DEMO_AREA, TITLE_AREA } from '../src/callout.js';
import { generateReads, smokeTiming, smokeDepth, demoRead, enemyAt, hiddenPath } from '../src/smoke.js';
import { LEVELS } from '../src/levels.js';
import { debugHandle } from '../src/rng.js';
import { attachInput } from '../src/input.js';
import { Replay } from '../src/replay.js';
import { Session } from '../src/session.js';
import { BOTS, playSession } from '../src/bots.js';
import { H } from '../src/config.js';
import { fakeCanvas } from './helpers.js';

// Checked point by point, without the maths the game uses: 1 = the edge of the cloud the player has to search.
function assertOffSmoke(spot, read, name) {
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 10; j++) {
      const x = spot.x + (i / 20 - 0.5) * spot.w, y = spot.y + (j / 10 - 0.5) * spot.h;
      assert.ok(smokeDepth(read.smoke, x, y) > 1, `${name}: SHOOT NOW! covers the smoke`);
    }
  }
}

test('SHOOT NOW! never covers the smoke or the marker, on any level, and stays big and on the screen', () => {
  let below = 0, high = 0;
  for (const [level, cfg] of Object.entries(LEVELS)) {
    const tm = smokeTiming(cfg);
    for (let i = 0; i < 200; i++) {
      for (const r of generateReads(`seed-${i}`, cfg)) {
        const name = `${level} seed-${i} read ${r.index}`;
        const s = calloutSpot(r, tm);
        assert.ok(s && s.size >= 105, name);
        assertOffSmoke(s, r, name);
        assert.ok(s.x - s.w / 2 >= PLAY_AREA.x0 - 1 && s.x + s.w / 2 <= PLAY_AREA.x1 + 1 && s.y - s.h / 2 >= PLAY_AREA.y0 - 1 && s.y + s.h / 2 <= PLAY_AREA.y1 + 1, `${name} is off the screen`);
        const p = enemyAt(r, tm.watch);
        assert.ok(Math.abs(p.x - s.x) > s.w / 2 || Math.abs(p.y - s.y) > s.h / 2, `${name} covers LAST SEEN`);
        if (r.smoke.y < H / 3 + 100) { high++; if (s.y > r.smoke.y) below++; }
      }
    }
  }
  assert.ok(high > 50 && below / high > 0.9, `a cloud at the top has the words below it: ${below} of ${high}`);
});

test('the words also fit in the ghost demo and between title and button', () => {
  const quick = smokeTiming({ beat: 0.55, window: 0.6 }, { spot: 0.3, run: 1, enter: 0.15, reveal: 2 });
  assertOffSmoke(calloutSpot(demoRead(quick), quick, DEMO_AREA), demoRead(quick), 'demo');
  for (let i = 0; i < 6; i++) {
    for (const r of generateReads(`demo-${i}`)) {
      const s = calloutSpot(r, smokeTiming(LEVELS.normal), TITLE_AREA);
      if (s) assertOffSmoke(s, r, `title demo-${i}`); // no room: no words
    }
  }
});

test('the place of the words does not give the decoy or the trick away', () => {
  const tm = smokeTiming(LEVELS.normal);
  for (let i = 0; i < 50; i++) {
    for (const r of generateReads(`fair-${i}`)) {
      // The same run and cloud without the secrets. Braking stays: it starts in the open, where everybody sees it.
      const plain = { ...r, type: r.type === 'slow' ? 'slow' : 'straight', decoy: null, turnAt: 0, ripple: null, angle2: r.angle };
      assert.deepEqual(calloutSpot(plain, tm), calloutSpot(r, tm));
    }
  }
});

test('boxClear: outside, touching and around an ellipse', () => {
  const e = { x: 0, y: 0, a: 100, b: 50, rot: 0 };
  assert.equal(boxClear(e, 0, 80, 40, 40), true);
  assert.equal(boxClear(e, 0, 60, 40, 40), false);
  assert.equal(boxClear(e, 0, 0, 500, 500), false, 'the box holds the whole ellipse');
  assert.equal(boxClear(e, 0, 0, 10, 10), false, 'the ellipse holds the whole box');
  assert.equal(boxClear({ ...e, rot: Math.PI / 2 }, 0, 80, 40, 40), false);
});

test('the card draws one hidden path, the last one, and a dot for each of the others', () => {
  const s = new Session({ seed: 'card' });
  const { reads } = playSession(s, BOTS.good, 'card').report;
  const canvas = fakeCanvas();
  const g = canvas.getContext('2d');
  let line = [];
  const paths = [], dots = [];
  Object.assign(g, { beginPath() { line = []; }, lineTo(x, y) { line.push([x, y]); }, stroke() { if (line.length > 10) paths.push(line[0]); }, arc(x, y) { dots.push(`${x},${y}`); } });
  const replay = new Replay(canvas, fakeCanvas);
  replay.load(reads);
  replay.draw(Infinity);
  const last = reads.at(-1);
  const start = hiddenPath(last.read, last.enterAt, last.truthAt)[0];
  assert.ok(paths.length > 0 && paths.every(([x, y]) => x === start.x && y === start.y));
  for (const r of reads) assert.ok(dots.includes(`${r.tx},${r.ty}`));
});

test('the debug handle is there for ?debug=1 and the bot only', () => {
  for (const q of ['?debug=1', '?autobot', '?autobot=20', '?seed=x&debug=1']) assert.equal(debugHandle(q), true, q);
  for (const q of ['', '?seed=x', '?debug=0', '?debug', '?event=debug', '?screen=board']) assert.equal(debugHandle(q), false, q);
});

test('moving the mouse over the title gets the sound ready; the click starts it', () => {
  const on = {}, calls = [];
  const target = { addEventListener: (t, fn) => { on[t] = fn; }, removeEventListener: (t) => { delete on[t]; } };
  const app = { mode: 'attract', moved: () => calls.push('moved'), pointer: () => calls.push('pointer') };
  const audio = { warm: () => calls.push('warm'), ensure: () => calls.push('ensure') };
  const renderer = { toStage: (x, y) => ({ x, y }) };
  const detach = attachInput({ win: target, doc: target, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) }, renderer, app, audio, ui: {} });
  on.pointermove({ clientX: 1, clientY: 1 });
  on.pointerdown({ button: 0, clientX: 1, clientY: 1, target: {} });
  app.mode = 'play';
  on.pointermove({ clientX: 2, clientY: 2 });
  assert.deepEqual(calls, ['warm', 'ensure', 'pointer', 'moved']);
  detach();
  assert.deepEqual(Object.keys(on), []);
});
