// DOM overlays on the 1920 x 1080 stage: attract text, result card, initials, leaderboard.
// Every listener is attached once at boot (event delegation), so playing many games adds nothing.
import { RESULTS_IDLE, REPLAY_START, REPLAY_TIME, CARD_SCORE } from './config.js';
import { BAND_COLOR } from './art.js';
import { titleName, skinName } from './skin.js';
import { num, timingText, readText } from './results.js';
import { Replay } from './replay.js';
import { LEVELS } from './levels.js';
import { CardFx } from './cardfx.js';
import { createOperatorPanel } from './operator.js';

const STATS_EARLY = 0.75;               // the small numbers come this many seconds before the title lands
const CONFETTI_PERCENT = 55;            // of the best possible score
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
      ? `<li class="${e.id === 'live' ? 'live-row' : e.id === markId ? markClass : ''}"><span class="pos">${i + 1}</span><span class="ini">${e.anonymous ? 'YOU' : esc(e.i)}</span><span class="role">${e.note || titleName(e.r)}</span><span class="score">${num(e.s)}</span></li>`
      : `<li class="empty"><span class="pos">${i + 1}</span><span class="ini">---</span><span class="role"></span><span class="score">-</span></li>`;
  }
  return html;
}

// Under the leaderboard: how little was missing. That is what makes people press PLAY AGAIN.
export function chaseText(entries, score) {
  const ahead = entries.filter((e) => !e.anonymous && e.s >= score);
  if (!ahead.length) return 'NOBODY IS AHEAD OF YOU TODAY';
  const next = ahead.reduce((a, e) => (e.s < a.s ? e : a));
  return `${num(next.s - score + 1)} MORE BEATS ${next.i}`;
}

// What the replay on the card calls out while read i lands, and the score up to there. t: seconds into the replay.
export function cardCall(reads, t) {
  const step = REPLAY_TIME / reads.length;
  const i = Math.min(reads.length - 1, Math.floor(t / step));
  if (i < 0) return { i, score: 0, text: '', band: null };
  const before = reads.slice(0, i).reduce((a, r) => a + r.points, 0);
  const r = reads[i];
  return { i, band: r.band, score: Math.round(before + r.points * Math.min(1, (t - i * step) / (step * 0.6))), text: `${r.label}${r.points ? ` +${num(r.points)}` : ''}` };
}

// The small PRO TOP 3 list on the title and on the second screen.
export function miniRows(entries, n = 3) {
  if (!entries.length) return '<li class="none">NOBODY YET</li>';
  return Array.from({ length: n }, (_, i) => {
    const e = entries[i];
    return `<li class="${e ? '' : 'empty'}"><i>${i + 1}</i><span>${e ? esc(e.i) : '---'}</span><b>${e ? num(e.s) : '-'}</b></li>`;
  }).join('');
}

export function createUI({ doc, win, app, audio, storage, reduced = false, onBoard = () => {}, setSkin = () => {}, getSkin = skinName }) {
  const $ = (id) => doc.getElementById(id);
  const el = {
    attract: $('attract'), ticker: $('ticker'), card: $('card'), report: $('report'),
    chase: $('chase'), entry: $('entry'), slots: $('slots'), err: $('entry-err'), keys: $('keys'),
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
      <div class="c-title">&nbsp;</div>
      <div class="c-row">
        <div>
          <div class="c-why c-late">${esc(r.reason)}</div>
          <div class="c-stats c-late">${tile('', 'TIMING', timingText(r.timingMs))}${tile('', 'READ', readText(r.readPx))}${r.baited ? tile('c-bait', 'BAITED', r.baited) : ''}</div>
        </div>
        ${tile('c-score', 'SCORE', '0')}
      </div>
      <div class="c-foot"><span class="c-ini blank">_ _ _</span><span class="c-hint">TYPE YOUR INITIALS</span><span class="c-pro c-late">${esc(pro.label)}${pro.label === 'PRO BOT' ? ' ON THE SAME READS' : ''}:<br>${timingText(pro.timingMs)} · ${readText(pro.readPx)} · ${num(pro.score)}</span><span class="c-rank"></span></div>`;
    const q = (s) => el.report.querySelector(s);
    q('.c-pic').appendChild(picture);
    replay.load(r.reads);
    replay.draw(0);
    live = {
      score: r.score, shown: 0, call: -1, reads: r.reads, scoreEl: q('.c-score b'), stats: q('.c-stats'), title: r.title, titleEl: q('.c-title'), party: r.percent >= CONFETTI_PERCENT,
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
    el.rankList.innerHTML = listRows(app.topScores({ also: app.entry.saved?.id }), 10, app.entry.saved?.id, 'me');
    el.chase.textContent = app.report ? chaseText(app.topScores({ tab: 'day', n: 300 }).filter((e) => e.id !== app.entry.saved?.id), app.report.score) : '';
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
      case 'play': app.playAgain(); break;
      case 'next': app.nextPlayer(); break;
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
    if (!live.landed && t >= REPLAY_START && t < CARD_SCORE) { // the score grows read by read, together with the picture
      const { i, score, text: call, band } = cardCall(live.reads, t - REPLAY_START);
      if (i !== live.call) {
        live.call = i;
        live.titleEl.textContent = call;
        live.titleEl.style.color = BAND_COLOR[band];
      }
      if (score !== live.shown) { live.shown = score; live.scoreEl.textContent = num(score); }
    }
    if (!live.landed && t >= CARD_SCORE - STATS_EARLY) live.stats.classList.add('on');
    if (!live.landed && t >= CARD_SCORE) {
      live.landed = true;
      live.scoreEl.textContent = num(live.score);
      live.titleEl.textContent = titleName(live.title);
      live.titleEl.style.color = '';
      live.titleEl.classList.add('land');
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
      if (live.landed) live.titleEl.textContent = titleName(live.title);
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
