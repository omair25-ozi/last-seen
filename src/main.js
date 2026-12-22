// Browser entry point. Wires storage, sync, audio, the app state machine, renderer and UI.
import { App } from './app.js';
import { Renderer } from './render.js';
import { createAudio } from './audio.js';
import { createSync } from './sync.js';
import { createMemoryStorage } from './leaderboard.js';
import { attachInput } from './input.js';
import { createUI } from './ui.js';
import { startBoard } from './board.js';
import { fixedSeed } from './rng.js';
import { W, H, STORAGE_PREFIX } from './config.js';

function safeStorage(win) {
  try {
    const s = win.localStorage;
    const k = `${STORAGE_PREFIX}test`;
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return createMemoryStorage();
  }
}

function boot(win, doc) {
  const seed = fixedSeed(win.location.search);
  const storage = safeStorage(win);
  const sync = createSync({ storage, win });
  const stage = doc.getElementById('stage');
  const fitStage = () => {
    const k = Math.min(win.innerWidth / W, win.innerHeight / H);
    stage.style.transform = `translate(${(win.innerWidth - W * k) / 2}px, ${(win.innerHeight - H * k) / 2}px) scale(${k})`;
  };

  if (new URLSearchParams(win.location.search).get('screen') === 'board') {
    fitStage();
    win.addEventListener('resize', fitStage);
    const stop = startBoard({ doc, win, storage, sync, seed });
    win.addEventListener('pagehide', () => { stop(); sync.close(); });
    return;
  }

  const canvas = doc.getElementById('view');
  const audio = createAudio();
  const app = new App({ seed, storage, sync, audio });
  const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d', { alpha: false }), makeCanvas: () => doc.createElement('canvas') });
  renderer.reduced = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ui = createUI({ doc, win, app, audio, reduced: renderer.reduced });
  app.events.on('session', ({ session }) => renderer.attach(session));
  const detachInput = attachInput({ win, doc, canvas, renderer, app, audio, ui });

  function layout() {
    canvas.style.width = `${win.innerWidth}px`;
    canvas.style.height = `${win.innerHeight}px`;
    renderer.resize(win.innerWidth, win.innerHeight, Math.min(2, win.devicePixelRatio || 1));
    fitStage();
  }
  win.addEventListener('resize', layout);
  layout();
  app.boot();

  function step(dt) {
    app.tick(dt);
    renderer.draw(app, dt);
    ui.frame(dt);
    audio.update();
  }
  let last = performance.now();
  let raf = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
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

  // Debug handle for automated play-checks (to be removed before the final submission).
  // step(seconds) advances the game by hand, for example when the tab is in the background.
  win.__scouted = {
    app, renderer, audio, ui,
    step(seconds, dt = 1 / 60) { for (let t = 0; t < seconds; t += dt) step(dt); },
  };
}

boot(window, document);
