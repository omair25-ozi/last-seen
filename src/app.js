// Booth state machine:  attract (bot demo loop) -> play (nine reads) -> card -> attract.
// No DOM and no setTimeout: idle timers are counters advanced by tick(dt), so nothing can leak.
import { Emitter } from './emitter.js';
import { Session } from './session.js';
import { Bot, BOTS, proBotRun } from './bots.js';
import { dailySeed } from './rng.js';
import { createLeaderboard, createDayStats, readBenchmark, sanitizeInitials, isAllowedInitials, LIVE_KEY } from './leaderboard.js';
import { levelId } from './levels.js';
import { RESULTS_IDLE, TAKEHOME_IDLE, ABANDON_IDLE, REPLAY_START, REPLAY_TIME, CARD_SCORE, CARD_DONE, DEFAULT_EVENT } from './config.js';
import { createOperatorSettings, createOperatorStats } from './operator.js';
import { titleName } from './skin.js';

const NULL_AUDIO = { sfx() {}, ensure() {}, scene() {} };
const DEMO_SEEDS = 6;
const SKIP_AFTER = 1; // card seconds before a click may skip the reveal (stops leftover shots)
const AGAIN_AFTER = 0.6; // card seconds between SAVE and PLAY AGAIN: the second click of a double click must not start a run

// closedT: card time when the initials were saved or skipped
const freshEntry = () => ({ letters: '', closed: false, closedT: 0, error: '', saved: null, rank: null });

