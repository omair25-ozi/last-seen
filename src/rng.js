// Seeded, deterministic random numbers. Same seed -> same sequence on every machine.

export function hashString(str) {
  // xmur3-style string hash -> 32-bit unsigned int
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed) {
  const next = mulberry32(typeof seed === 'number' ? seed >>> 0 : hashString(String(seed)));
  return {
    next,
    range(a, b) { return a + (b - a) * next(); },
    int(a, b) { return a + Math.floor(next() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; },
    gauss(mean = 0, sd = 1) {
      // Box-Muller
      let u = 0;
      while (u === 0) u = next();
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
  };
}

// Local calendar date as YYYY-MM-DD: the TODAY board is keyed by it.
export function dailySeed(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ?seed=abc fixes the challenge: every run is identical and has its own board
// (letters, digits, dash, underscore; max 32 chars). Returns null for a normal day.
export function fixedSeed(search = '') {
  const s = new URLSearchParams(search).get('seed');
  return s && /^[\w-]{1,32}$/.test(s) ? s : null;
}

// The debug handle on window is only there for ?debug=1 and for the bot (?autobot=N), never on a booth screen.
export function debugHandle(search = '') {
  const q = new URLSearchParams(search);
  return q.get('debug') === '1' || q.has('autobot');
}

// ?event=Name puts the name of the event on the card (letters, digits, spaces and . & ' - ; max 28 characters).
export function eventName(search = '', fallback = '') {
  const s = (new URLSearchParams(search).get('event') || '').replace(/[^\p{L}\p{N} .&'-]/gu, '').trim().slice(0, 28);
  return s ? s.toUpperCase() : fallback;
}
