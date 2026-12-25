// Browser entry point. Wires storage, sync, audio, the app state machine, renderer and UI.
import { App } from './app.js';
import { Renderer } from './render.js';
import { createAudio } from './audio.js';
import { createSync } from './sync.js';
import { createMemoryStorage } from './leaderboard.js';
import { attachInput } from './input.js';
import { createUI } from './ui.js';
import { startBoard } from './board.js';
import { fixedSeed, eventName, debugHandle } from './rng.js';
import { STORAGE_PREFIX, DEFAULT_EVENT, PHONE_ENTRY } from './config.js';
import { fitStage } from './fit.js';
import { SCORES_KEY, STATS_KEY, LIVE_KEY } from './leaderboard.js';
import { installHooks, attachShortcuts } from './operator-hooks.js';
import { createRecorder } from './recorder.js';
import { SKIN_KEY, SKIN_NAMES, skinName, useSkin, skinPage } from './skin.js';
import { autobotCount } from './autobot.js';
import { startSoak, soakStorage } from './soakview.js';
import { parseDuel, homeBase } from './duel.js';

function safeStorage(win) {
  try {
    const s = win.localStorage;
    const k = `${STORAGE_PREFIX}test`;
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return createMemoryStorage();
  }
}

function boot(win, doc) {
  const { search, hash } = win.location;
  const seed = fixedSeed(search);
  const autoRecord = new URLSearchParams(search).has('rec');
  const showDot = (on) => { doc.getElementById('rec-dot').hidden = !on; };
  const homeUrl = homeBase(win.location);
  const is = (query) => !!(win.matchMedia && win.matchMedia(query).matches);
  const phone = is('(pointer: coarse)') && Math.min(win.screen.width, win.screen.height) <= 600;
  const soak = autobotCount(search);     // ?autobot=N: nobody plays, nothing is shared with the booth
  const storage = soak ? soakStorage(safeStorage(win)) : safeStorage(win);
  const sync = createSync({ storage, win, shared: [SCORES_KEY, STATS_KEY, LIVE_KEY, SKIN_KEY] });
  const stage = doc.getElementById('stage');
  const upright = () => phone && is('(orientation: portrait)');
  let fit = null;
  const placeStage = () => {
    fit = fitStage(win.innerWidth, win.innerHeight, upright());
    stage.style.transform = fit.stage;
  };

  useSkin(storage.getItem(SKIN_KEY));

  if (new URLSearchParams(search).get('screen') === 'board') {
    placeStage();
    win.addEventListener('resize', placeStage);
    skinPage(doc);
    const lookAgain = () => { if (useSkin(storage.getItem(SKIN_KEY)) !== doc.body.dataset.skin) skinPage(doc); };
    sync.on(lookAgain);                  // before the board's own listener, so it already uses the new title names
    const stop = startBoard({ doc, win, storage, sync, seed, homeUrl, debug: debugHandle(search) });
    const recorder = createRecorder({ win, doc, onChange: showDot }); // no sound on this screen
    const unhook = installHooks({ startRecording: recorder.start, stopRecording: recorder.stop, isRecording: () => recorder.recording });
    const offKeys = attachShortcuts(win);
    if (autoRecord) recorder.start();
    sync.hello();
    win.addEventListener('pagehide', () => { offKeys(); unhook(); recorder.stop(); stop(); sync.close(); });
    return;
  }

  const canvas = doc.getElementById('view');
  const audio = createAudio();
  const app = new App({
    seed, eventName: eventName(search, phone ? '' : DEFAULT_EVENT), storage, sync: soak ? null : sync, audio: soak ? null : audio,
    duel: parseDuel(hash) || parseDuel(search), home: phone, entryDelay: phone ? PHONE_ENTRY : 0,
    salt: soak ? '' : Math.random().toString(36).slice(2, 5),
  });
  win.addEventListener('hashchange', () => { if (parseDuel(win.location.hash)) win.location.reload(); }); // the next duel in the same tab
  doc.body.classList.toggle('phone', phone);
  audio.setSoundMuted(!app.operatorSettings.get().soundOn);
  const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d', { alpha: false }), makeCanvas: () => doc.createElement('canvas') });
  renderer.reduced = !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ui = createUI({ doc, win, app, audio, storage, reduced: renderer.reduced, onBoard: (w) => sync.linkBoard(w), setSkin, getSkin: skinName, homeUrl, phone });
  if (phone) doc.addEventListener('click', (ev) => { if (!ev.target.closest('[data-action="begin"]')) ui.goWide(); }, { once: true }); // the first tap; after that people decide
  app.events.on('session', ({ session }) => renderer.attach(session));
  const detachInput = soak ? () => {} : attachInput({ win, doc, renderer, app, audio, ui, at: (x, y) => fit.at(x, y) });
  const recorder = createRecorder({ win, doc, renderer, audioTrack: () => audio.recordTrack(), onChange: showDot });

  function showSkin() {
    skinPage(doc);
    renderer.repaint();
    ui.refreshSkin();
  }
  function setSkin(name) {
    if (!SKIN_NAMES.includes(name)) return false;
    if (name === skinName()) return true;
    useSkin(name);
    try { storage.setItem(SKIN_KEY, name); } catch (error) { app.reportStorageError({ key: SKIN_KEY, error }); }
    showSkin();
    sync.post('skin', name);
    return true;
  }
  const unhook = installHooks({
    startRecording: recorder.start, stopRecording: recorder.stop, isRecording: () => recorder.recording,
    openBoardWindow: () => !!ui.openBoard(), setSkin, getSkin: skinName,
  });
  const offKeys = attachShortcuts(win);

  function layout() {
    placeStage();
    canvas.style.width = `${fit.w}px`;
    canvas.style.height = `${fit.h}px`;
    canvas.style.transform = fit.canvas;
    renderer.resize(fit.w, fit.h, Math.min(2, win.devicePixelRatio || 1));
  }
  win.addEventListener('resize', layout);
  layout();
  if (skinName() !== 'default') showSkin();
  app.boot();
  const auto = soak ? startSoak({ doc, win, app, storage, sessions: soak }) : null;
  if (autoRecord) {                      // from the first click or key, so picture and sound start together
    win.addEventListener('keydown', () => audio.ensure(), { once: true });
    audio.whenRunning(() => recorder.start());
  }

  function step(dt) {
    if (upright() && !doc.body.classList.contains('go')) return; // the upright start screen covers everything
    app.tick(dt);
    renderer.draw(app, app.paused ? 0 : dt);
    ui.frame(app.paused ? 0 : dt);
    audio.update();
  }
  let last = performance.now();
  let raf = 0;
  function frame(now) {
    raf = win.requestAnimationFrame(frame);
    if (!recorder.due(now)) return;
    const ms = now - last;
    const dt = Math.min(0.05, Math.max(0, ms / 1000));
    last = now;
    const ran = auto ? auto.frame(ms) : null;
    if (ran === null) step(dt);
    else {                               // the bot has already moved the game on
      if (auto.bot.cursor) renderer.pointer = { ...auto.bot.cursor };
      renderer.draw(app, Math.min(0.1, ran));
      ui.frame(Math.min(0.1, ran));
    }
    recorder.frame(now);
  }
  raf = win.requestAnimationFrame(frame);

  win.addEventListener('pagehide', () => {
    win.cancelAnimationFrame(raf);
    offKeys();
    unhook();
    recorder.stop();
    detachInput();
    ui.detach();
    app.dispose();
    audio.dispose();
    sync.close();
  });

  // Debug handle for automated play-checks: ?debug=1 or ?autobot=N only.
  // step(seconds) advances the game by hand, for example when the tab is in the background.
  if (debugHandle(search)) win.__lastSeen = {
    app, renderer, audio, ui, recorder, auto,
    step(seconds, dt = 1 / 60) { for (let t = 0; t < seconds; t += dt) step(dt); },
  };
}

boot(window, document);
