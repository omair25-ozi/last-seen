// Local leaderboard + crowd clicks, stored in localStorage (or any getItem/setItem store).
// No network: a second window on the same machine reads the same storage.
import { STORAGE_PREFIX } from './config.js';

export const SCORES_KEY = `${STORAGE_PREFIX}scores`;
export const CROWD_KEY = `${STORAGE_PREFIX}crowd`;
export const REV_KEY = `${STORAGE_PREFIX}rev`;

export const MAX_SCORES = 300;
export const MAX_CLICKS_PER_ROUND = 400;
export const MAX_TOTALS = 1000;
export const MAX_SEEDS = 3;

// Simple 3-letter filter. Not exhaustive; enough for a public booth.
export const BLOCKED = new Set([
  'ASS', 'AZZ', 'ARS', 'ANL', 'FUK', 'FUC', 'FCK', 'FKU', 'FKN', 'FAG', 'FGT', 'FAP', 'CUM', 'COK', 'COC',
  'KOK', 'DIK', 'DIC', 'DIX', 'SEX', 'TIT', 'TTS', 'VAG', 'PUS', 'PNS', 'NIG', 'NGR', 'NGA', 'KKK', 'KYS',
  'NAZ', 'WTF', 'HOE', 'HOR', 'WHR', 'JIZ', 'JZZ', 'PIS', 'PSS', 'SHT', 'CNT', 'KNT', 'TWT', 'WNK', 'RAP',
  'RPE', 'XXX', 'SUK', 'NOB', 'SLT', 'BCH', 'JAP', 'SPC', 'SPK', 'WOP', 'NIP', 'GOK', 'CUK',
]);

export function sanitizeInitials(str) {
  return String(str || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
}

export function isAllowedInitials(str) {
  const s = sanitizeInitials(str);
  return s.length === 3 && s === String(str) && !BLOCKED.has(s);
}

// Highest score first; ties go to whoever got there first.
export function sortEntries(entries) {
  return entries.slice().sort((a, b) => b.s - a.s || a.t - b.t);
}

export function topN(entries, { seed = null, n = 10 } = {}) {
  const list = seed ? entries.filter((e) => e.seed === seed) : entries;
  return sortEntries(list).slice(0, n);
}

// Keep the store bounded: best MAX_SCORES overall plus each seed's top 20.
export function pruneEntries(entries) {
  const sorted = sortEntries(entries);
  const keep = new Set(sorted.slice(0, MAX_SCORES));
  const perSeed = new Map();
  for (const e of sorted) {
    const c = perSeed.get(e.seed) || 0;
    if (c < 20) keep.add(e);
    perSeed.set(e.seed, c + 1);
  }
  return sorted.filter((e) => keep.has(e)).slice(0, MAX_SCORES + 60);
}

function readJSON(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    storage.setItem(REV_KEY, String(Date.now()) + ':' + Math.random().toString(36).slice(2, 7));
    return true;
  } catch {
    return false;
  }
}

export function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    clear: () => data.clear(),
    get size() { return data.size; },
    bytes() { let n = 0; for (const [k, v] of data) n += k.length + v.length; return n; },
  };
}

export function createLeaderboard(storage) {
  let cacheRaw = null;
  let cache = [];
  function load() {
    let raw = null;
    try { raw = storage.getItem(SCORES_KEY); } catch { raw = null; }
    if (raw === cacheRaw) return cache;
    cacheRaw = raw;
    const v = readJSON(storage, SCORES_KEY, []);
    cache = Array.isArray(v) ? v.filter((e) => e && typeof e.s === 'number' && typeof e.i === 'string') : [];
    return cache;
  }
  return {
    all: () => load().slice(),
    top: (opts) => topN(load(), opts),
    // 1-based position this score would take on a seed's board.
    positionFor(score, seed) {
      const list = load().filter((e) => !seed || e.seed === seed);
      return list.filter((e) => e.s > score).length + 1;
    },
    add({ initials, score, seed, t = Date.now() }) {
      if (!isAllowedInitials(initials)) return null;
      const entry = { i: initials, s: Math.max(0, Math.round(score)), seed: String(seed), t, id: `${t}-${Math.random().toString(36).slice(2, 8)}` };
      const next = pruneEntries([...load(), entry]);
      writeJSON(storage, SCORES_KEY, next);
      return entry;
    },
    clear() {
      writeJSON(storage, SCORES_KEY, []);
    },
  };
}

// Everyone's clicks per round for the current seed(s): powers the crowd heatmap on the second screen.
export function createCrowd(storage) {
  function load() {
    const v = readJSON(storage, CROWD_KEY, null);
    return v && typeof v === 'object' && v.seeds ? v : { seeds: {} };
  }
  function bucket(data, seed) {
    if (!data.seeds[seed]) data.seeds[seed] = { rounds: [], totals: [], updated: 0 };
    return data.seeds[seed];
  }
  function save(data) {
    const keys = Object.keys(data.seeds).sort((a, b) => data.seeds[b].updated - data.seeds[a].updated);
    for (const k of keys.slice(MAX_SEEDS)) delete data.seeds[k];
    writeJSON(storage, CROWD_KEY, data);
  }
  return {
    get(seed) {
      const b = load().seeds[seed];
      return b ? b : { rounds: [], totals: [], updated: 0 };
    },
    addClick(seed, roundIndex, x, y, points, t = Date.now()) {
      const data = load();
      const b = bucket(data, seed);
      while (b.rounds.length <= roundIndex) b.rounds.push([]);
      const list = b.rounds[roundIndex];
      list.push([Math.round(x), Math.round(y), Math.round(points)]);
      if (list.length > MAX_CLICKS_PER_ROUND) list.splice(0, list.length - MAX_CLICKS_PER_ROUND);
      b.updated = t;
      b.last = { round: roundIndex, x: Math.round(x), y: Math.round(y), t };
      save(data);
    },
    addTotal(seed, total, t = Date.now()) {
      const data = load();
      const b = bucket(data, seed);
      b.totals.push(Math.round(total));
      if (b.totals.length > MAX_TOTALS) b.totals.splice(0, b.totals.length - MAX_TOTALS);
      b.updated = t;
      save(data);
    },
    // Share of today's finished runs that this score beats (0..100), or null if it is the first.
    percentile(seed, total) {
      const b = load().seeds[seed];
      if (!b || b.totals.length < 2) return null;
      const others = b.totals.length - 1; // this run is already stored
      const below = b.totals.filter((s) => s < total).length;
      return Math.round((below / others) * 100);
    },
  };
}
