// Second-screen mode (?screen=board): live leaderboard + crowd heatmap of today's clicks.
// Updates from the game window arrive over BroadcastChannel / storage events, with a polling
// fallback, so it works offline and from a local file.
import { generateRounds } from './rounds.js';
import { createLeaderboard, createCrowd, REV_KEY } from './leaderboard.js';
import { Renderer } from './render.js';
import { BODY, ROUND_COUNT } from './config.js';
import { dist } from './geom.js';

const CYCLE_S = 8;
const PIN_S = 12;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function startBoard({ doc, win, storage, sync, seed: defaultSeed }) {
  const $ = (id) => doc.getElementById(id);
  doc.body.dataset.mode = 'board';
  $('board').hidden = false;
  for (const id of ['attract', 'results', 'hud', 'banner', 'corner']) {
    const n = $(id);
    if (n) n.hidden = true;
  }
  $('view').hidden = true;

  const canvas = $('crowd');
  const ctx = canvas.getContext('2d');
  const renderer = new Renderer({ canvas, ctx, makeCanvas: () => doc.createElement('canvas') });
  const heat = doc.createElement('canvas');
  const lb = createLeaderboard(storage);
  const crowd = createCrowd(storage);

  const st = {
    seed: defaultSeed,
    rounds: generateRounds(defaultSeed),
    round: 0,
    highlight: null,
    pinnedUntil: 0,
    nextCycle: 0,
    rev: null,
    heatKey: '',
    live: null,
    liveAt: 0,
    clicks: [],
  };

  function setSeed(seed) {
    if (!seed || seed === st.seed) return;
    st.seed = seed;
    st.rounds = generateRounds(seed);
    st.heatKey = '';
  }

  function renderList(ol, entries) {
    const newest = entries.reduce((a, e) => (!a || e.t > a.t ? e : a), null);
    const fresh = newest && Date.now() - newest.t < 60000 ? newest : null;
    const rows = [];
    for (let i = 0; i < 10; i++) {
      const e = entries[i];
      if (e) rows.push(`<li class="${e === fresh ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="ini">${esc(e.i)}</span><span class="pts">${fmt(e.s)}</span></li>`);
      else rows.push('<li class="empty"><span class="pos">' + (i + 1) + '</span><span class="ini">---</span><span class="pts">—</span></li>');
    }
    ol.innerHTML = rows.join('');
  }

  function refreshLists() {
    renderList($('board-day'), lb.top({ seed: st.seed, n: 10 }));
    renderList($('board-all'), lb.top({ n: 10 }));
    const isDate = /^\d{4}-\d{2}-\d{2}$/.test(st.seed);
    $('board-day-h').textContent = isDate ? 'TODAY' : `SEED ${st.seed}`;
    $('board-sub').textContent = isDate ? `DAILY CHALLENGE · ${st.seed}` : `CUSTOM SEED · ${st.seed}`;
  }

  function roundsWithClicks() {
    const data = crowd.get(st.seed);
    const out = [];
    for (let i = 0; i < ROUND_COUNT; i++) if (data.rounds[i] && data.rounds[i].length) out.push(i);
    return out;
  }

  function refreshCrowd() {
    const data = crowd.get(st.seed);
    st.clicks = (data.rounds[st.round] || []).slice();
    const r = st.rounds[st.round];
    $('crowd-title').textContent = `ROUND ${st.round + 1} · ${r.title}`;
    const n = st.clicks.length;
    const games = data.totals.length;
    if (!n) {
      $('crowd-stats').innerHTML = '<span>No clicks yet for this round. Play a game!</span>';
    } else {
      const misses = st.clicks.map((c) => dist({ x: c[0], y: c[1] }, r.target) / BODY).sort((a, b) => a - b);
      const median = misses[Math.floor(misses.length / 2)];
      const good = Math.round((misses.filter((m) => m <= 3).length / n) * 100);
      $('crowd-stats').innerHTML = `<span><b>${n}</b> click${n === 1 ? '' : 's'}</span><span><b>${median.toFixed(1)}</b> median miss (bodies)</span><span><b>${good}%</b> within 3 bodies</span><span><b>${games}</b> run${games === 1 ? '' : 's'} today</span>`;
    }
  }

  function refreshAll() {
    refreshLists();
    refreshCrowd();
  }

  function cycle() {
    const list = roundsWithClicks();
    if (!list.length) st.round = (st.round + 1) % ROUND_COUNT;
    else {
      const next = list.find((i) => i > st.round);
      st.round = next !== undefined ? next : list[0];
    }
    st.highlight = null;
    refreshCrowd();
  }

  function onMessage(msg) {
    const d = msg.data || {};
    if (d.seed) setSeed(d.seed);
    if (msg.type === 'click') {
      st.round = d.round;
      st.highlight = { x: d.x, y: d.y };
      st.pinnedUntil = performance.now() / 1000 + PIN_S;
      refreshAll();
    } else if (msg.type === 'score' || msg.type === 'over') {
      refreshAll();
    } else if (msg.type === 'live') {
      st.live = d;
      st.liveAt = performance.now() / 1000;
      renderLive();
    }
  }

  function renderLive() {
    const d = st.live;
    const stale = !d || performance.now() / 1000 - st.liveAt > 45;
    let text = 'WAITING FOR PLAYERS';
    if (!stale && d.mode === 'play' && d.round !== null) text = `NOW PLAYING · ROUND ${d.round + 1}/${ROUND_COUNT} · ${fmt(d.total)}`;
    else if (!stale && d.mode === 'results') text = `RUN FINISHED · ${fmt(d.total)}`;
    $('board-live').textContent = text;
    $('board-live').classList.toggle('on', !stale && d.mode === 'play');
  }

  function resize() {
    const wrap = canvas.parentElement;
    const w = Math.max(200, wrap.clientWidth);
    const h = Math.max(150, wrap.clientHeight);
    const dpr = Math.min(2, win.devicePixelRatio || 1);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    renderer.resize(w, h, dpr, { x: 0, y: 0, w, h });
    st.heatKey = '';
  }

  function paintHeat() {
    const key = `${st.seed}|${st.round}|${st.clicks.length}|${canvas.width}x${canvas.height}`;
    if (key === st.heatKey) return;
    st.heatKey = key;
    heat.width = canvas.width;
    heat.height = canvas.height;
    const h = heat.getContext('2d');
    h.setTransform(1, 0, 0, 1, 0, 0);
    h.clearRect(0, 0, heat.width, heat.height);
    renderer.mapSpace(h, false);
    renderer.paintHeat(h, st.clicks);
  }

  let raf = 0;
  function render(nowMs) {
    const now = nowMs / 1000;
    if (now > st.pinnedUntil && now > st.nextCycle) {
      if (st.nextCycle) cycle();
      st.nextCycle = now + CYCLE_S;
    }
    paintHeat();
    renderer.drawCrowd(st.rounds[st.round], st.clicks, { time: now, highlight: st.highlight, heat });
  }
  function frame(nowMs) {
    render(nowMs);
    raf = win.requestAnimationFrame(frame);
  }
  win.__lastSeenBoard = { state: st, renderer, render: () => render(performance.now()) };

  function poll() {
    let rev = null;
    try { rev = storage.getItem(REV_KEY); } catch { rev = null; }
    if (rev !== st.rev) {
      st.rev = rev;
      refreshAll();
    }
    renderLive();
  }

  const offSync = sync ? sync.on(onMessage) : () => {};
  const pollId = win.setInterval(poll, 1500);
  win.addEventListener('resize', resize);
  resize();
  const initial = roundsWithClicks();
  if (initial.length) st.round = initial[initial.length - 1];
  refreshAll();
  renderLive();
  raf = win.requestAnimationFrame(frame);

  return function stop() {
    win.cancelAnimationFrame(raf);
    win.clearInterval(pollId);
    win.removeEventListener('resize', resize);
    offSync();
  };
}
