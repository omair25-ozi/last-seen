// Booth state machine:  attract (bot demo loop) -> play (nine reads) -> card -> attract.
// No DOM and no setTimeout: idle timers are counters advanced by tick(dt), so nothing can leak.
import { Emitter } from './emitter.js';
import { Session } from './session.js';
import { Bot, BOTS, proBotRun } from './bots.js';
import { dailySeed } from './rng.js';
import { createLeaderboard, createDayStats, readBenchmark, sanitizeInitials, isAllowedInitials, LIVE_KEY } from './leaderboard.js';
import { levelId } from './levels.js';
import { RESULTS_IDLE, ABANDON_IDLE, REPLAY_START, REPLAY_TIME, CARD_SCORE, CARD_DONE, DEFAULT_EVENT } from './config.js';
import { createOperatorSettings, createOperatorStats } from './operator.js';
import { titleName } from './skin.js';

const NULL_AUDIO = { sfx() {}, ensure() {}, scene() {} };
const DEMO_SEEDS = 6;
const SKIP_AFTER = 1; // card seconds before a click may skip the reveal (stops leftover shots)

const freshEntry = () => ({ letters: '', closed: false, error: '', saved: null, rank: null });

export class App {
  // seed: a fixed challenge seed (?seed=...). Leave it out for a normal booth day: the TODAY board follows
  // the calendar and every player gets a fresh sequence, so the queue cannot learn the reads by watching.
  // eventName: printed on the card.
  constructor({ seed = null, eventName = DEFAULT_EVENT, storage, sync = null, audio = null, now = () => Date.now() }) {
    this.fixedSeed = seed;
    this.eventName = eventName;
    this.storage = storage;
    this.sync = sync;
    this.audio = audio || NULL_AUDIO;
    this.now = now;
    this.events = new Emitter();
    this.storageError = '';
    const onStorageError = ({ key }) => {
      this.storageError = `Could not save ${key}; storage may be full or unavailable.`;
      this.events.emit('storage-error', { key });
    };
    this.reportStorageError = onStorageError;
    this.leaderboard = createLeaderboard(storage, { onStorageError });
    this.stats = createDayStats(storage, { onStorageError });
    this.operatorSettings = createOperatorSettings(storage, onStorageError);
    this.operatorStats = createOperatorStats(storage, onStorageError);
    this.mode = 'attract';
    this.session = null;
    this.demo = null;
    this.demoBot = null;
    this.demoIndex = 0;
    this.starts = 0;
    this.idleT = 0;
    this.cardT = 0;
    this.cardStep = 0;
    this.entry = freshEntry();
    this.tab = 'day';
    this.report = null;
    this.level = 'normal';              // level of the current or last run
    this.readCount = this.operatorSettings.get().readsPerRun; // reads in the current or last run
    this.ladder = [];                   // today's board when the run started, lowest first
    this.day = this._today();
    this.paused = false;
    this.sessionStarted = false;
    this.sessionElapsed = 0;
  }

  _today() { return this.fixedSeed || dailySeed(new Date(this.now())); }

  // Call once listeners are attached.
  boot() {
    this._newDemo();
    this._setMode('attract');
  }

  // ---------- modes ----------
  _setMode(mode) {
    this.mode = mode;
    this.idleT = 0;
    this.audio.scene(mode);
    this.events.emit('mode', { mode });
    this._live();
  }

  // From the title screen: any level, with the ghost demo. again (PLAY AGAIN): same level, no demo.
  startGame({ level = 'normal', again = false } = {}) {
    if (this.paused || this.mode === 'play') return false;
    this._dropDemo();
    this._dropSession();
    this.day = this._today();
    this.entry = freshEntry();
    this.report = null;
    this.tab = 'day';
    if (!again) this.level = levelId(level);
    this.starts++;
    this.readCount = this.operatorSettings.get().readsPerRun;
    this.ladder = this.topScores().filter((e) => !e.anonymous && e.s > 0).reverse();
    this.sessionElapsed = 0;
    this.operatorStats.start(this.day);
    this.sessionStarted = true;
    const seed = this.fixedSeed || `${this.day}#${this.stats.get(this.day).players}.${this.starts}`;
    this.session = new Session({ seed, level: this.level, demos: !again, readCount: this.readCount });
    this._wire(this.session);
    this.events.emit('session', { session: this.session });
    this._setMode('play');
    this.audio.sfx('intro');
    this.session.start();
    return true;
  }

  toAttract() {
    if (this.mode === 'play') this._finishSession(true);
    this._dropSession();
    this.day = this._today();           // a booth left on overnight rolls over to the new day by itself
    this.entry = freshEntry();
    this.report = null;
    this.tab = 'day';
    this.level = 'normal';
    this.readCount = this.operatorSettings.get().readsPerRun;
    if (!this.demo) this._newDemo();
    this._setMode('attract');
  }

  _dropSession() {
    if (this.session) this.session.dispose();
    this.session = null;
  }

