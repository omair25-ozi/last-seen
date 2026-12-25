// v3.1, v3.1.1 and v3.3: the big words never cover the smoke or the truth (nine and six reads), nothing on the title screen stands on the footage, the card shows one read, the debug handle is hidden, sound is ready before the click.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calloutSpot, resultSpot, boxClear, PLAY_AREA, DEMO_AREA } from '../src/callout.js';
import { generateReads, smokeTiming, smokeDepth, demoRead, enemyAt, decoyAt, hiddenPath, bandFor, GRACE, LABELS } from '../src/smoke.js';
import { LEVELS } from '../src/levels.js';
import { attachInput } from '../src/input.js';
import { Replay, replayMark } from '../src/replay.js';
import { Session } from '../src/session.js';
import { BOTS, playSession } from '../src/bots.js';
import { H } from '../src/config.js';
import { VIEW } from '../src/render.js';
import { createRng, debugHandle } from '../src/rng.js';
import { fakeCanvas } from './helpers.js';

// Checked point by point, without the maths the game uses: 1 = the edge of the cloud the player has to search.
function assertOffSmoke(spot, read, name) {
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 10; j++) {
      const x = spot.x + (i / 20 - 0.5) * spot.w, y = spot.y + (j / 10 - 0.5) * spot.h;
      assert.ok(smokeDepth(read.smoke, x, y) > 1, `${name}: a word covers the smoke`);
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

// All the space a word uses, on its way up too, against the points it must leave free. air: px around each point.
const covers = (box, p, air = 0) => Math.abs(p.x - box.x) < box.w / 2 + air && Math.abs(p.y - box.y) < box.h / 2 + air;
const onScreen = (b, a = PLAY_AREA) => b.x - b.w / 2 >= a.x0 - 1 && b.x + b.w / 2 <= a.x1 + 1 && b.y - b.h / 2 >= a.y0 - 1 && b.y + b.h / 2 <= a.y1 + 1;

// The truth, straight from the game logic: the enemy, the hidden run every 10 ms, and the shot.
function assertOffTruth(box, read, tm, truthAt, shot, name) {
  assert.ok(!covers(box, enemyAt(read, truthAt), 60), `${name} covers the enemy`);
  for (let t = tm.watch; t <= truthAt; t += 0.01) assert.ok(!covers(box, enemyAt(read, t)), `${name} covers the hidden path`);
  for (const p of hiddenPath(read, tm.watch, truthAt)) assert.ok(!covers(box, p, 8), `${name} covers the dotted line`);
  if (shot) assert.ok(!covers(box, shot, 18), `${name} covers the shot`);
}

test('TOO EARLY, BAITED and TOO LATE never cover the smoke, the enemy or the decoy, over 5,400 reads', () => {
  const seen = { early: 0, bait: 0, late: 0 };
  let small = 0;
  for (const [level, cfg] of Object.entries(LEVELS)) {
    const tm = smokeTiming(cfg);
    for (let i = 0; i < 200; i++) {
      const rng = createRng(`words-${i}`);
      for (const r of generateReads(`seed-${i}`, cfg)) {
        const shots = [{ band: 'early', rt: rng.range(tm.spot, r.decoy ? r.decoy.at : tm.now - GRACE) }, { band: 'late', rt: tm.late }];
        if (r.decoy) shots.push({ band: 'bait', rt: rng.range(r.decoy.at, tm.now - GRACE) });
        for (const { band, rt } of shots) {
          const name = `${level} seed-${i} read ${r.index} ${LABELS[band]}`;
          const truthAt = band === 'late' ? tm.late : tm.now;
          const e = enemyAt(r, truthAt);
          const s = resultSpot({ band, label: LABELS[band], x: 900, y: 500, tx: e.x, ty: e.y, error: null }, r, tm, { rt, truthAt });
          assert.ok(s && s.size >= 80 && onScreen(s.box), name);
          if (s.size < 100) small++;
          assertOffSmoke(s.box, r, name);
          assertOffTruth(s.box, r, tm, truthAt, null, name);   // it can still be there when the smoke is gone
          for (let t = rt; t < tm.watch; t += 0.02) assert.ok(!covers(s.box, enemyAt(r, t), 50), `${name} covers the running enemy`);
          for (let t = rt; band === 'bait' && t <= r.decoy.end; t += 0.02) assert.ok(!covers(s.box, decoyAt(r, t), 50), `${name} covers the decoy`);
          seen[band]++;
        }
      }
    }
  }
  assert.deepEqual(seen, { early: 5400, bait: 1200, late: 5400 });
  assert.ok(small < 120, `${small} of 12,000 words are under 100 px`);
});

test('HEADSHOT, HIT, CLOSE, MISS, the points and the streak never cover the truth, over 5,400 reads', () => {
  const seen = { head: 0, hit: 0, close: 0, miss: 0 };
  for (const [level, cfg] of Object.entries(LEVELS)) {
    const tm = smokeTiming(cfg);
    for (let i = 0; i < 200; i++) {
      const rng = createRng(`words-${i}`);
      for (const r of generateReads(`seed-${i}`, cfg)) {
        const error = [[0, 29], [31, 59], [61, 119], [121, 700]][r.index % 4].map(Number);
        const off = rng.range(...error), way = rng.range(0, 6.28), truthAt = rng.range(tm.now, tm.late);
        const e = enemyAt(r, truthAt);
        const shot = { x: e.x + Math.cos(way) * off, y: e.y + Math.sin(way) * off };
        const band = bandFor(off);
        const name = `${level} seed-${i} read ${r.index} ${LABELS[band]}`;
        const s = resultSpot({ band, label: LABELS[band], ...shot, tx: e.x, ty: e.y, error: off, streak: 4 }, r, tm, { truthAt, points: true });
        assert.ok(s && s.size === (band === 'head' ? 150 : 120) && s.points && s.streak, `${name}: always at full size`);
        for (const [what, box] of [[LABELS[band], s.box], ['the streak', s.streak.box]]) {
          assert.ok(onScreen(box), `${name}: ${what} is off the screen`);
          assertOffTruth(box, r, tm, truthAt, shot, `${name}: ${what}`);
        }
        const a = s.box, b = s.streak.box;
        assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2, `${name}: the words cover each other`);
        seen[band]++;
      }
    }
  }
  assert.ok(Object.values(seen).every((n) => n >= 1200), JSON.stringify(seen));
});

