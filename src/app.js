// Booth state machine:  attract (bot demo loop) -> play (three drills) -> card -> attract.
// No DOM and no setTimeout: idle timers are counters advanced by tick(dt), so nothing can leak.
import { Emitter } from './emitter.js';
import { Session } from './session.js';
import { Bot, BOTS } from './bots.js';
import { dailySeed } from './rng.js';
import { createLeaderboard, createDayStats, readBenchmark, sanitizeInitials, isAllowedInitials, LIVE_KEY } from './leaderboard.js';
import { levelId } from './levels.js';
import { RESULTS_IDLE, ABANDON_IDLE, CARD_BARS, CARD_OVR, CARD_DONE } from './config.js';

const NULL_AUDIO = { sfx() {}, ensure() {}, scene() {} };
const DEMO_SEEDS = 6;
const SKIP_AFTER = 1; // card seconds before a click may skip the reveal (stops leftover drill clicks)

const freshEntry = () => ({ letters: '', closed: false, error: '', saved: null, rank: null });

export class App {
  // seed: a fixed challenge seed (?seed=...). Leave it out for a normal booth day: the TODAY board follows
  // the calendar and every player gets a fresh sequence, so the queue cannot learn the fakes by watching.
  constructor({ seed = null, storage, sync = null, audio = null, now = () => Date.now() }) {
    this.fixedSeed = seed;
    this.storage = storage;
    this.sync = sync;
    this.audio = audio || NULL_AUDIO;
    this.now = now;
    this.events = new Emitter();
    this.leaderboard = createLeaderboard(storage);
    this.stats = createDayStats(storage);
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
    this.day = this._today();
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

  // From the title screen: any level, with the ghost demos. again (PLAY AGAIN): same level, no demos.
  startGame({ level = 'normal', again = false } = {}) {
    if (this.mode === 'play') return false;
    this._dropDemo();
    this._dropSession();
    this.day = this._today();
    this.entry = freshEntry();
    this.report = null;
    this.tab = 'day';
    if (!again) this.level = levelId(level);
    this.starts++;
    const seed = this.fixedSeed || `${this.day}#${this.stats.get(this.day).players}.${this.starts}`;
    this.session = new Session({ seed, level: this.level, demos: !again });
    this._wire(this.session);
    this.events.emit('session', { session: this.session });
    this._setMode('play');
    this.audio.sfx('start');
    this.session.start();
    return true;
  }

  toAttract() {
    this._dropSession();
    this.day = this._today();           // a booth left on overnight rolls over to the new day by itself
    this.entry = freshEntry();
    this.report = null;
    this.tab = 'day';
    this.level = 'normal';
    if (!this.demo) this._newDemo();
    this._setMode('attract');
  }

  _dropSession() {
    if (this.session) this.session.dispose();
    this.session = null;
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
    ev.on('intro', () => { a.sfx('intro'); this._live(); });
    ev.on('phase', ({ phase }) => {
      this.idleT = 0;
      if (phase === 'turn') a.sfx('turn');
      else if (phase === 'outro') a.sfx('drillEnd');
    });
    ev.on('count', ({ left }) => a.sfx('beep', { step: 3 - left, now: left === 0 }));
    const drill = this._drillSounds();
    for (const type of Object.keys(drill)) ev.on(type, drill[type]);
    ev.on('demo', ({ type, payload }) => { if (drill[type]) drill[type](payload); }); // the ghost makes the same sounds
    ev.on('over', ({ report }) => this._onOver(report));
  }

  _drillSounds() {
    const a = this.audio;
    return {
      spawn: () => a.sfx('spawn'),
      expired: () => a.sfx('whiff'),
      read: () => a.sfx('hiss'),
      enterSmoke: () => a.sfx('swallow'),
      beat: ({ n }) => a.sfx('beep', { step: 3 - n }),
      now: () => a.sfx('beep', { now: true }),
      ripple: ({ x }) => a.sfx('footstep', { pan: x / 960 - 1 }),
      reveal: () => a.sfx('burst'),
      tell: ({ event }) => a.sfx(event.steps ? 'footstep' : 'flicker', { pan: 0.3 }),
      peek: () => a.sfx('peek'),
      missed: () => a.sfx('miss'),
      shot: (s) => {
        a.sfx('shot');
        if (s.kind === 'hit') a.sfx('hit', { big: s.label === 'HEADSHOT' || s.label === 'BULLSEYE' });
        else if (s.kind === 'miss' || s.kind === 'late') a.sfx('miss');
        else if (s.kind === 'early') a.sfx('early');
        else a.sfx('baited');
      },
    };
  }

  _onOver(report) {
    const t = this.now();
    this.stats.addPlayer(this.day, report.stats.reactionMs, t);
    this.report = { ...report, benchmark: readBenchmark(this.storage) };
    this.cardT = 0;
    this.cardStep = 0;
    this._post('over', { seed: this.day });
    this._setMode('card');
    this.events.emit('card', { report: this.report });
  }

  // ---------- per frame ----------
  tick(dt) {
    if (this.mode === 'attract') {
      if (!this.demo) return;
      this.demo.update(dt);
      this.demoBot.act();
      if (!this.demo.active) this._newDemo();
    } else if (this.mode === 'play') {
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
    const times = [...CARD_BARS, CARD_OVR, CARD_DONE];
    while (this.cardStep < times.length && this.cardT >= times[this.cardStep]) {
      const n = this.cardStep++;
      if (n < 3) this.audio.sfx('bar', { n });
      else if (n === 3) this.audio.sfx('sting', { ovr: this.report.ovr });
      else this._post('card', this._pendingCard()); // the second screen shows it too, still without initials
    }
  }

  // Same field names as a leaderboard entry.
  _pendingCard() {
    const { level: l, ovr: o, role: r, ratings: g } = this.report;
    return { l, o, r, g: [g.aim, g.sense, g.discipline] };
  }

  get cardReady() { return this.mode === 'card' && this.cardT >= CARD_DONE; }

  // ---------- input ----------
  activity() { this.idleT = 0; }

  // Any left click on the stage. The click that starts a run is consumed here, so it is never a shot.
  pointer(x, y) {
    this.activity();
    if (this.mode === 'attract') { this.startGame(); return null; }
    if (this.mode === 'play') return this.session.click(x, y);
    if (this.cardT >= SKIP_AFTER && this.cardT < CARD_OVR) this.cardT = CARD_OVR;
    return null;
  }

  _entryOpen() {
    this.activity();
    return this.cardReady && !this.entry.closed;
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
      e.saved = this.leaderboard.add({ initials: s, ovr: r.ovr, points: r.points, role: r.role, ratings: r.ratings, seed: this.day, level: r.level, t });
      e.rank = this.stats.addSaved(this.day, r.level, r.ovr, r.points, t);
      e.closed = true;
      e.error = '';
      this.audio.sfx('submit');
      this._post('score', { seed: this.day });
    }
    if (e.error) this.audio.sfx('error');
    this.events.emit('entry', e);
    return e.closed;
  }

  skipInitials() {
    if (!this._entryOpen()) return;
    this.entry.closed = true;
    this._post('card', null);
    this.events.emit('entry', this.entry);
  }

  setTab(tab) {
    this.activity();
    this.tab = tab === 'all' ? 'all' : 'day';
    this.events.emit('tab', { tab: this.tab });
  }

  topScores({ tab = this.tab, level = this.level, n = 10 } = {}) {
    return this.leaderboard.top({ seed: tab === 'day' ? this.day : null, level, n });
  }

  // ---------- second screen ----------
  _post(type, data) {
    if (this.sync) this.sync.post(type, data);
  }

  _live() {
    const live = { seed: this.day, mode: this.mode, level: this.level, drill: this.mode === 'play' && this.session ? this.session.kind : null, t: this.now() };
    try { this.storage.setItem(LIVE_KEY, JSON.stringify(live)); } catch { /* full or blocked: the message below still goes out */ }
    this._post('live', live);
  }

  dispose() {
    this._dropSession();
    this._dropDemo();
    this.events.clear();
  }
}
