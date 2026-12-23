// DEBUG MODE changes colours, drawings and title names, and nothing a score depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { useSkin, skinName, skinId, titleName, debugColors } from '../src/skin.js';
import { TITLES } from '../src/results.js';
import { Renderer } from '../src/render.js';
import { SCORES_KEY } from '../src/leaderboard.js';
import { BOTS } from '../src/bots.js';
import { CARD_DONE } from '../src/config.js';
import { makeApp, playThrough, tickFor, fakeCanvas, DT } from './helpers.js';

function run(skin) {
  useSkin(skin);
  const { app, storage } = makeApp({ seed: 'same' });
  const canvas = fakeCanvas();
  const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d'), makeCanvas: fakeCanvas });
  renderer.repaint();
  app.events.on('session', ({ session }) => renderer.attach(session));
  app.startGame();
  playThrough(app, BOTS.good, 'same', { onTick: () => renderer.draw(app, DT) });
  const { report } = app;
  tickFor(app, CARD_DONE + 0.1);
  for (const c of 'BUG') app.typeLetter(c);
  app.submitInitials();
  const rows = JSON.parse(storage.getItem(SCORES_KEY));
  const saved = rows.map(({ id, titleText, ...e }) => e);
  return { report, saved, savedTitle: rows[0].titleText, displayedTitle: titleName(report.title) };
}

test('DEBUG MODE changes only visuals and names: same seed, same clicks, same card, same saved score', () => {
  try {
    const debug = run('debug'), normal = run('default');
    assert.deepEqual({ report: debug.report, saved: debug.saved }, { report: normal.report, saved: normal.saved });
    assert.equal(debug.savedTitle, debug.displayedTitle);
    assert.equal(normal.savedTitle, normal.displayedTitle);
    assert.notEqual(debug.savedTitle, normal.savedTitle, 'CSV retains the title displayed when each score was saved');
  } finally {
    useSkin('default');
  }
});

test('title names follow the skin; unknown skins are the default', () => {
  try {
    assert.deepEqual(Object.keys(TITLES).map(titleName), Object.values(TITLES));
    useSkin('debug');
    const names = Object.keys(TITLES).map(titleName);
    assert.ok(names.includes('BUG CHASER') && new Set(names).size === names.length && names.every((n) => n && !Object.values(TITLES).includes(n)));
    assert.equal(titleName('nope'), '');
    useSkin('nope');
    assert.equal(skinName(), 'default');
    assert.equal(skinId(null), 'default');
  } finally {
    useSkin('default');
  }
});

test('colours: blue turns violet, orange turns pink, greys and alpha stay, and the stylesheet keeps its shape', async () => {
  const hue = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    return ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  };
  assert.ok(hue(debugColors('#00AEEF')) > 270 && hue(debugColors('#00AEEF')) < 300);
  assert.ok(hue(debugColors('#FF7A1A')) > 325);
  assert.deepEqual(['#ffffff', '#101010', 'transparent'].map(debugColors), ['#ffffff', '#101010', 'transparent']);
  assert.match(debugColors('rgba(0, 174, 239, 0.38)'), /^rgba\(\d+,\d+,\d+, 0\.38\)$/);
  const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
  const strip = (s) => s.replace(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi, 'C');
  assert.equal(strip(debugColors(css)), strip(css));
});
