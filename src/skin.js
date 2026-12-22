// Skins change colours, drawings and title names. Rules, scores and the leaderboard never look at them.
//   default   the normal look
//   debug     DEBUG MODE: purple, pink and orange; the enemy is a bug, the smoke is code
import { STORAGE_PREFIX } from './config.js';
import { TITLES } from './results.js';

export const SKIN_KEY = `${STORAGE_PREFIX}skin`;
export const SKIN_NAMES = ['default', 'debug'];
const DEBUG_TITLES = {
  trigger: 'FORCE PUSHER', cold: 'STILL COMPILING', reader: 'LOG READER', metronome: 'CRON JOB',
  bloomer: 'SLOW BOOT', patient: 'CODE REVIEWER', chaser: 'BUG CHASER',
};

let current = 'default';
export const skinName = () => current;
export const skinId = (name) => (SKIN_NAMES.includes(name) ? name : 'default');
export function useSkin(name) {
  current = skinId(name);
  return current;
}
export const titleName = (id) => (current === 'debug' ? DEBUG_TITLES : TITLES)[id] || '';

// ---------- colours: every blue moves to violet and every orange to pink-orange, brightness unchanged ----------
function moveHue(h) {
  if (h >= 165 && h <= 255) return 265 + (222 - h) * 0.8;                      // navy -> violet, sky -> magenta
  if (h >= 14 && h <= 45) return (338 + Math.max(-2, Math.min(8, h - 25)) * 6.25) % 360; // orange -> pink, amber stays warm
  return h;
}

function moveRgb(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 6) return [r, g, b];           // greys, black and white
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = moveHue((h * 60 + 360) % 360);
  const f = (n) => {                     // same max and min, new hue
    const k = (n + h / 60) % 6;
    return Math.round(max - d * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return [f(5), f(3), f(1)];
}

const COLOR = /#[0-9a-f]{6}\b|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(,[^)]*)?\)/gi;
// Works on one colour or on a whole stylesheet.
export function debugColors(text) {
  return text.replace(COLOR, (m, r, g, b, a) => {
    if (m[0] !== '#') return `${a ? 'rgba' : 'rgb'}(${moveRgb(+r, +g, +b).join(',')}${a || ''})`;
    const n = parseInt(m.slice(1), 16);
    return `#${moveRgb((n >> 16) & 255, (n >> 8) & 255, n & 255).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  });
}

// Makes a 2D context recolour everything that is painted on it while the debug skin is on.
const cache = new Map();
function mapped(v) {
  if (current !== 'debug' || typeof v !== 'string') return v;
  let c = cache.get(v);
  if (!c) {
    if (cache.size > 500) cache.clear(); // colours with a changing alpha cannot pile up
    cache.set(v, (c = debugColors(v)));
  }
  return c;
}
const patched = new WeakSet();
export function skinContext(ctx) {
  if (patched.has(ctx)) return ctx;
  patched.add(ctx);
  for (const prop of ['fillStyle', 'strokeStyle']) {
    let proto = Object.getPrototypeOf(ctx);
    while (proto && !Object.getOwnPropertyDescriptor(proto, prop)) proto = Object.getPrototypeOf(proto);
    if (!proto) return ctx;              // not a real canvas (tests)
    const own = Object.getOwnPropertyDescriptor(proto, prop);
    Object.defineProperty(ctx, prop, { configurable: true, get() { return own.get.call(ctx); }, set(v) { own.set.call(ctx, mapped(v)); } });
  }
  for (const name of ['createLinearGradient', 'createRadialGradient']) {
    const make = ctx[name];
    ctx[name] = (...a) => {
      const g = make.apply(ctx, a);
      const add = g.addColorStop;
      g.addColorStop = (at, color) => add.call(g, at, mapped(color));
      return g;
    };
  }
  return ctx;
}

// A canvas factory whose canvases are all recoloured that way.
export const skinCanvases = (makeCanvas) => () => {
  const c = makeCanvas();
  const get = c.getContext;
  c.getContext = (...a) => skinContext(get.apply(c, a));
  return c;
};

// The page's stylesheet, recoloured into one extra <style>.
export function skinPage(doc) {
  doc.body.dataset.skin = current;
  let style = doc.getElementById('skin-css');
  if (current !== 'debug') { if (style) style.remove(); return; }
  if (style) return;
  const css = [...doc.styleSheets].flatMap((s) => [...s.cssRules]).map((r) => r.cssText).join('\n');
  style = doc.createElement('style');
  style.id = 'skin-css';
  style.textContent = debugColors(css);
  doc.head.appendChild(style);
}
