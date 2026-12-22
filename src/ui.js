// DOM overlays on the 1920 x 1080 stage: attract text, scouting card, initials, leaderboard.
// Every listener is attached once at boot (event delegation), so playing many games adds nothing.
import { RESULTS_IDLE, CARD_BARS, CARD_BAR_FILL, CARD_OVR } from './config.js';
import { ROLES } from './ratings.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const BARS = [['aim', 'AIM'], ['sense', 'GAME SENSE'], ['discipline', 'DISCIPLINE']];

// One emblem per role, drawn here so nothing is downloaded.
const EMBLEMS = {
  aim: '<circle cx="50" cy="50" r="27"/><path d="M50 8v26M50 66v26M8 50h26M66 50h26"/><circle cx="50" cy="50" r="4" fill="currentColor"/>',
  sense: '<path d="M8 50Q50 8 92 50Q50 92 8 50Z"/><circle cx="50" cy="50" r="15"/><circle cx="50" cy="50" r="4" fill="currentColor"/>',
  discipline: '<circle cx="50" cy="20" r="10"/><path d="M50 30v58M30 44h40M14 58q4 30 36 30q32 0 36-30"/>',
  flex: '<path d="M50 8L92 50L50 92L8 50Z"/><path d="M50 30L70 50L50 70L30 50Z"/>',
};
export const emblem = (role) => `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${EMBLEMS[role] || EMBLEMS.flex}</svg>`;

export function listRows(entries, n, markId, markClass) {
  let html = '';
  for (let i = 0; i < n; i++) {
    const e = entries[i];
    html += e
      ? `<li class="${e.id === markId ? markClass : ''}"><span class="pos">${i + 1}</span><span class="ini">${esc(e.i)}</span><span class="role">${ROLES[e.r] || ''}</span><span class="ovr">${e.o}</span></li>`
      : `<li class="empty"><span class="pos">${i + 1}</span><span class="ini">---</span><span class="role"></span><span class="ovr">-</span></li>`;
  }
  return html;
}

