// DOM overlays on the 1920 x 1080 stage: attract text, result card, initials, leaderboard.
// Every listener is attached once at boot (event delegation), so playing many games adds nothing.
import { RESULTS_IDLE, REPLAY_START, CARD_SCORE } from './config.js';
import { titleName, skinName } from './skin.js';
import { num, timingText, readText } from './results.js';
import { Replay } from './replay.js';
import { LEVELS } from './levels.js';
import { CardFx } from './cardfx.js';
import { createOperatorPanel } from './operator.js';

const COUNT_UP = 0.75;                  // seconds the score counts up before it lands
const CONFETTI_PERCENT = 60;            // of the best possible score
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// '2026-12-22' -> '22 DEC 2026'
export const dateText = (day) => { const [y, m, d] = day.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

// Initials on a card: "_ _ _" while empty, "O _ _" while typing, "OMR" when done.
export const iniText = (letters = '') => (letters.length < 3 ? [0, 1, 2].map((i) => letters[i] || '_').join(' ') : letters);

export function listRows(entries, n, markId, markClass) {
  let html = '';
  for (let i = 0; i < n; i++) {
    const e = entries[i];
    html += e
      ? `<li class="${e.id === markId ? markClass : ''}"><span class="pos">${i + 1}</span><span class="ini">${esc(e.i)}</span><span class="role">${titleName(e.r)}</span><span class="score">${num(e.s)}</span></li>`
      : `<li class="empty"><span class="pos">${i + 1}</span><span class="ini">---</span><span class="role"></span><span class="score">-</span></li>`;
  }
  return html;
}

// The small PRO TOP 3 list on the title and on the second screen.
export function miniRows(entries, n = 3) {
  return Array.from({ length: n }, (_, i) => {
    const e = entries[i];
    return `<li class="${e ? '' : 'empty'}"><i>${i + 1}</i><span>${e ? esc(e.i) : '---'}</span><b>${e ? num(e.s) : '-'}</b></li>`;
  }).join('');
}

export function createUI({ doc, win, app, audio, storage, reduced = false, onBoard = () => {}, setSkin = () => {}, getSkin = skinName }) {
  const $ = (id) => doc.getElementById(id);
  const el = {
    attract: $('attract'), ticker: $('ticker'), card: $('card'), report: $('report'),
    entry: $('entry'), slots: $('slots'), err: $('entry-err'), keys: $('keys'),
    tagline: $('tagline'), protop: $('protop'), rankTitle: $('rank-title'), ranks: $('ranks'), rankList: $('rank-list'), idle: $('idle'),
  };
  for (const ch of LETTERS) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = ch;
    b.dataset.action = 'letter';
    b.dataset.l = ch;
    el.keys.appendChild(b);
  }
  const fx = new CardFx($('cardfx'));
  const picture = doc.createElement('canvas'); // the truth replay; one canvas for the whole day
  picture.id = 'replay';
  picture.className = 'replay';
  const replay = new Replay(picture, () => doc.createElement('canvas'));
  replay.draw(0);                        // paints the floor now instead of when the first card appears
  let live = null;                       // parts of the current card that animate
  let idleText = '';
  let boardWin = null;

  function onMode({ mode }) {
    doc.body.dataset.mode = mode;
    el.attract.hidden = mode !== 'attract';
    el.card.hidden = mode !== 'card';
    if (mode !== 'card') { live = null; fx.clear(); }
    if (mode === 'attract') {
      const top = app.topScores({ tab: 'day', level: 'normal', n: 5 });
      el.protop.innerHTML = miniRows(app.topScores({ tab: 'day', level: 'pro', n: 3 }));
      el.ticker.innerHTML = top.length
        ? top.map((e, i) => `<li><i>${i + 1}</i>${esc(e.i)}<b>${num(e.s)}</b></li>`).join('')
        : '<li>BE THE FIRST ON THE BOARD</li>';
    }
  }

  function onCard({ report: r }) {
    const tile = (cls, name, text) => `<div class="${cls}"><span>${name}</span><b>${text}</b></div>`;
    const pro = r.benchmark;
    el.report.innerHTML = `
      <div class="c-top"><b>LAST SEEN</b><span>${esc(r.event)} &nbsp; ${dateText(r.date)}</span><em class="badge ${r.level}">${LEVELS[r.level].name}</em></div>
      <div class="c-pic"></div>
      <div class="c-title c-late">${titleName(r.title)}</div>
      <div class="c-row">
        <div>
          <div class="c-why c-late">${esc(r.reason)}</div>
          <div class="c-stats c-late">${tile('', 'TIMING', timingText(r.timingMs))}${tile('', 'READ', readText(r.readPx))}${r.baited ? tile('c-bait', 'BAITED', r.baited) : ''}</div>
        </div>
        ${tile('c-score c-late', 'SCORE', '0')}
      </div>
      <div class="c-foot"><span class="c-ini blank">_ _ _</span><span class="c-hint">TYPE YOUR INITIALS</span><span class="c-pro c-late">${esc(pro.label)}${pro.label === 'PRO BOT' ? ' ON THE SAME READS' : ''}:<br>${timingText(pro.timingMs)} · ${readText(pro.readPx)} · ${num(pro.score)}</span><span class="c-rank"></span></div>`;
    const q = (s) => el.report.querySelector(s);
    q('.c-pic').appendChild(picture);
    replay.load(r.reads);
    replay.draw(0);
    live = {
      score: r.score, shown: 0, scoreEl: q('.c-score b'), counts: [q('.c-stats'), q('.c-score')], title: r.title, titleEl: q('.c-title'), party: r.percent >= CONFETTI_PERCENT,
      late: [...el.report.querySelectorAll('.c-late')], ini: q('.c-ini'), hint: q('.c-hint'), rank: q('.c-rank'), landed: false,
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
      live.ini.textContent = e.closed && !e.letters ? '' : iniText(e.letters);
      live.hint.classList.toggle('off', e.closed || !!e.letters);
      live.ini.classList.toggle('blank', !e.letters);
      live.rank.textContent = e.rank ? `TODAY YOU ARE #${e.rank.position} OF ${e.rank.total}` : '';
    }
    if (e.closed) renderTabs();
  }

  function renderTabs() {
    el.rankTitle.textContent = `${LEVELS[app.level].name} BOARD`;
    for (const b of el.ranks.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === app.tab);
    el.rankList.innerHTML = listRows(app.topScores(), 10, app.entry.saved && app.entry.saved.id, 'me');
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
    if (boardWin && !boardWin.closed) { boardWin.focus(); return boardWin; }
    const url = new URL(win.location.href);
    for (const k of ['rec', 'autobot']) url.searchParams.delete(k);
    url.searchParams.set('screen', 'board');
    boardWin = win.open(url.toString(), 'last-seen-board', 'popup,width=1280,height=720');
    if (boardWin) onBoard(boardWin);
    return boardWin;
  }

  const operator = createOperatorPanel({
    doc, win, app, storage, audio, setSkin, getSkin, openBoard,
  });
  const offLeaderboard = app.events.on('leaderboard', () => {
    if (app.mode === 'attract') onMode({ mode: 'attract' });
    else if (app.mode === 'card' && app.entry.closed) renderTabs();
  });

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
      case 'play': app.startGame({ again: true }); break;
      case 'level': app.startGame({ level: b.dataset.level }); break;
      case 'fullscreen': toggleFullscreen(); break;
      case 'board': openBoard(); break;
      default: break;
    }
  }
  doc.addEventListener('click', onClick);

  // ---------- per frame ----------
  function frame(dt = 0) {
    operator.frame();
    if (app.mode !== 'card' || !live) return;
    fx.frame(dt);
    const t = app.cardT;
    replay.draw(reduced ? Infinity : t - REPLAY_START);
    if (!live.landed && t >= CARD_SCORE - COUNT_UP) {
      const shown = Math.round(live.score * Math.min(1, (t - (CARD_SCORE - COUNT_UP)) / COUNT_UP));
      for (const n of live.counts) n.classList.add('on');
      if (shown !== live.shown) { live.shown = shown; live.scoreEl.textContent = num(shown); }
    }
    if (!live.landed && t >= CARD_SCORE) {
      live.landed = true;
      for (const n of live.late) n.classList.add('on');
      if (!reduced && live.party) fx.confetti();
    }
    if (app.cardReady && el.entry.style.visibility) {
      el.entry.style.visibility = '';
      live.hint.classList.add('on');     // typing works from now on
    }
    const text = app.idleT > 8 ? `NEXT PLAYER IN ${Math.max(0, Math.ceil(RESULTS_IDLE - app.idleT))}` : '';
    if (text !== idleText) {
      idleText = text;
      el.idle.textContent = text;
    }
  }

  return {
    frame, toggleFullscreen, openBoard, toggleOperator: operator.toggle, closeOperator: operator.close, cornerClick: operator.cornerClick, fx,
    refreshSkin() {
      el.tagline.textContent = `${skinName() === 'debug' ? 'DEBUG MODE. ' : ''}WHERE ARE THEY NOW?`;
      if (!live) return;
      live.titleEl.textContent = titleName(live.title);
      renderEntry();
    },
    detach() {
      doc.removeEventListener('click', onClick);
      for (const off of offs) off();
      offLeaderboard();
      operator.detach();
    },
  };
}
