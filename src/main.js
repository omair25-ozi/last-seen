// Browser entry point. Wires storage, sync, audio, the app state machine, renderer and UI.
import { resolveSeed } from './rng.js';
import { App } from './app.js';
import { Renderer } from './render.js';
import { createAudio } from './audio.js';
import { createSync } from './sync.js';
import { createMemoryStorage } from './leaderboard.js';
import { attachInput } from './input.js';
import { createUI, loadSettings } from './ui.js';
import { startBoard } from './board.js';

function safeStorage(win) {
  try {
    const s = win.localStorage;
    const k = '__lastseen_test__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return createMemoryStorage();
  }
}

function boot(win, doc) {
  const params = new URLSearchParams(win.location.search);
  const seed = resolveSeed(win.location.search);
  const storage = safeStorage(win);
  const sync = createSync({ storage, win });

  if (params.get('screen') === 'board') {
    const stop = startBoard({ doc, win, storage, sync, seed });
    win.addEventListener('pagehide', () => { stop(); sync.close(); });
    return;
  }

  const canvas = doc.getElementById('view');
  const ctx = canvas.getContext('2d');
  const audio = createAudio();
  const settings = loadSettings(storage, win);
  const app = new App({ seed, storage, sync, audio });
  const renderer = new Renderer({ canvas, ctx, makeCanvas: () => doc.createElement('canvas') });
  const ui = createUI({ doc, win, app, audio, renderer, storage, settings });
  const detachInput = attachInput({ win, canvas, renderer, app, audio, ui });

  function layout() {
    const w = win.innerWidth;
    const h = win.innerHeight;
    const hud = Math.round(Math.max(56, Math.min(104, h * 0.085)));
    const pad = Math.round(Math.max(6, Math.min(16, w * 0.008)));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    doc.documentElement.style.setProperty('--hud-h', `${hud}px`);
    renderer.resize(w, h, Math.min(2, win.devicePixelRatio || 1), { x: pad, y: hud, w: w - pad * 2, h: h - hud - pad });
  }
  win.addEventListener('resize', layout);
  layout();

  let last = performance.now();
  let raf = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    app.tick(dt);
    renderer.draw(app, dt, now / 1000);
    ui.frame(dt);
    raf = win.requestAnimationFrame(frame);
  }
  raf = win.requestAnimationFrame(frame);

  win.addEventListener('pagehide', () => {
    win.cancelAnimationFrame(raf);
    detachInput();
    ui.detach();
    app.dispose();
    audio.dispose();
    sync.close();
  });

  // Read-only handle for debugging and automated play-checks.
  // step(seconds) advances the game by hand (useful when the tab is in the background).
  win.__lastSeen = {
    app, renderer, audio, ui,
    step(seconds, dt = 1 / 60) {
      for (let t = 0; t < seconds; t += dt) {
        app.tick(dt);
        renderer.draw(app, dt, performance.now() / 1000 + t);
        ui.frame(dt);
      }
    },
  };
}

boot(window, document);
