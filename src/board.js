// Second-screen mode (?screen=board): TODAY's NORMAL leaderboard, PRO TOP 3, the latest scouting card and a live status line.
// News from the game window arrives over BroadcastChannel / storage events; polling covers the rest,
// so it works offline and from a local file.
import { createLeaderboard, createDayStats, readJSON, LIVE_KEY } from './leaderboard.js';
import { tierFor } from './ratings.js';
import { roleName } from './skin.js';
import { dailySeed } from './rng.js';
import { DRILL_INFO } from './config.js';
import { BARS, esc, iniText, listRows, miniRows } from './ui.js';
import { LEVELS, levelId } from './levels.js';

const POLL_MS = 1500;
const STALE_MS = 45000;                  // no news for this long: the game window was closed
const FRESH_MS = 45000;                  // how long a new result stays highlighted

export function liveText(live, now) {
  if (!live || now - live.t > STALE_MS || live.mode === 'attract') return { on: false, text: 'NEXT PLAYER: YOU?' };
  if (live.mode === 'play' && DRILL_INFO[live.drill]) return { on: true, text: `NOW PLAYING: ${DRILL_INFO[live.drill].live}` };
  if (live.mode === 'card') return { on: false, text: 'CARD REVEAL' };
  return { on: false, text: 'GET READY' };
}

export function startBoard({ doc, win, storage, sync, seed, now = () => Date.now() }) {
  const $ = (id) => doc.getElementById(id);
  doc.title = 'SCOUTED BOARD';          // start-booth finds the window by this name
  doc.body.dataset.mode = 'board';
  $('board').hidden = false;
  $('view').hidden = true;
  const lb = createLeaderboard(storage);
  const stats = createDayStats(storage);
  const st = { day: null, html: '', live: null, pending: null }; // pending: a card whose player is still typing initials

  function setHTML(node, html) {         // touch the DOM only when something changed
    if (node.__html !== html) {
      node.__html = html;
      node.innerHTML = html;
    }
  }

  function refresh() {
    const t = now();
    st.day = seed || dailySeed(new Date(t));
    const latest = lb.latest(st.day);
    const fresh = latest && t - latest.t < FRESH_MS ? latest.id : null;
    setHTML($('b-day'), listRows(lb.top({ seed: st.day, n: 10 }), 10, fresh, 'fresh'));
    setHTML($('b-protop'), miniRows(lb.top({ seed: st.day, level: 'pro', n: 3 })));
    $('b-title').textContent = seed ? `CHALLENGE: ${seed}` : 'TODAY: NORMAL';
    if (st.pending && t - st.pending.at > STALE_MS) st.pending = null;
    const card = st.pending || latest;
    setHTML($('b-card'), card ? `
      <div class="m-top"><div class="m-ini${card.i ? '' : ' blank'}">${card.i ? esc(card.i) : `${iniText()}<small>TYPE YOUR INITIALS</small>`}</div><div class="m-ovr">${Number(card.o) || 0}</div></div>
      <div class="m-role">${roleName(card.r)}</div><div class="m-tier">${tierFor(Number(card.o) || 0)} <em class="badge ${levelId(card.l)}">${LEVELS[levelId(card.l)].name}</em></div>
      ${BARS.map(([, name], i) => {
        const v = Array.isArray(card.g) ? Number(card.g[i]) || 0 : 0;
        return `<div class="m-bar"><span>${name}</span><div class="track"><div class="fill" style="width:${v}%"></div></div><b>${v}</b></div>`;
      }).join('')}` : '<div class="m-none">NO CARDS YET TODAY</div>');
    const d = stats.get(st.day);
    $('b-players').textContent = String(d.players);
    $('b-ms').textContent = d.reactionMs === null ? '-' : String(d.reactionMs);
    renderLive();
  }

  function renderLive() {
    const { on, text } = liveText(st.live, now());
    $('b-live').textContent = text;
    $('b-live').classList.toggle('on', on);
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
    } else if (msg.type === 'card') st.pending = msg.data ? { ...msg.data, at: now() } : null;
    else if (msg.type === 'score') st.pending = null;
    refresh();
  });
  const id = win.setInterval(poll, POLL_MS);
  poll();
  win.__scoutedBoard = { state: st, refresh: poll };
  return function stop() {
    win.clearInterval(id);
    off();
  };
}