  _finishSession(abandoned) {
    if (!this.sessionStarted) return;
    this.operatorStats.finish(this.day, this.sessionElapsed, abandoned);
    this.sessionStarted = false;
  }

  _dropDemo() {
    if (this.demo) this.demo.dispose();
    this.demo = null;
    this.demoBot = null;
  }

  _newDemo() {
    this._dropDemo();
    const seed = `demo-${this.demoIndex++ % DEMO_SEEDS}`;
    this.demo = new Session({ seed, short: true });
    this.demoBot = new Bot(this.demo, BOTS.good, seed);
    this.events.emit('session', { session: this.demo });
    this.demo.start();
  }

  _wire(session) {
    const ev = session.events;
    const a = this.audio;
    ev.on('phase', ({ phase }) => {
      this.idleT = 0;
      if (phase === 'turn') a.sfx('turn');
      else if (phase === 'outro') a.sfx('runEnd');
    });
    ev.on('wave', ({ card }) => { if (card) a.sfx('intro'); this._live(); });
    ev.on('finale', () => { a.sfx('finale'); this._live(); });
    let passed = 0;                       // names on the ladder left behind in this run
    ev.on('reveal', () => {
      const now = this.ladder.filter((e) => e.s < session.points).length;
      if (now > passed) a.sfx('pass');
      passed = now;
      this._live();
    });
    const sounds = this._sounds();
    for (const type of Object.keys(sounds)) ev.on(type, sounds[type]);
    ev.on('demo', ({ type, payload }) => { if (sounds[type]) sounds[type](payload); }); // the ghost makes the same sounds
    ev.on('over', ({ report }) => this._onOver(report));
  }

  _sounds() {
    const a = this.audio;
    const pan = (x) => x / 960 - 1;
    return {
      read: () => a.sfx('hiss'),
      step: ({ x }) => a.sfx('step', { pan: pan(x) }),
      enterSmoke: () => a.sfx('swallow'),
      beat: ({ n, read }) => a.sfx('beep', { step: 3 - n, heart: !!read.final }),
      now: () => a.sfx('beep', { now: true }),
      ripple: ({ x }) => a.sfx('footstep', { pan: pan(x) }),
      decoy: ({ x }) => a.sfx('breakout', { pan: pan(x) }),
      decoyStep: ({ x }) => a.sfx('step', { pan: pan(x), loud: true }),
      shot: ({ band }) => {
        a.sfx('shot');
        if (band === 'early' || band === 'bait') a.sfx(band);
      },
      reveal: ({ band, streak }) => {
        a.sfx('burst');
        if (band !== 'early' && band !== 'bait') a.sfx(band);
        if (streak >= 3) a.sfx('streak', { n: streak });
      },
    };
  }

  _onOver(report) {
    const t = this.now();
    this._finishSession(false);
    this.stats.addPlayer(this.day, report.readPx, t);
    const configured = readBenchmark(this.storage, this.reportStorageError);
    const benchmark = configured && configured.readsPerRun === report.reads.length
      ? { label: configured.label, score: configured.score, timingMs: configured.timingMs, readPx: configured.readPx }
      : proBotRun(report.seed, report.level, report.reads.length);
    this.report = {
      ...report, date: dailySeed(new Date(t)), event: this.eventName,
      benchmark,
    };
    this.entry.saved = this.leaderboard.add({
      anonymous: true, score: report.score, title: report.title, titleText: titleName(report.title), timingMs: report.timingMs,
      readPx: report.readPx, baited: report.baited, reads: this.readCount, seed: this.day, level: report.level, t,
    });
    this.cardT = 0;
    this.cardStep = 0;
    this._post('over', { seed: this.day });
    this._post('score', { seed: this.day });
    this._setMode('card');
    this.events.emit('card', { report: this.report });
  }

  // ---------- per frame ----------
  tick(dt) {
    if (this.paused) return;
    if (this.mode === 'attract') {
      if (!this.demo) return;
      this.demo.update(dt);
      this.demoBot.act();
      if (!this.demo.active) this._newDemo();
    } else if (this.mode === 'play') {
      this.sessionElapsed += Math.max(0, dt);
      const s = this.session;
      s.update(dt);
      if (this.mode === 'play' && s.phase === 'drill') {
        this.idleT += dt;
        if (this.idleT >= ABANDON_IDLE) this.toAttract(); // they walked away: nothing is saved
      }
    } else {
      this._tickCard(dt);
      this.idleT += dt;
      if (this.idleT >= RESULTS_IDLE) this.toAttract();
    }
  }

