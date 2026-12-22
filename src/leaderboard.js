// Local leaderboard, today's booth stats and the pro benchmark, stored in localStorage (or any
// getItem/setItem store). No network: a second window on the same machine reads the same storage.
import { STORAGE_PREFIX, DEFAULT_BENCHMARK } from './config.js';
import { LEVEL_IDS, levelId } from './levels.js';

export const SCORES_KEY = `${STORAGE_PREFIX}scores`;
export const STATS_KEY = `${STORAGE_PREFIX}stats`;
export const BENCHMARK_KEY = `${STORAGE_PREFIX}benchmark`;
export const LIVE_KEY = `${STORAGE_PREFIX}live`;
export const REV_KEY = `${STORAGE_PREFIX}rev`;

export const MAX_SCORES = 300;
export const MAX_RANKS = 1000;
export const MAX_SEEDS = 3;
const KEEP_DAYS = 4;                    // 4 days x 3 levels x 20, plus 3 x 20 all-time, fits in MAX_SCORES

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

// Highest OVR first, then total raw points, then whoever got there first.
export function sortEntries(entries) {
  return entries.slice().sort((a, b) => b.o - a.o || b.p - a.p || a.t - b.t);
}

// One board per difficulty level; leave seed out for ALL-TIME.
export function topN(entries, { seed = null, level = 'normal', n = 10 } = {}) {
  return sortEntries(entries.filter((e) => levelId(e.l) === level && (!seed || e.seed === seed))).slice(0, n);
}

// Keep the store bounded: every board's top 20 (all-time, and for the latest few days), then the best of
// the rest up to MAX_SCORES. So a quiet EASY board is never pushed out by a busy NORMAL one.
export function pruneEntries(entries) {
  const sorted = sortEntries(entries);
  const lastDay = new Map();
  for (const e of sorted) lastDay.set(e.seed, Math.max(lastDay.get(e.seed) ?? 0, e.t));
  const days = new Set([...lastDay].sort((a, b) => b[1] - a[1]).slice(0, KEEP_DAYS).map(([d]) => d));
  const keep = new Set();
  const counts = new Map();
  const first20 = (key, e) => {
    const c = counts.get(key) || 0;
    counts.set(key, c + 1);
    if (c < 20) keep.add(e);
  };
  for (const e of sorted) {
    first20(levelId(e.l), e);
    if (days.has(e.seed)) first20(`${levelId(e.l)}|${e.seed}`, e);
  }
  for (const e of sorted) {
    if (keep.size >= MAX_SCORES) break;
    keep.add(e);
  }
  return sorted.filter((e) => keep.has(e));
}

export function readJSON(storage, key, fallback) {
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

// Entry: l level, i initials, o OVR, p raw points, r role key, g [aim, sense, discipline], seed = the day, t time.
const validEntry = (e) => e && typeof e.i === 'string' && Number.isFinite(e.o) && Number.isFinite(e.p) && Number.isFinite(e.t);

export function createLeaderboard(storage) {
  let cacheRaw = null;
  let cache = [];
  function load() {
    let raw = null;
    try { raw = storage.getItem(SCORES_KEY); } catch { raw = null; }
    if (raw === cacheRaw) return cache;
    cacheRaw = raw;
    const v = readJSON(storage, SCORES_KEY, []);
    cache = Array.isArray(v) ? v.filter(validEntry) : [];
    return cache;
  }
  return {
    all: () => load().slice(),
    top: (opts) => topN(load(), opts),
    latest(seed) {
      return load().reduce((a, e) => (e.seed === seed && (!a || e.t >= a.t) ? e : a), null);
    },
    add({ initials, ovr, points, role, ratings, seed, level = 'normal', t = Date.now() }) {
      if (!isAllowedInitials(initials)) return null;
      const entry = {
        l: levelId(level), i: initials, o: ovr, p: Math.max(0, Math.round(points)), r: role,
        g: [ratings.aim, ratings.sense, ratings.discipline],
        seed: String(seed), t, id: `${t}-${Math.random().toString(36).slice(2, 8)}`,
      };
      writeJSON(storage, SCORES_KEY, pruneEntries([...load(), entry]));
      return entry;
    },
    clear() {
      writeJSON(storage, SCORES_KEY, []);
    },
  };
}

// Small per-day totals for the second screen: players, average reaction, and every saved result as one
// number per level, so "you are #N of M" stays right even after the leaderboard itself has been pruned.
const rankKey = (ovr, points) => ovr * 1e5 + Math.min(99999, Math.max(0, Math.round(points)));

// Fills in missing parts. Days written before levels existed hold one plain list: that was NORMAL.
function fixDay(d) {
  const out = { players: 0, msSum: 0, msN: 0, updated: 0, ...d };
  const old = Array.isArray(out.ranks) ? { normal: out.ranks } : out.ranks && typeof out.ranks === 'object' ? out.ranks : {};
  const saved = out.saved && typeof out.saved === 'object' ? out.saved : { normal: Number(out.saved) || 0 };
  out.ranks = {};
  out.saved = {};
  for (const l of LEVEL_IDS) {
    out.ranks[l] = Array.isArray(old[l]) ? old[l] : [];
    out.saved[l] = Math.max(Number(saved[l]) || 0, out.ranks[l].length);
  }
  return out;
}

export function createDayStats(storage) {
  function load() {
    const v = readJSON(storage, STATS_KEY, null);
    return v && typeof v === 'object' && v.days && typeof v.days === 'object' ? v : { days: {} };
  }
  function change(day, t, fn) {
    const data = load();
    const d = fixDay(data.days[day]);
    const out = fn(d);
    d.updated = t;
    data.days[day] = d;
    const keys = Object.keys(data.days).sort((a, b) => data.days[b].updated - data.days[a].updated);
    for (const k of keys.slice(MAX_SEEDS)) delete data.days[k];
    writeJSON(storage, STATS_KEY, data);
    return out;
  }
  return {
    get(day) {
      const d = fixDay(load().days[day]);
      return { players: d.players, saved: LEVEL_IDS.reduce((a, l) => a + d.saved[l], 0), reactionMs: d.msN ? Math.round(d.msSum / d.msN) : null };
    },
    addPlayer(day, reactionMs, t = Date.now()) {
      change(day, t, (d) => {
        d.players++;
        if (Number.isFinite(reactionMs)) { d.msSum += reactionMs; d.msN++; }
      });
    },
    // Records a saved result and returns { position, total } on today's board for that level.
    addSaved(day, level, ovr, points, t = Date.now()) {
      return change(day, t, (d) => {
        const key = rankKey(ovr, points);
        const ranks = d.ranks[level];
        const position = ranks.filter((k) => k >= key).length + 1; // equal results: the earlier one stays ahead
        ranks.push(key);
        if (ranks.length > MAX_RANKS) ranks.splice(0, ranks.length - MAX_RANKS);
        d.saved[level]++;
        return { position, total: d.saved[level] };
      });
    },
  };
}

// The pro row on the card. Booth staff will be able to set a real one in a later task.
export function readBenchmark(storage) {
  const v = readJSON(storage, BENCHMARK_KEY, null);
  if (v && typeof v.label === 'string' && Number.isInteger(v.ovr) && v.ovr >= 0 && v.ovr <= 99) return { label: v.label.slice(0, 40), ovr: v.ovr };
  return { ...DEFAULT_BENCHMARK };
}