test('six-read runs place every word by the same rules, over 3,600 reads', () => {
  let n = 0;
  for (const [level, cfg] of Object.entries(LEVELS)) {
    const tm = smokeTiming(cfg);
    for (let i = 0; i < 200; i++) {
      const reads = generateReads(`six-${i}`, cfg, 6);
      assert.equal(reads.length, 6);
      for (const r of reads) {
        const name = `${level} six-${i} read ${r.index}`;
        const shoot = calloutSpot(r, tm);
        assert.ok(shoot, name);
        assertOffSmoke(shoot, r, name);
        const off = [0, 45, 90, 200][r.index % 4], truthAt = tm.now + 0.04, e = enemyAt(r, truthAt), band = bandFor(off);
        const shot = { x: e.x + (e.x > 960 ? -off : off), y: e.y };
        const s = resultSpot({ band, label: LABELS[band], ...shot, tx: e.x, ty: e.y, error: off, streak: 4 }, r, tm, { truthAt, points: true });
        assert.ok(s && s.points && s.streak && onScreen(s.box) && onScreen(s.streak.box), name);
        assertOffTruth(s.box, r, tm, truthAt, shot, name);
        assertOffTruth(s.streak.box, r, tm, truthAt, shot, `${name}: the streak`);
        const end = enemyAt(r, tm.late);
        const words = [['late', tm.late], ['early', tm.spot + 0.1], ...(r.decoy ? [['bait', r.decoy.at + 0.05]] : [])];
        for (const [b, rt] of words) {
          const w = resultSpot({ band: b, label: LABELS[b], x: 900, y: 500, tx: end.x, ty: end.y, error: null }, r, tm, { rt, truthAt: tm.late });
          assert.ok(w && onScreen(w.box), `${name} ${b}`);
          assertOffSmoke(w.box, r, `${name} ${b}`);
        }
        n++;
      }
    }
  }
  assert.equal(n, 3600);
});

