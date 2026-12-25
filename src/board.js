// Second-screen mode (?screen=board): TODAY's leaderboard (NORMAL, or the level that is being played), PRO TOP 3, the latest result card, a live status line
// and a banner when somebody takes first place.
// News from the game window arrives over BroadcastChannel / storage events; polling covers the rest,
// so it works offline and from a local file.
import { createLeaderboard, createDayStats, readJSON, LIVE_KEY, SCORES_KEY } from './leaderboard.js';
import { num, timingText, readText } from './results.js';
import { titleName } from './skin.js';
import { dailySeed } from './rng.js';
import { esc, iniText, listRows, miniRows } from './ui.js';
import { LEVELS, levelId } from './levels.js';
import { duelLink } from './duel.js';
import { qrSVG } from './qr.js';
import { takeHomeOn } from './operator.js';

const POLL_MS = 1500;
const STALE_MS = 45000;                  // no news for this long: the game window was closed
const FRESH_MS = 45000;                  // how long a new result stays highlighted
const BANNER_MS = 9000;
const EARLY_MS = 5000;                   // how long a name from a message stands in for the stored one

export function liveText(live, now) {
  if (!live || now - live.t > STALE_MS || live.mode === 'attract' || live.done) return { on: false, text: 'NEXT PLAYER: YOU?' };
  if (live.mode === 'play' && [1, 2, 3].includes(live.wave)) return { on: true, text: live.finale ? `${live.reads === 6 ? 'LAST CLOUD' : 'CLOUD 9'}: DOUBLE POINTS` : `NOW PLAYING: WAVE ${live.wave}` };
  if (live.mode === 'card') return { on: false, text: 'CARD REVEAL' };
  return { on: false, text: 'GET READY' };
}

// The run that is being played right now climbs the list as one more row, so the people in the line can follow it.
// On the card it keeps its place until a name is saved or skipped.
export function withLive(entries, live, now, { day, level = 'normal', reads = 9, n = 10 } = {}) {
  const on = live && (live.mode === 'play' || (live.mode === 'card' && !live.done)) && live.points > 0 && live.level === level && (live.reads || 9) === reads && live.seed === day && now - live.t <= STALE_MS;
  if (!on) return entries;
  const at = entries.filter((e) => e.s >= live.points).length;
  return [...entries.slice(0, at), { id: 'live', i: 'NOW', s: live.points, note: live.shown ? 'TYPING NAME' : 'PLAYING' }, ...entries.slice(at)].slice(0, n);
}

// A result that is still a secret: the player has not seen it on the card yet. (A row that is newer than the last news
// of a run belongs to the card that is about to open.)
export function isSecret(entry, live, now) {
  if (!entry.anonymous || !live || now - live.t > STALE_MS) return false;
  return live.run === entry.id ? !live.shown : live.mode === 'play' && entry.t >= live.t;
}

// Who has just taken first place? before and after map a level to its leader (or null). Only a better score that
// comes in while the board is watching counts, so opening the board, a new day or a skipped name never sets it off.
export function newLeader(before, after) {
  if (!before) return null;
  const level = Object.keys(after).find((l) => after[l] && (!before[l] || (after[l].id !== before[l].id && after[l].s > before[l].s)));
  return level ? { level, entry: after[level] } : null;
}

// A saved name arrives as a message, but the storage of the other window can be up to a second behind it. Until it has caught up,
// the scores are read with this row in place. row(): the row of the message or null.
export function withEarly(storage, row) {
  return {
    setItem: (k, v) => storage.setItem(k, v),
    removeItem: (k) => storage.removeItem(k),
    getItem(k) {
      const raw = storage.getItem(k);
      const e = k === SCORES_KEY ? row() : null;
      if (!e) return raw;
      try {
        const rows = JSON.parse(raw || '[]');
        const stored = rows.find((r) => r.id === e.id);
        return stored && !stored.anonymous ? raw : JSON.stringify([...rows.filter((r) => r.id !== e.id), e]);
      } catch { return raw; }
    },
  };
}

