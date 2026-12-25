// Local leaderboard, today's booth stats and an optional pro benchmark, stored in localStorage (or any
// getItem/setItem store). No network: a second window on the same machine reads the same storage.
import { STORAGE_PREFIX } from './config.js';
import { LEVEL_IDS, levelId } from './levels.js';

export const SCORES_KEY = `${STORAGE_PREFIX}scores`;
export const STATS_KEY = `${STORAGE_PREFIX}stats`;
export const BENCHMARK_KEY = `${STORAGE_PREFIX}benchmark`;
export const LIVE_KEY = `${STORAGE_PREFIX}live`;
export const REV_KEY = `${STORAGE_PREFIX}rev`;
export const SAMPLE_BENCHMARK_LABEL = 'SAMPLE PRO (placeholder)';

export const MAX_SCORES = 300;
export const MAX_RANKS = 1000;
export const MAX_SEEDS = 3;
const KEEP_DAYS = 4;                    // 4 days x 6 boards x 10, plus 6 x 10 all-time, fits in MAX_SCORES
const KEEP_ROWS = 10;                   // a board never shows more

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

// Highest score first, then whoever got there first.
export function sortEntries(entries) {
  return entries.slice().sort((a, b) => b.s - a.s || a.t - b.t);
}

// Reads per run: entries saved before the quick runs existed have no n and count as nine.
const readsOf = (e) => (e.n === 6 ? 6 : 9);
// The name of a board: one per difficulty level and per length of a run, so a quick run never meets a full one.
const boardKey = (level, reads) => `${levelId(level)}${reads === 6 ? 6 : ''}`;
const BOARD_KEYS = LEVEL_IDS.flatMap((l) => [boardKey(l, 9), boardKey(l, 6)]);

// One of these boards; leave seed out for ALL-TIME. Only runs with a name stand on a board, so every place, rank and
// name to beat agrees with what people see. also: the id of a run that is listed although nobody has typed a name yet.
export function topN(entries, { seed = null, level = 'normal', reads = 9, n = 10, also = null } = {}) {
  return sortEntries(entries.filter((e) => (!e.anonymous || e.id === also) && levelId(e.l) === level && readsOf(e) === reads && (!seed || e.seed === seed))).slice(0, n);
}

// Keep the store bounded: every board's top 10 (all-time, and for the latest few days), then the best of
// the rest up to MAX_SCORES. So a quiet EASY board is never pushed out by a busy NORMAL one.
// newest: the run that has just ended. It stays, or its player could not type a name any more.
export function pruneEntries(entries, newest = null) {
  const sorted = sortEntries(entries);
  const lastDay = new Map();
  for (const e of sorted) lastDay.set(e.seed, Math.max(lastDay.get(e.seed) ?? 0, e.t));
  const days = new Set([...lastDay].sort((a, b) => b[1] - a[1]).slice(0, KEEP_DAYS).map(([d]) => d));
  const keep = new Set(newest ? [newest] : []);
  const counts = new Map();
  const firstRows = (key, e) => {
    const c = counts.get(key) || 0;
    counts.set(key, c + 1);
    if (c < KEEP_ROWS) keep.add(e);
  };
  for (const e of sorted) {
    if (e.anonymous) continue;           // it stands on no board
    const board = boardKey(e.l, readsOf(e));
    firstRows(board, e);
    if (days.has(e.seed)) firstRows(`${board}|${e.seed}`, e);
  }
  for (const e of sorted) {
    if (keep.size >= MAX_SCORES) break;
    keep.add(e);
  }
  return sorted.filter((e) => keep.has(e));
}

export function readJSON(storage, key, fallback, onStorageError = null) {
  let raw;
  try {
    raw = storage.getItem(key);
    if (!raw) return fallback;
  } catch {
    return fallback;
  }
  try {
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    const time = Date.now();
    for (let n = 0; n < 100; n++) {
      const backup = `${STORAGE_PREFIX}corrupt-${time}${n ? `-${n}` : ''}`;
      try { if (storage.getItem(backup) !== null) continue; } catch { /* try writing a backup anyway */ }
      try {
        storage.setItem(backup, raw);
        storage.removeItem(key);
      } catch (error) {
        reportWriteError(onStorageError, backup, error);
      }
      break;
    }
    return fallback;
  }
}