export function createUI({ doc, win, app, audio }) {
  const $ = (id) => doc.getElementById(id);
  const el = {
    attract: $('attract'), ticker: $('ticker'), card: $('card'), report: $('report'),
    entry: $('entry'), slots: $('slots'), err: $('entry-err'), keys: $('keys'),
    ranks: $('ranks'), rankList: $('rank-list'), idle: $('idle'),
  };
  for (const ch of LETTERS) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = ch;
    b.dataset.action = 'letter';
    b.dataset.l = ch;
    el.keys.appendChild(b);
  }
  let live = null;                       // parts of the current card that animate
  let idleText = '';

  function onMode({ mode }) {
    doc.body.dataset.mode = mode;
    el.attract.hidden = mode !== 'attract';
    el.card.hidden = mode !== 'card';
    if (mode !== 'card') live = null;
    if (mode === 'attract') {
      const top = app.topScores('day', 5);
      el.ticker.innerHTML = top.length
        ? top.map((e, i) => `<li><i>${i + 1}</i>${esc(e.i)}<b>${e.o}</b></li>`).join('')
        : '<li>BE THE FIRST ON THE BOARD</li>';
    }
  }

  function onCard({ report: r }) {
    const best = Math.max(r.ratings.aim, r.ratings.sense, r.ratings.discipline);
    const st = r.stats;
    const stat = (v, unit, name) => `<div><b>${v === null ? '-' : v + unit}</b><span>${name}</span></div>`;
    const diff = r.ovr - r.benchmark.ovr;
    el.report.innerHTML = `
      <div class="c-top"><b>SCOUTED</b><span>SCOUTING CARD</span></div>
      <div class="c-head">
        <div class="c-ovr"><b>${r.ovr}</b><span>OVR</span></div>
        <div class="c-who">
          <div class="c-ini blank">???</div>
          <div class="c-late"><div class="c-role">${r.roleName}</div><div class="c-tier">${r.tier}</div></div>
        </div>
        <div class="c-emblem c-late">${emblem(r.role)}</div>
      </div>
      <div class="bars">${BARS.map(([k, name]) => `<div class="bar ${r.role !== 'flex' && r.ratings[k] === best ? 'top' : ''}"><span>${name}</span><div class="track"><div class="fill"></div></div><b>0</b></div>`).join('')}</div>
      <div class="c-stats">${stat(st.reactionMs, ' ms', 'REACTION')}${stat(st.accuracy, '%', 'ACCURACY')}${stat(st.smokeError, ' px', 'SMOKE ERROR')}${stat(st.baited, '', st.baited === 1 ? 'TIME BAITED' : 'TIMES BAITED')}</div>
      <div class="c-pro"><span>PRO BENCHMARK: ${esc(r.benchmark.label)}</span><b>${r.benchmark.ovr} OVR &nbsp; YOU ${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${Math.abs(diff)}</b></div>
      <div class="c-rank"></div>`;
    const q = (s) => el.report.querySelector(s);
    live = {
      values: BARS.map(([k]) => r.ratings[k]),
      fills: [...el.report.querySelectorAll('.fill')],
      nums: [...el.report.querySelectorAll('.bar b')],
      shown: [-1, -1, -1],
      ovr: q('.c-ovr'), late: [...el.report.querySelectorAll('.c-late')], ini: q('.c-ini'), rank: q('.c-rank'),
      landed: false,
    };
    el.report.style.animation = 'none';  // restart the entrance animation
    void el.report.offsetWidth;
    el.report.style.animation = '';
    el.entry.style.visibility = 'hidden';
    renderEntry();
  }

  function renderEntry() {
    const e = app.entry;
    [...el.slots.children].forEach((s, i) => {
      s.textContent = e.letters[i] || '';
      s.classList.toggle('cur', i === e.letters.length);
    });
    el.err.textContent = e.error;
    el.entry.hidden = e.closed;
    el.ranks.hidden = !e.closed;
    if (live) {
      live.ini.textContent = e.letters ? e.letters.padEnd(3, '_') : e.closed ? '' : '???';
      live.ini.classList.toggle('blank', !e.letters);
      live.rank.textContent = e.rank ? `TODAY YOU ARE #${e.rank.position} OF ${e.rank.total}` : '';
    }
    if (e.closed) renderTabs();
  }

  function renderTabs() {
    for (const b of el.ranks.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === app.tab);
    el.rankList.innerHTML = listRows(app.topScores(app.tab, 10), 10, app.entry.saved && app.entry.saved.id, 'me');
  }

  const offs = [
    app.events.on('mode', onMode),
    app.events.on('card', onCard),
    app.events.on('entry', renderEntry),
    app.events.on('tab', renderTabs),
  ];

  // ---------- actions ----------
  function toggleFullscreen() {
    try {
      if (doc.fullscreenElement) doc.exitFullscreen().catch(() => {});
      else doc.documentElement.requestFullscreen().catch(() => {});
    } catch { /* not allowed here */ }
  }

  function openBoard() {
    const url = new URL(win.location.href);
    url.searchParams.set('screen', 'board');
    win.open(url.toString(), 'scouted-board', 'popup,width=1280,height=720');
  }

  function onClick(ev) {
    const b = ev.target.closest ? ev.target.closest('[data-action]') : null;
    if (!b) return;
    audio.ensure();
    b.blur();                            // so Enter and Space never press a button twice
    switch (b.dataset.action) {
      case 'letter': app.typeLetter(b.dataset.l); break;
      case 'back': app.backspace(); break;
      case 'ok': app.submitInitials(); break;
      case 'skip': app.skipInitials(); break;
      case 'tab': app.setTab(b.dataset.tab); break;
      case 'play': app.startGame(); break;
      case 'fullscreen': toggleFullscreen(); break;
      case 'board': openBoard(); break;
      default: break;
    }
  }
  doc.addEventListener('click', onClick);

  // ---------- per frame ----------
  function frame() {
    if (app.mode !== 'card' || !live) return;
    const t = app.cardT;
    for (let i = 0; i < 3; i++) {
      const u = Math.max(0, Math.min(1, (t - CARD_BARS[i]) / CARD_BAR_FILL));
      const v = Math.round(live.values[i] * (1 - (1 - u) ** 3));
      if (v !== live.shown[i]) {
        live.shown[i] = v;
        live.fills[i].style.width = `${v}%`;
        live.nums[i].textContent = String(v);
      }
    }
    if (!live.landed && t >= CARD_OVR) {
      live.landed = true;
      live.ovr.classList.add('on');
      for (const n of live.late) n.classList.add('on');
    }
    if (app.cardReady && el.entry.style.visibility) el.entry.style.visibility = '';
    const text = app.idleT > 8 ? `NEXT PLAYER IN ${Math.max(0, Math.ceil(RESULTS_IDLE - app.idleT))}` : '';
    if (text !== idleText) {
      idleText = text;
      el.idle.textContent = text;
    }
  }

  return {
    frame, toggleFullscreen, openBoard,
    detach() {
      doc.removeEventListener('click', onClick);
      for (const off of offs) off();
    },
  };
}
