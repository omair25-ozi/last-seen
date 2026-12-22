// Shared test helpers.
import { App } from '../src/app.js';
import { Bot } from '../src/bots.js';
import { createMemoryStorage } from '../src/leaderboard.js';

export const DT = 1 / 60;
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// Advance anything with update(dt) until cond() is true.
export function runUntil(thing, cond, { dt = DT, max = 120 } = {}) {
  for (let t = 0; t < max; t += dt) {
    if (cond()) return;
    thing.update(dt);
  }
  if (!cond()) throw new Error('condition never became true');
}

export function makeApp(opts = {}) {
  const storage = opts.storage || createMemoryStorage();
  const app = new App({ storage, now: () => Date.UTC(2026, 11, 22, 12), ...opts });
  app.boot();
  return { app, storage };
}

export function tickFor(app, seconds, dt = DT) {
  for (let t = 0; t < seconds; t += dt) app.tick(dt);
}

// Play the running session through the app, the way a fan does (clicks go through app.pointer).
export function playThrough(app, skill, seed, { dt = DT, onTick = null } = {}) {
  const bot = new Bot(app.session, skill, seed, (x, y) => app.pointer(x, y));
  const waves = [];
  for (let n = 0; app.mode === 'play'; n++) {
    if (n > 20000) throw new Error('session did not finish');
    app.tick(dt);
    if (app.mode === 'play') {
      if (app.session.phase === 'drill' && waves.at(-1) !== app.session.wave) waves.push(app.session.wave);
      bot.act();
    }
    if (onTick) onTick();
  }
  return waves;
}

export function fakeCanvas() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const store = { createRadialGradient: () => grad, createLinearGradient: () => grad };
  const ctx = new Proxy(store, {
    get(t, p) { return p in t ? t[p] : noop; },
    set(t, p, v) { t[p] = v; return true; },
  });
  ctx.measureText = () => ({ width: 100 });
  return { width: 1, height: 1, getContext: () => ctx };
}