test('the words also fit in the ghost demo, above WATCH', () => {
  const quick = smokeTiming({ beat: 0.55, window: 0.6 }, { spot: 0.3, run: 1, enter: 0.15, reveal: 2 });
  const read = demoRead(quick), truthAt = quick.now + 0.04, e = enemyAt(read, truthAt);
  assertOffSmoke(calloutSpot(read, quick, DEMO_AREA), read, 'demo');
  const s = resultSpot({ band: 'head', label: 'HEADSHOT', x: e.x, y: e.y, tx: e.x, ty: e.y, error: 0 }, read, quick, { truthAt, area: DEMO_AREA });
  assert.ok(onScreen(s.box, DEMO_AREA));
  assertOffTruth(s.box, read, quick, truthAt, e, 'demo HEADSHOT');
});

test('title screen: no text or button stands on the window with the footage, or on another one', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const px = (rule, prop) => {
    const body = css.slice(css.indexOf(`\n${rule} {`)).split('}')[0];
    const m = body.match(new RegExp(`[ ;{]${prop}: (\\d+)px`));
    assert.ok(m, `${rule} ${prop}`);
    return Number(m[1]);
  };
  const box = (rule, h) => ({ x0: px(rule, 'left'), y0: px(rule, 'top'), x1: px(rule, 'left') + px(rule, 'width'), y1: px(rule, 'top') + h });
  const cta = box('.cta', Math.ceil(2 * 128 * 0.92 + 30)), grow = 0.015;  // it pulses by 3 %
  const dx = (cta.x1 - cta.x0) * grow, dy = (cta.y1 - cta.y0) * grow;
  const boxes = {
    title: { x0: 0, x1: 1920, y0: 36, y1: 272 },
    tagline: { x0: 0, x1: 1920, y0: px('.tagline', 'top'), y1: px('.tagline', 'top') + 90 },
    window: { x0: VIEW.x - 4, x1: VIEW.x + VIEW.w + 4, y0: VIEW.y - 4, y1: VIEW.y + VIEW.h + 4 },
    cta: { x0: cta.x0 - dx, x1: cta.x1 + dx, y0: cta.y0 - dy, y1: cta.y1 + dy },
    levels: box('.levels', px('.levels button', 'height')),
    protop: box('.protop', px('.protop', 'height')),
    ticker: { x0: 0, x1: 1920, y0: px('.ticker', 'top'), y1: px('.ticker', 'top') + px('.ticker', 'height') },
  };
  const names = Object.keys(boxes);
  for (const a of names) {
    const p = boxes[a];
    assert.ok(p.x0 >= 0 && p.x1 <= 1920 && p.y0 >= 0 && p.y1 <= 1080, `${a} is cut`);
    for (const b of names.slice(names.indexOf(a) + 1)) {
      const q = boxes[b];
      assert.ok(p.x1 <= q.x0 || q.x1 <= p.x0 || p.y1 <= q.y0 || q.y1 <= p.y0, `${a} and ${b} overlap`);
    }
  }
});

