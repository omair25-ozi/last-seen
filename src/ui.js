// DOM overlays: HUD, round banner, attract screen, results + initials + leaderboard, corner buttons.
// Every listener is attached once at boot (event delegation), so playing many games adds nothing.
import { RESULTS_IDLE, REVEAL_MIN, ROUND_COUNT, STORAGE_PREFIX } from './config.js';
import { CONTACTS } from './enemy.js';

const SETTINGS_KEY = `${STORAGE_PREFIX}settings`;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GRADE_CLASS = { PERFECT: 'g-perfect', GREAT: 'g-great', GOOD: 'g-good', CLOSE: 'g-close', MISS: 'g-miss', LATE: 'g-miss' };

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function loadSettings(storage, win) {
  let s = {};
  try { s = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}') || {}; } catch { s = {}; }
  const prefersReduced = !!(win && win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return { muted: !!s.muted, reduced: typeof s.reduced === 'boolean' ? s.reduced : prefersReduced };
}

function saveSettings(storage, s) {
  try { storage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function createUI({ doc, win, app, audio, renderer, storage, settings }) {
  const $ = (id) => doc.getElementById(id);
  const el = {
    body: doc.body,
    hud: $('hud'), hudRound: $('hud-round'), hudTitle: $('hud-title'), hudPrompt: $('hud-prompt'),
    hudStreak: $('hud-streak'), hudScore: $('hud-score'),
    banner: $('banner'), bRound: $('b-round'), bTitle: $('b-title'), bHint: $('b-hint'),
    attract: $('attract'), attractMeta: $('attract-meta'), attractList: $('attract-list'),
    results: $('results'), resScore: $('res-score'), resRank: $('res-rank'), resPos: $('res-pos'), resCard: $('res-card'),
    resStats: $('res-stats'), resInsight: $('res-insight'),
    entry: $('entry'), slots: $('slots'), entryErr: $('entry-err'), keys: $('keys'),
    boardPanel: $('board-panel'), resList: $('res-list'), resIdle: $('res-idle'),
    muteBtn: $('btn-mute'), motionBtn: $('btn-motion'),
  };

  // on-screen keyboard (built once)
  for (const ch of LETTERS) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = ch;
    b.dataset.action = 'letter';
    b.dataset.l = ch;
    el.keys.appendChild(b);
  }
  el.attractMeta.textContent = `${app.seed === todayLabel(app.seed) ? 'Daily challenge' : 'Seed'} ${app.seed} · ${ROUND_COUNT} rounds · about 70 seconds`;

  const view = { prompt: '', score: 0, shownScore: 0, resShown: 0, resTarget: 0, banner: false, idleText: '' };

  function applySettings() {
    audio.setMuted(settings.muted);
    renderer.reduced = settings.reduced;
    el.body.classList.toggle('reduced', settings.reduced);
    el.muteBtn.textContent = settings.muted ? 'SOUND OFF' : 'SOUND ON';
    el.muteBtn.setAttribute('aria-pressed', String(!settings.muted));
    el.motionBtn.textContent = settings.reduced ? 'MOTION: CALM' : 'MOTION: FULL';
    el.motionBtn.setAttribute('aria-pressed', String(settings.reduced));
  }

  function show(node, on) {
    node.hidden = !on;
  }

  function renderList(ol, entries, highlightId) {
    const rows = [];
    for (let i = 0; i < 10; i++) {
      const e = entries[i];
      if (e) rows.push(`<li class="${e.id && e.id === highlightId ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="ini">${esc(e.i)}</span><span class="pts">${fmt(e.s)}</span></li>`);
      else rows.push(`<li class="empty"><span class="pos">${i + 1}</span><span class="ini">---</span><span class="pts">—</span></li>`);
    }
    ol.innerHTML = rows.join('');
  }

  function renderTabs() {
    for (const b of doc.querySelectorAll('[data-action="tab"]')) b.classList.toggle('on', b.dataset.tab === app.tab);
    const list = app.topScores(app.tab);
    const hid = app.entry.entry ? app.entry.entry.id : null;
    renderList(el.attractList, list, null);
    renderList(el.resList, list, hid);
  }

  function renderEntry() {
    const e = app.entry;
    const spans = el.slots.children;
    for (let i = 0; i < 3; i++) {
      spans[i].textContent = e.letters[i] || '';
      spans[i].classList.toggle('cur', i === e.letters.length);
    }
    el.entryErr.textContent = e.error;
    el.entry.classList.toggle('shake', !!e.error);
    show(el.entry, !e.submitted);
    show(el.boardPanel, e.submitted);
    if (e.submitted) renderTabs();
  }

  function renderResults(s) {
    view.resTarget = s.total;
    view.resShown = settings.reduced ? s.total : 0;
    el.resScore.textContent = fmt(view.resShown);
    el.resRank.textContent = s.rank;
    const bits = [`#${s.position} today`];
    if (s.percentile !== null && s.percentile !== undefined) bits.push(`better than ${s.percentile}% of today's runs`);
    el.resPos.textContent = bits.join(' · ');
    el.resCard.innerHTML = s.rounds.map((r) => `<div class="cell ${GRADE_CLASS[r.grade] || ''}" title="${r.title}"><b>${r.index + 1}</b><i>${r.grade === 'LATE' ? 'LATE' : r.grade}</i><span>${fmt(r.points)}</span></div>`).join('');
    const avg = s.avgBodies === null ? '—' : s.avgBodies.toFixed(1);
    el.resStats.innerHTML = `<span><b>${avg}</b> avg miss (bodies)</span><span><b>${s.perfects}</b> perfect</span><span><b>${s.hits}</b>/${s.rounds.length} hits</span><span><b>${s.bestStreak}</b> best streak</span>`;
    el.resInsight.textContent = s.insight.text;
    renderEntry();
  }

  function onMode({ mode }) {
    show(el.attract, mode === 'attract');
    show(el.results, mode === 'results');
    show(el.hud, mode === 'play');
    el.body.dataset.mode = mode;
    if (mode !== 'play') {
      show(el.banner, false);
      view.banner = false;
    }
    if (mode === 'play') {
      view.score = 0;
      view.shownScore = 0;
      el.hudScore.textContent = '0';
      el.hudStreak.textContent = '';
      renderer.reset();
    }
    if (mode === 'attract') renderTabs();
  }

  function onRoundStart({ index, round }) {
    el.hudRound.textContent = String(index + 1);
    el.hudTitle.textContent = round.title;
    el.bRound.textContent = `ROUND ${index + 1} / ${ROUND_COUNT}`;
    el.bTitle.textContent = round.title;
    el.bHint.textContent = round.hint;
    show(el.banner, true);
    el.banner.classList.remove('in');
    void el.banner.offsetWidth; // restart the CSS animation
    el.banner.classList.add('in');
    view.banner = true;
  }

  function onResult({ result }) {
    view.score = result.total;
    el.hudStreak.textContent = result.streak >= 2 ? `STREAK ×${result.streak}` : '';
    el.hudStreak.classList.toggle('hot', result.streak >= 3);
  }

  const offs = [
    app.events.on('mode', onMode),
    app.events.on('roundStart', onRoundStart),
    app.events.on('result', onResult),
    app.events.on('over', ({ summary }) => renderResults(summary)),
    app.events.on('entry', renderEntry),
    app.events.on('tab', renderTabs),
  ];

  // ---------- actions ----------
  function play() {
    audio.ensure();
    if (app.mode === 'play') return;
    app.startGame();
  }

  function toggleMute() {
    settings.muted = !settings.muted;
    saveSettings(storage, settings);
    applySettings();
  }

  function toggleMotion() {
    settings.reduced = !settings.reduced;
    saveSettings(storage, settings);
    applySettings();
  }

  function toggleFullscreen() {
    try {
      if (doc.fullscreenElement) doc.exitFullscreen().catch(() => {});
      else if (doc.documentElement.requestFullscreen) doc.documentElement.requestFullscreen().catch(() => {});
    } catch { /* not allowed here */ }
  }

  function openBoard() {
    const url = new URL(win.location.href);
    url.searchParams.set('screen', 'board');
    win.open(url.toString(), 'last-seen-board', 'popup,width=1280,height=720');
  }

  function onClick(ev) {
    const t = ev.target.closest ? ev.target.closest('[data-action]') : null;
    if (t) {
      const a = t.dataset.action;
      app.activity();
      if (a !== 'letter') audio.ensure();
      switch (a) {
        case 'play': play(); break;
        case 'letter': audio.ensure(); app.typeLetter(t.dataset.l); break;
        case 'back': app.backspace(); break;
        case 'ok': app.submitInitials(); break;
        case 'skip': app.skipInitials(); break;
        case 'tab': audio.sfx('ui'); app.setTab(t.dataset.tab); break;
        case 'mute': toggleMute(); break;
        case 'motion': toggleMotion(); break;
        case 'fullscreen': toggleFullscreen(); break;
        case 'board': openBoard(); break;
        default: break;
      }
      ev.preventDefault();
      return;
    }
    if (app.mode === 'attract' && el.attract.contains(ev.target)) play();
  }
  doc.addEventListener('click', onClick);

  // ---------- per frame ----------
  function frame(dt) {
    const g = app.game;
    if (app.mode === 'play' && g) {
      let prompt = '';
      const r = g.round;
      if (g.phase === 'visible') prompt = r && r.enemies.length > 1 ? 'TRACK BOTH' : 'TRACK IT';
      else if (g.phase === 'fog') {
        if (g.ringClosed) prompt = 'CLICK NOW!';
        else if (r.enemies.length > 1) {
          const c = CONTACTS[r.enemies[r.ask].contact];
          prompt = `WHERE IS ${c.glyph} ${c.name} NOW?`;
        } else prompt = 'WHERE IS IT NOW? CLICK';
      } else if (g.phase === 'reveal') prompt = g.phaseT >= REVEAL_MIN ? 'CLICK TO CONTINUE' : '';
      if (prompt !== view.prompt) {
        view.prompt = prompt;
        el.hudPrompt.textContent = prompt;
        el.hudPrompt.className = `prompt ${g.phase}${g.ringClosed && g.phase === 'fog' ? ' urgent' : ''}`;
        if (r && r.enemies.length > 1 && g.phase === 'fog') el.hudPrompt.classList.add(`c${r.enemies[r.ask].contact}`);
      }
      if (view.banner && g.phase !== 'intro') {
        view.banner = false;
        show(el.banner, false);
      }
      if (view.shownScore !== view.score) {
        const step = Math.max(1, Math.abs(view.score - view.shownScore) * Math.min(1, dt * 8));
        view.shownScore = view.shownScore < view.score ? Math.min(view.score, view.shownScore + step) : view.score;
        el.hudScore.textContent = fmt(view.shownScore);
      }
    }
    if (app.mode === 'results') {
      if (view.resShown !== view.resTarget) {
        const step = Math.max(1, view.resTarget * dt * 1.2);
        view.resShown = Math.min(view.resTarget, view.resShown + step);
        el.resScore.textContent = fmt(view.resShown);
      }
      const left = Math.ceil(RESULTS_IDLE - app.idleT);
      const text = app.idleT > 6 ? `Back to start in ${left} s` : '';
      if (text !== view.idleText) {
        view.idleText = text;
        el.resIdle.textContent = text;
      }
    }
  }

  applySettings();
  onMode({ mode: app.mode });

  return {
    frame, play, toggleMute, toggleMotion, toggleFullscreen, openBoard,
    detach() {
      doc.removeEventListener('click', onClick);
      for (const off of offs) off();
    },
  };
}

function todayLabel(seed) {
  return /^\d{4}-\d{2}-\d{2}$/.test(seed) ? seed : '';
}