export class App {
  // seed: a fixed challenge seed (?seed=...). Leave it out for a normal booth day: the TODAY board follows
  // the calendar and every player gets a fresh sequence, so the queue cannot learn the reads by watching.
  // eventName: printed on the card.
  // duel: a run somebody took home (#vs=..., see duel.js). The first run plays the same clouds against its score, and so does a rematch.
  // home: somebody's own phone, not a booth: the card stays until they are done with it.
  // entryDelay: seconds the initials wait longer than at a booth.
  // salt: a few random letters in every seed, so nobody can practise the first runs of the day on another machine.
  constructor({ seed = null, eventName = DEFAULT_EVENT, storage, sync = null, audio = null, now = () => Date.now(), duel = null, home = false, entryDelay = 0, salt = '' }) {
    this.fixedSeed = seed;
    this.eventName = eventName;
    this.duel = duel;
    this.duelDone = false;
    this.duelRun = null;                // the duel this run belongs to
    this.duelTries = 0;
    this.home = home || !!duel;
    this.entryDelay = entryDelay;
    this.salt = salt;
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
    this.cardShown = false;             // the title and the score of this card are out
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

  get duelOpen() { return !!this.duel && !this.duelDone; }

  // A duel that is not won yet can be played again on the same clouds.
  get canRematch() { return this.mode === 'card' && !!this.report.duel && this.report.duel.by <= 0; }

  // This run may leave the booth as a link: it has a name, staff allow it, and it is not a fixed challenge. Those clouds must stay
  // unknown to everybody who still has to play them.
  get takeHome() {
    const { closed, saved } = this.entry;
    return this.mode === 'card' && !this.fixedSeed && closed && !!saved && !saved.anonymous && saved.s > 0 && this.operatorSettings.get().takeHome;
  }
  get idleLimit() { return this.takeHome ? TAKEHOME_IDLE : RESULTS_IDLE; }

  // From the title screen: any level, with the ghost demo. again (PLAY AGAIN): same level, no demo.
  startGame({ level = 'normal', again = false } = {}) {
    if (this.paused || this.mode === 'play') return false;
    const duel = this.duelOpen || (again && this.canRematch) ? this.duel : null;
    this._dropDemo();
    this._dropSession();
    this.day = this._today();
    this.entry = freshEntry();
    this.report = null;
    this.tab = 'day';
    this.duelRun = duel;
    if (duel) this.level = duel.level;
    else if (!again) this.level = levelId(level);
    this.starts++;
    this.readCount = duel ? duel.reads : this.operatorSettings.get().readsPerRun;
    this.ladder = duel ? [{ id: 'duel', i: duel.i, s: duel.s }] : this.topScores().filter((e) => e.s > 0).reverse();
    this.sessionElapsed = 0;
    this.operatorStats.start(this.day);
    this.sessionStarted = true;
    const seed = duel ? duel.seed : this.fixedSeed || `${this.day}#${this.stats.get(this.day).players}.${this.starts}${this.salt}`;
    this.session = new Session({ seed, level: this.level, demos: !again, readCount: this.readCount });
    this._wire(this.session);
    this.events.emit('session', { session: this.session });
    this._setMode('play');
    this.audio.sfx('intro');
    this.session.start();
    return true;
  }

  // PLAY AGAIN and NEXT PLAYER appear where SAVE was, so they sleep for a moment.
  get againReady() { return this.mode === 'card' && this.entry.closed && this.cardT - this.entry.closedT >= AGAIN_AFTER; }
  playAgain() { return !this.paused && this.againReady && this.startGame({ again: true }); }
  nextPlayer() {
    if (this.paused || !this.againReady) return false;
    this.toAttract();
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
    if (this.duelRun) this.duelTries++;
    this.stats.addPlayer(this.day, report.readPx, t);
    const configured = readBenchmark(this.storage, this.reportStorageError);
    const benchmark = configured && configured.readsPerRun === report.reads.length
      ? { label: configured.label, score: configured.score, timingMs: configured.timingMs, readPx: configured.readPx }
      : proBotRun(report.seed, report.level, report.reads.length);
    this.report = {
      ...report, date: dailySeed(new Date(t)), event: this.eventName,
      benchmark,
      duel: this.duelRun && { ...this.duelRun, by: report.score - this.duelRun.s, tries: this.duelTries },
    };
    if (this.duelRun) this.duelDone = true; // the next run has fresh clouds, or it is a rematch
    this.entry.saved = this._save({ anonymous: true }, t);
    this.cardT = 0;
    this.cardStep = 0;
    this.cardShown = false;
    this._setMode('card');               // first, so the second screen knows that this result is still a secret
    this._post('over', { seed: this.day });
    this._post('score', { seed: this.day });
    this.events.emit('card', { report: this.report });
  }

  // This run as a row of the leaderboard. who: { anonymous: true } or { initials }.
  _save(who, t) {
    const { score, title, timingMs, readPx, baited, level, seed: run } = this.report;
    return this.leaderboard.add({ ...who, score, title, titleText: titleName(title), timingMs, readPx, baited, reads: this.readCount, seed: this.day, run, level, t });
  }

  // ---------- per frame ----------
  tick(dt) {
    if (this.paused) return;
    if (this.mode === 'attract') {
      if (!this.demo) return;
      this.demo.update(dt);
      this.demoBot.act();
      if (!this.demo.active) {
        this._newDemo();
        if (this.day !== this._today()) { // midnight on the title screen
          this.day = this._today();
          this._boardsChanged();
        }
      }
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
      if (!this.home && this.idleT >= this.idleLimit) this.toAttract();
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
      else {                             // the second screen shows it too, still without initials
        this.cardShown = true;
        this._live();
        this._post('card', this._pendingCard());
      }
    }
  }

  // Same field names as a leaderboard entry.
  _pendingCard() {
    const { level: l, score: s, title: r, timingMs: m, readPx: d, baited: b } = this.report;
    return { l, s, r, m, d, b };
  }

  get cardReady() { return this.mode === 'card' && this.cardT >= CARD_DONE + this.entryDelay; }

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
    else if (this.cardT >= CARD_DONE && !this.cardReady) this.cardT = CARD_DONE + this.entryDelay; // seen enough: the letters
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
      // staff may have cleared the board in the meantime: then the run is saved again
      e.saved = (e.saved && this.leaderboard.updateInitials(e.saved.id, s)) || this._save({ initials: s }, t);
      e.rank = this.stats.addSaved(this.day, r.level, r.score, t, this.readCount);
      e.closed = true;
      e.closedT = this.cardT;
      e.error = '';
      this.audio.sfx('submit');
      this._live();
      this._post('score', { seed: this.day, entry: e.saved }); // the row itself: the other window may read the storage a little too early
    }
    if (e.error) this.audio.sfx('error');
    this.events.emit('entry', e);
    return e.closed;
  }

  skipInitials() {
    if (!this._entryOpen()) return;
    this.entry.closed = true;
    this.entry.closedT = this.cardT;
    this._live();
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
      this.stats.clearRanks(this.day, this.now());
      this.ladder = [];
      this.entry.rank = null;
      this._post('score', { seed: this.day });
      if (this.mode === 'card') this.events.emit('entry', this.entry);
      this.events.emit('leaderboard', { seed: this.day });
    }
    return cleared;
  }

  // Staff changed the run length. On the title screen the boards follow at once, otherwise after the run.
  readsChanged() {
    if (this.mode !== 'attract') return;
    this.readCount = this.operatorSettings.get().readsPerRun;
    this._boardsChanged();
  }

  _boardsChanged() {
    this._live();
    this.events.emit('leaderboard', { seed: this.day });
  }

  setTab(tab) {
    if (this.paused) return;
    this.activity();
    this.tab = tab === 'all' ? 'all' : 'day';
    this.events.emit('tab', { tab: this.tab });
  }

  topScores({ tab = this.tab, level = this.level, n = 10, also = null } = {}) {
    return this.leaderboard.top({ seed: tab === 'day' ? this.day : null, level, reads: this.readCount, n, also });
  }

  // Who is next to beat with this many points: the lowest name on today's board that is not beaten yet. null: nobody left.
  // A tie is not enough: the earlier run stays ahead.
  rival(points) { return this.ladder.find((e) => e.s >= points) || null; }
  // ... and what the bar says when nobody is left.
  get aheadText() { return this.duelRun ? `AHEAD OF ${this.duelRun.i}` : 'YOU ARE #1'; }

  // ---------- second screen ----------
  _post(type, data) {
    if (this.sync) this.sync.post(type, data);
  }

  // run: the row of the card that is on. shown: its title and score are out. done: its name is saved or skipped.
  _live() {
    const card = this.mode === 'card';
    const drill = this.mode === 'play' && this.session && this.session.phase === 'drill' ? this.session.drill : null;
    const live = {
      seed: this.day, mode: this.mode, level: this.level, reads: this.readCount, wave: drill ? drill.wave : null,
      points: drill ? drill.points : card ? this.report.score : null, finale: !!drill && drill.finale, t: this.now(),
      run: card && this.entry.saved ? this.entry.saved.id : null, shown: card && this.cardShown, done: card && this.entry.closed,
    };
    try { this.storage.setItem(LIVE_KEY, JSON.stringify(live)); } catch { /* full or blocked: the message below still goes out */ }
    this._post('live', live);
  }

  dispose() {
    if (this.mode === 'play') this._finishSession(true);
    this.mode = 'attract';               // the window is closing: the second screen must not wait for this run
    this._live();
    this._dropSession();
    this._dropDemo();
    this.events.clear();
  }
}