test('result card: the title and the score are the two biggest things on the screen', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const card = css.slice(css.indexOf('/* ---------- result card'), css.indexOf('/* ---------- second screen'));
  const sizes = [...card.matchAll(/^([^{}\n]+) \{[^}]*?font-size: (\d+)px/gm)].map(([, rule, size]) => [rule, Number(size)]).sort((a, b) => b[1] - a[1]);
  assert.deepEqual(sizes.slice(0, 2).map(([rule]) => rule).sort(), ['.c-score b', '.c-title']);
  assert.ok(sizes[1][1] >= 1.25 * sizes[2][1], `${sizes[2]} is nearly as big`);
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

test('every replay result has its own mark shape, independent of colour', () => {
  const bands = ['head', 'hit', 'close', 'miss', 'late', 'early', 'bait'];
  const signature = (band) => {
    const calls = [];
    const g = {
      beginPath: () => calls.push('begin'),
      arc: (x, y, r) => calls.push(`arc:${x},${y},${r}`),
      moveTo: (x, y) => calls.push(`move:${x},${y}`),
      lineTo: (x, y) => calls.push(`line:${x},${y}`),
      closePath: () => calls.push('close'),
      setLineDash: (dash) => calls.push(`dash:${dash.join(',')}`),
      stroke() {}, fill() {},
    };
    replayMark(g, 50, 50, band, 1);
    return calls.join('|');
  };
  const marks = bands.map(signature);
  assert.equal(new Set(marks).size, bands.length);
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
  const detach = attachInput({ win: target, doc: target, renderer, app, audio, ui: {} });
  on.pointermove({ clientX: 1, clientY: 1 });
  on.pointerdown({ button: 0, pointerType: 'touch', clientX: 1, clientY: 1, target: {} });
  app.mode = 'play';
  on.pointermove({ clientX: 2, clientY: 2 });
  assert.deepEqual(calls, ['warm', 'ensure', 'pointer', 'moved']);
  detach();
  assert.deepEqual(Object.keys(on), []);
});

test('Space and Enter shoot only at an aimed point and leave focused controls and initials alone', () => {
  const listeners = {}, shots = [];
  const target = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: (type) => { delete listeners[type]; },
  };
  const entry = { closed: true };
  let submitted = 0;
  const left = [];
  const app = {
    mode: 'play', paused: false, entry,
    toAttract: () => left.push('run'), skipInitials: () => left.push('letters'), nextPlayer: () => left.push('card'),
    moved() {}, pointer: (x, y) => shots.push([x, y]),
    submitInitials() { submitted++; }, typeLetter() {}, backspace() {},
  };
  const renderer = { pointer: null, toStage: (x, y) => ({ x, y }) };
  const detach = attachInput({
    win: target, doc: target, at: (x, y) => [x - 4, y - 6],
    renderer, app, audio: { ensure() {}, warm() {}, musicMuted: false, setMusicMuted() {} }, ui: {},
  });
  const key = (keyName, code, targetElement = { closest: () => null }, repeat = false) => {
    let prevented = false;
    listeners.keydown({ key: keyName, code, target: targetElement, repeat, preventDefault: () => { prevented = true; } });
    return prevented;
  };

  key(' ', 'Space');
  assert.deepEqual(shots, [], 'no shot until the mouse has aimed');
  listeners.pointermove({ clientX: 104, clientY: 206 });
  assert.equal(key(' ', 'Space', undefined, true), true, 'held Space is consumed without firing again');
  assert.deepEqual(shots, [], 'key repeat does not shoot');
  assert.equal(key(' ', 'Space'), true);
  assert.equal(key('Enter', 'Enter'), true);
  assert.deepEqual(shots, [[100, 200], [100, 200]]);
  assert.equal(key(' ', 'Space', { closest: () => ({ tagName: 'BUTTON' }) }), false);
  assert.equal(shots.length, 2, 'focused buttons keep their native activation');

  app.mode = 'card';
  entry.closed = false;
  assert.equal(key('Enter', 'Enter'), true);
  assert.equal(submitted, 1, 'Enter saves initials instead of shooting');
  assert.equal(shots.length, 2);
  key('Escape', 'Escape');
  entry.closed = true;
  key('Escape', 'Escape');
  app.mode = 'play';
  key('Escape', 'Escape');
  assert.deepEqual(left, ['letters', 'card', 'run'], 'Esc goes one step back');
  detach();
});

test('title and operator controls keep native Tab focus and visible focus rings with labeled numeric fields', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const buttons = [...html.matchAll(/<button\b([^>]*)>/g)].map(([, attrs]) => attrs);
  assert.ok(buttons.length > 0);
  assert.ok(buttons.every((attrs) => /\btype="button"/.test(attrs) && !/\btabindex="-1"/.test(attrs)));
  for (const id of ['op-benchmark-timing', 'op-benchmark-read', 'op-benchmark-score']) {
    assert.match(html, new RegExp(`<input id="${id}"[^>]*aria-label="[^"]+"`));
  }
  assert.match(css, /button:focus-visible[^}]*outline:/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /#view[^}]*touch-action: none/);
});