function reportWriteError(onStorageError, key, error) {
  if (onStorageError) onStorageError({ key, error });
}

function writeJSON(storage, key, value, onStorageError = null) {
  try {
    storage.setItem(key, JSON.stringify(value));
    try { storage.setItem(REV_KEY, String(Date.now()) + ':' + Math.random().toString(36).slice(2, 7)); } catch { /* revision is only a sync hint */ }
    return true;
  } catch (error) {
    reportWriteError(onStorageError, key, error);
    return false;
  }
}

function quotaError(error) {
  return error && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22 || error.code === 1014);
}

// The storage is full: which row is missed least? The lowest score of an earlier day, then of today. The best run of every
// board and the run that has just ended go last.
function leastMissed(rows) {
  const newest = rows.reduce((a, e) => (e.t >= a.t ? e : a));
  const best = new Map();
  for (const e of sortEntries(rows)) if (!e.anonymous && !best.has(boardKey(e.l, readsOf(e)))) best.set(boardKey(e.l, readsOf(e)), e);
  const top = new Set(best.values());
  const rest = rows.filter((e) => e !== newest);
  const free = rest.filter((e) => !top.has(e));
  const pool = [free.filter((e) => e.seed !== newest.seed), free, rest, rows].find((p) => p.length);
  return pool.reduce((a, e) => (e.s < a.s || (e.s === a.s && e.t < a.t) ? e : a));
}

function saveScores(storage, entries, onStorageError) {
  const kept = entries.slice();
  while (true) {
    try {
      storage.setItem(SCORES_KEY, JSON.stringify(kept));
      try { storage.setItem(REV_KEY, String(Date.now()) + ':' + Math.random().toString(36).slice(2, 7)); } catch { /* revision is only a sync hint */ }
      return { ok: true, entries: kept };
    } catch (error) {
      if (quotaError(error) && kept.length) {
        kept.splice(kept.indexOf(leastMissed(kept)), 1);
        continue;
      }
      reportWriteError(onStorageError, SCORES_KEY, error);
      return { ok: false, entries };
    }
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
    keys() { return [...data.keys()]; },
  };
}

// Entry: l level, i initials, s score, r title key, m average ms off the beat (minus = early), d average px off,
// b times baited, n reads in the run (left out for nine), seed = the day, k = the seed of this run (for the take-home link), t time. m and d are null for a player without a shot or without a shot on time.
const validEntry = (e) => e && typeof e.i === 'string' && Number.isFinite(e.s) && Number.isFinite(e.t);

export function createLeaderboard(storage, { onStorageError = null } = {}) {
  let cacheRaw = null;
  let cache = [];
  function load() {
    let raw = null;
    try { raw = storage.getItem(SCORES_KEY); } catch { raw = null; }
    if (raw === cacheRaw) return cache;
    cacheRaw = raw;
    const v = readJSON(storage, SCORES_KEY, [], onStorageError);
    cache = Array.isArray(v) ? v.filter(validEntry) : [];
    return cache;
  }
  function persist(entries) {
    let before = null;
    try { before = storage.getItem(SCORES_KEY); } catch { /* keep the in-memory rows */ }
    const saved = saveScores(storage, entries, onStorageError);
    cache = saved.entries;
    if (saved.ok) {
      try { cacheRaw = storage.getItem(SCORES_KEY); } catch { cacheRaw = null; }
    } else cacheRaw = before;
    return saved.ok;
  }
  return {
    all: () => load().slice(),
    top: (opts) => topN(load(), opts),
    // The newest run of a day. held(entry): leave this one out for now.
    latest(seed, held = () => false) {
      return load().reduce((a, e) => (e.seed === seed && (!a || e.t >= a.t) && !held(e) ? e : a), null);
    },
    add({ initials, anonymous = false, score, title, titleText = '', timingMs = null, readPx = null, baited = 0, reads = 9, seed, run = '', level = 'normal', t = Date.now() }) {
      if (!anonymous && !isAllowedInitials(initials)) return null;
      const entry = {
        l: levelId(level), i: anonymous ? '---' : initials, anonymous: !!anonymous, s: Math.max(0, Math.round(score)), r: title,
        ...(titleText ? { titleText: String(titleText) } : {}), m: timingMs, d: readPx, b: baited, ...(reads === 6 ? { n: 6 } : {}),
        seed: String(seed), ...(run ? { k: String(run) } : {}), t, id: `${t}-${Math.random().toString(36).slice(2, 8)}`,
      };
      persist(pruneEntries([...load(), entry], entry));
      return entry;
    },
    updateInitials(id, initials) {
      if (!isAllowedInitials(initials)) return null;
      const entries = load().map((entry) => entry.id === id ? { ...entry, i: initials, anonymous: false } : entry);
      const updated = entries.find((entry) => entry.id === id);
      if (!updated) return null;
      persist(entries);
      return updated;
    },
    clearToday(seed) {
      return persist(load().filter((entry) => entry.seed !== String(seed)));
    },
    clear() {
      return persist([]);
    },
  };
}