  _tickCard(dt) {
    this.cardT += dt;
    const { reads, percent } = this.report;
    const n = reads.length;
    const time = (i) => (i < n ? REPLAY_START + (i * REPLAY_TIME) / n : i === n ? CARD_SCORE : CARD_DONE);
    while (this.cardStep < n + 2 && this.cardT >= time(this.cardStep)) {
      const i = this.cardStep++;
      if (i < n) { if (this.cardT < REPLAY_START + REPLAY_TIME) this.audio.sfx('mark', { band: reads[i].band }); } // silent when skipped
      else if (i === n) this.audio.sfx('sting', { percent });
      else this._post('card', this._pendingCard()); // the second screen shows it too, still without initials
    }
  }

  // Same field names as a leaderboard entry.
  _pendingCard() {
    const { level: l, score: s, title: r, timingMs: m, readPx: d, baited: b } = this.report;
    return { l, s, r, m, d, b };
  }

  get cardReady() { return this.mode === 'card' && this.cardT >= CARD_DONE; }

  // ---------- input ----------
  activity() { if (!this.paused) this.idleT = 0; }

  // A moving mouse means somebody is there. On the card only clicks and keys count: a bumped table must not hold it open.
  moved() { if (!this.paused && this.mode === 'play') this.idleT = 0; }

  // Any left click on the stage. The click that starts a run is consumed here, so it is never a shot.
  pointer(x, y) {
    if (this.paused) return null;
    this.activity();
    if (this.mode === 'attract') { this.startGame(); return null; }
    if (this.mode === 'play') return this.session.click(x, y);
    if (this.cardT >= SKIP_AFTER && this.cardT < CARD_SCORE) this.cardT = CARD_SCORE;
    return null;
  }

  _entryOpen() {
    this.activity();
    return !this.paused && this.cardReady && !this.entry.closed;
  }

  typeLetter(ch) {
    if (!this._entryOpen() || this.entry.letters.length >= 3) return;
    const c = sanitizeInitials(ch);
    if (!c) return;
    this.entry.letters += c[0];
    this.entry.error = '';
    this.audio.sfx('key');
    this.events.emit('entry', this.entry);
  }

  backspace() {
    if (!this._entryOpen()) return;
    this.entry.letters = this.entry.letters.slice(0, -1);
    this.entry.error = '';
    this.events.emit('entry', this.entry);
  }

  submitInitials() {
    if (!this._entryOpen()) return false;
    const e = this.entry;
    const s = e.letters;
    if (s.length < 3) e.error = 'ENTER 3 LETTERS';
    else if (!isAllowedInitials(s)) {
      e.error = 'PICK OTHER INITIALS';
      e.letters = '';
    } else {
      const r = this.report;
      const t = this.now();
      e.saved = e.saved ? this.leaderboard.updateInitials(e.saved.id, s) : null;
      e.rank = this.stats.addSaved(this.day, r.level, r.score, t, this.readCount);
      e.closed = true;
      e.error = '';
      this.audio.sfx('submit');
      this._post('score', { seed: this.day, entryId: e.saved?.id });
    }
    if (e.error) this.audio.sfx('error');
    this.events.emit('entry', e);
    return e.closed;
  }

  skipInitials() {
    if (!this._entryOpen()) return;
    this.entry.closed = true;
    this._post('card', { skipped: true, id: this.entry.saved?.id });
    this.events.emit('entry', this.entry);
  }

  setPaused(paused) {
    const value = !!paused;
    if (value === this.paused) return;
    this.paused = value;
    this.events.emit('paused', { paused: value });
  }

  clearTodayBoard() {
    const cleared = this.leaderboard.clearToday(this.day);
    if (cleared) {
      this._post('score', { seed: this.day });
      this.events.emit('leaderboard', { seed: this.day });
    }
    return cleared;
  }

  setTab(tab) {
    if (this.paused) return;
    this.activity();
    this.tab = tab === 'all' ? 'all' : 'day';
    this.events.emit('tab', { tab: this.tab });
  }

  topScores({ tab = this.tab, level = this.level, n = 10 } = {}) {
    return this.leaderboard.top({ seed: tab === 'day' ? this.day : null, level, reads: this.readCount, n });
  }

  // Who is next to beat with this many points: the lowest name on today's board that is not beaten yet. null: nobody left.
  // A tie is not enough: the earlier run stays ahead.
  rival(points) { return this.ladder.find((e) => e.s >= points) || null; }

  // ---------- second screen ----------
  _post(type, data) {
    if (this.sync) this.sync.post(type, data);
  }

  _live() {
    const drill = this.mode === 'play' && this.session && this.session.phase === 'drill' ? this.session.drill : null;
    const live = {
      seed: this.day, mode: this.mode, level: this.level, reads: this.readCount, wave: drill ? drill.wave : null,
      points: drill ? drill.points : null, finale: !!drill && drill.finale, t: this.now(),
    };
    try { this.storage.setItem(LIVE_KEY, JSON.stringify(live)); } catch { /* full or blocked: the message below still goes out */ }
    this._post('live', live);
  }

  dispose() {
    if (this.mode === 'play') this._finishSession(true);
    this._dropSession();
    this._dropDemo();
    this.events.clear();
  }
}