export function startBoard({ doc, win, storage, sync, seed, now = () => Date.now(), homeUrl = '', debug = false }) {
  const $ = (id) => doc.getElementById(id);
  doc.title = 'LAST SEEN BOARD';          // start-booth finds the window by this name
  doc.body.dataset.mode = 'board';
  $('board').hidden = false;
  $('view').hidden = true;
  let early = null;                      // the row of the last SAVE message
  const lb = createLeaderboard(withEarly(storage, () => (early && now() - early.at < EARLY_MS ? early.row : null)));
  const stats = createDayStats(storage);
  let code = { link: '', svg: '' };      // the QR code of the latest run, made once
  const st = { day: null, reads: 9, html: '', live: null, pending: null, leaders: null, banner: null }; // pending: a card whose player is still typing initials

  function setHTML(node, html) {         // touch the DOM only when something changed
    if (node.__html !== html) {
      node.__html = html;
      node.innerHTML = html;
    }
  }

  function refresh() {
    const t = now();
    const day = seed || dailySeed(new Date(t));
    if (day !== st.day) st.leaders = null;
    st.day = day;
    const reads = st.live && st.live.reads === 6 ? 6 : 9;     // the boards of the run length the booth plays now
    if (reads !== st.reads) st.leaders = null;
    st.reads = reads;
    const live = st.live && t - st.live.t <= STALE_MS && st.live.mode !== 'attract' ? st.live : null; // somebody is at the game
    const typing = live && live.mode === 'card' && live.shown && !live.done ? live.run : null; // this run has no name yet
    const leaders = Object.fromEntries(['normal', 'pro', 'easy'].map((level) => [level, lb.top({ seed: day, level, reads, n: 1, also: typing })[0] || null]));
    const leader = newLeader(st.leaders, leaders);
    if (leader && leader.entry.s > 0 && t - leader.entry.t < FRESH_MS) st.banner = { ...leader, ask: !!leader.entry.anonymous, until: t + BANNER_MS };
    st.leaders = leaders;
    renderBanner(t, leaders, live);
    const latest = lb.latest(st.day, (e) => isSecret(e, st.live, t));
    const fresh = latest && t - latest.t < FRESH_MS ? latest.id : null;
    const level = live ? levelId(live.level) : 'normal';      // the list follows the level that is being played
    setHTML($('b-day'), listRows(withLive(lb.top({ seed: st.day, level, reads, n: 10 }), live, t, { day: st.day, level, reads }), 10, fresh, 'fresh'));
    setHTML($('b-protop'), miniRows(lb.top({ seed: st.day, level: 'pro', reads, n: 3 })));
    const name = LEVELS[level].name;
    $('b-title').textContent = `${seed ? `CHALLENGE: ${seed}${level === 'normal' ? '' : ` · ${name}`}` : `TODAY: ${name}`}${reads === 6 ? ' · 6 READS' : ''}`;
    if (st.pending && t - st.pending.at > STALE_MS) st.pending = null;
    const card = st.pending || latest;
    const whole = (v) => (Number.isFinite(v) ? Math.round(v) : null);
    setHTML($('b-card'), card ? `
      <div class="m-top"><div class="m-ini${card.i ? '' : ' blank'}">${card.i ? esc(card.i) : `${iniText()}<small>TYPE YOUR INITIALS</small>`}</div><div class="m-score">${num(Number(card.s) || 0)}</div></div>
      <div class="m-title">${titleName(card.r)} <em class="badge ${levelId(card.l)}">${LEVELS[levelId(card.l)].name}</em></div>
      ${takeHome(card) || `<div class="m-row"><span>TIMING</span><b>${timingText(whole(card.m))}</b></div>
      <div class="m-row"><span>READ</span><b>${readText(whole(card.d))}</b></div>
      ${card.b ? `<div class="m-row bait"><span>BAITED</span><b>${whole(card.b)}</b></div>` : ''}`}` : '<div class="m-none">NO RUNS YET TODAY</div>');
    const d = stats.get(st.day);
    $('b-players').textContent = String(d.players);
    $('b-px').textContent = d.readPx === null ? '-' : String(d.readPx);
    renderLive();
  }

  // A run with a name can be scanned here while the next fan already plays.
  function takeHome(card) {
    const link = !seed && takeHomeOn(storage) ? duelLink(card, homeUrl) : ''; // never the clouds of a fixed challenge
    if (link !== code.link) code = { link, svg: link && qrSVG(link, `QR code: play the clouds of ${card.i}`) };
    return code.svg && `<div class="m-home">${code.svg}<div><b>TAKE IT HOME</b><span>SCAN IT. SAME CLOUDS ON YOUR PHONE. WHO BEATS ${esc(card.i)}?</span></div></div>`;
  }

  // The banner asks for the initials, then shows them for a while. It goes at once when its player skips or walks away,
  // when staff clear the board and when the next run has its first points: it must not cover the list then.
  function renderBanner(t, leaders, live) {
    const b = st.banner;
    if (b) {
      const now1 = leaders[b.level];
      if (b.ask && now1 && now1.id === b.entry.id && !now1.anonymous) Object.assign(b, { ask: false, until: t + BANNER_MS });
      const next = live && live.mode === 'play' && live.points > 0;
      if (!now1 || now1.id !== b.entry.id || next || (!b.ask && t >= b.until)) st.banner = null;
      else b.entry = now1;
    }
    const { level, entry: e, ask } = st.banner || {};
    const banner = $('b-banner');
    setHTML(banner, e ? `<b>NEW #1</b><span${ask ? ' class="ask">ENTER YOUR INITIALS' : `>${esc(e.i)}`}</span>${ask ? '' : `<i>${num(e.s)}</i>`}<em class="badge ${level}">${LEVELS[level].name}</em>` : '');
    banner.hidden = !e;
  }

  function renderLive() {
    const { on, text } = liveText(st.live, now());
    const live = $('b-live');
    live.textContent = text;
    live.classList.toggle('on', on);
  }

  function poll() {
    const stored = readJSON(storage, LIVE_KEY, null);
    if (stored && Number.isFinite(stored.t) && (!st.live || stored.t >= st.live.t)) st.live = stored;
    refresh();
  }

  const off = sync.on((msg) => {
    if (msg.type === 'live' && msg.data) {
      st.live = msg.data;
      if (msg.data.mode !== 'card') st.pending = null;
    } else if (msg.type === 'card') {
      st.pending = msg.data && !msg.data.skipped ? { ...msg.data, at: now() } : null;
    }
    else if (msg.type === 'score') {
      st.pending = null;
      early = msg.data?.entry ? { row: msg.data.entry, at: now() } : null;
    }
    refresh();
  });
  const id = win.setInterval(poll, POLL_MS);
  poll();
  if (debug) win.__lastSeenBoard = { state: st, refresh: poll };
  return function stop() {
    win.clearInterval(id);
    off();
  };
}