// Small per-day totals for the second screen: players, average px off, and every saved score per board,
// so "you are #N of M" stays right even after the leaderboard itself has been pruned.

// Fills in missing or broken parts.
function fixDay(d) {
  const out = { players: 0, pxSum: 0, pxN: 0, updated: 0, ...d };
  const old = out.ranks && typeof out.ranks === 'object' ? out.ranks : {};
  const saved = out.saved && typeof out.saved === 'object' ? out.saved : {};
  out.ranks = {};
  out.saved = {};
  for (const l of BOARD_KEYS) {
    out.ranks[l] = Array.isArray(old[l]) ? old[l] : [];
    out.saved[l] = Math.max(Number(saved[l]) || 0, out.ranks[l].length);
  }
  return out;
}

export function createDayStats(storage, { onStorageError = null } = {}) {
  function load() {
    const v = readJSON(storage, STATS_KEY, null, onStorageError);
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
    writeJSON(storage, STATS_KEY, data, onStorageError);
    return out;
  }
  return {
    get(day) {
      const d = fixDay(load().days[day]);
      return { players: d.players, saved: BOARD_KEYS.reduce((a, l) => a + d.saved[l], 0), readPx: d.pxN ? Math.round(d.pxSum / d.pxN) : null };
    },
    addPlayer(day, readPx, t = Date.now()) {
      change(day, t, (d) => {
        d.players++;
        if (Number.isFinite(readPx)) { d.pxSum += readPx; d.pxN++; }
      });
    },
    // Staff cleared today's board: places are counted from the start again. Players and the average stay.
    clearRanks(day, t = Date.now()) {
      change(day, t, (d) => { for (const key of BOARD_KEYS) { d.ranks[key] = []; d.saved[key] = 0; } });
    },
    // Records a saved result and returns { position, total } on today's board for that level and run length.
    addSaved(day, level, score, t = Date.now(), reads = 9) {
      return change(day, t, (d) => {
        const key = boardKey(level, reads);
        const ranks = d.ranks[key];
        const position = ranks.filter((k) => k >= score).length + 1; // equal results: the earlier one stays ahead
        ranks.push(score);
        if (ranks.length > MAX_RANKS) ranks.splice(0, ranks.length - MAX_RANKS);
        d.saved[key]++;
        return { position, total: d.saved[key] };
      });
    },
  };
}

// A real pro's result, once booth staff have stored one: { label, timingMs, readPx, score }. Without it (null) the
// card shows the PRO BOT, which plays the same reads.
export function readBenchmark(storage, onStorageError = null) {
  const v = readJSON(storage, BENCHMARK_KEY, null, onStorageError);
  const source = v && v.source === 'sample' ? 'sample' : 'real';
  const name = String(v && (v.name || v.label) || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const ok = v && Number.isInteger(v.score) && v.score >= 0 && [v.timingMs, v.readPx].every((n) => n === null || Number.isInteger(n));
  if (!ok || (source === 'real' && name.length !== 3)) return null;
  const readsPerRun = v.readsPerRun === 6 ? 6 : 9;
  return { source, name, label: source === 'sample' ? SAMPLE_BENCHMARK_LABEL : name, score: v.score, timingMs: v.timingMs, readPx: v.readPx, readsPerRun };
}
