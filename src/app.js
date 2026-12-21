// Booth-level state machine:  attract (demo loop) -> play -> results -> attract.
// No DOM and no setTimeout: idle timers are counters advanced by tick(dt), so nothing can leak.
import { Emitter } from './emitter.js';
import { Game } from './game.js';
import { createRng } from './rng.js';
import { publicView, predictHuman } from './players.js';
import { createLeaderboard, createCrowd, sanitizeInitials, isAllowedInitials, BLOCKED } from './leaderboard.js';
import { RESULTS_IDLE, REVEAL_TIME } from './config.js';

const NULL_AUDIO = { sfx() {}, ensure() {} };
const DEMO_SEEDS = 6;

function freshEntry() {
  return { letters: '', submitted: false, skipped: false, error: '', entry: null };
}

export class App {
  constructor({ seed, storage, sync = null, audio = null, now = () => Date.now() }) {
    this.seed = String(seed);
    this.storage = storage;
    this.sync = sync;
    this.audio = audio || NULL_AUDIO;
    this.now = now;
    this.events = new Emitter();
    this.leaderboard = createLeaderboard(storage);
    this.crowd = createCrowd(storage);
    this.mode = 'attract';
    this.game = null;
    this.demo = null;
    this.demoIndex = 0;
    this.demoPlan = null;
    this.demoRng = createRng('demo-ai');
    this.idleT = 0;
    this.entry = freshEntry();
    this.tab = 'day';
    this.summary = null;
    this.gamesPlayed = 0;
    this._newDemo();
  }

  // ---------- modes ----------
  _setMode(mode) {
    this.mode = mode;
    this.idleT = 0;
    this.events.emit('mode', { mode });
    this._live();
  }

  startGame() {
    if (this.mode === 'play') return false;
    this._disposeGame();
    this._disposeDemo();
    this.entry = freshEntry();
    this.summary = null;
    this.tab = 'day';
    this.game = new Game({ seed: this.seed });
    this._wireGame(this.game);
    this._setMode('play');
    this.audio.sfx('start');
    this.game.start();
    return true;
  }

  toAttract() {
    this._disposeGame();
    this.entry = freshEntry();
    this.summary = null;
    this.tab = 'day';
    if (!this.demo) this._newDemo();
    this._setMode('attract');
  }

  _disposeGame() {
    if (this.game) this.game.dispose();
    this.game = null;
  }

  _disposeDemo() {
    if (this.demo) this.demo.dispose();
    this.demo = null;
    this.demoPlan = null;
  }

  _wireGame(game) {
    const ev = game.events;
    const a = this.audio;
    ev.on('roundStart', ({ index }) => { a.sfx('round'); this.events.emit('roundStart', { index, round: game.round }); this._live(); });
    ev.on('visible', () => a.sfx('appear'));
    ev.on('blip', () => a.sfx('blip'));
    ev.on('fog', ({ round }) => { a.sfx('fog'); this.events.emit('fog', { round }); });
    ev.on('tick', ({ left }) => a.sfx('tick', { left }));
    ev.on('ping', ({ ping }) => a.sfx('ping', { pan: ping.pan }));
    ev.on('ringClosed', () => a.sfx('ringClosed'));
    ev.on('result', ({ result, round }) => {
      if (result.late) a.sfx('late');
      else { a.sfx('lock'); a.sfx('grade', { grade: result.grade, streak: result.streak, delay: 0.55 }); }
      if (result.click) {
        this.crowd.addClick(this.seed, round.index, result.click.x, result.click.y, result.points, this.now());
        this._post('click', { seed: this.seed, round: round.index, x: result.click.x, y: result.click.y, points: result.points });
      }
      this.events.emit('result', { result, round });
      this._live();
    });
    ev.on('over', ({ summary }) => this._onOver(summary));
  }

  _onOver(summary) {
    this.gamesPlayed++;
    this.crowd.addTotal(this.seed, summary.total, this.now());
    this.summary = {
      ...summary,
      position: this.leaderboard.positionFor(summary.total, this.seed),
      percentile: this.crowd.percentile(this.seed, summary.total),
    };
    this.audio.sfx('over', { rank: summary.rank });
    this._post('over', { seed: this.seed, total: summary.total });
    this._setMode('results');
    this.events.emit('over', { summary: this.summary });
  }

  // ---------- per-frame ----------
  tick(dt) {
    if (this.mode === 'attract') this._tickDemo(dt);
    else if (this.mode === 'play' && this.game) this.game.update(dt);
    else if (this.mode === 'results') {
      this.idleT += dt;
      if (this.idleT >= RESULTS_IDLE) this.toAttract();
    }
  }

  _newDemo() {
    this._disposeDemo();
    this.demo = new Game({ seed: `demo-${this.demoIndex % DEMO_SEEDS}` });
    this.demoIndex++;
    this.demo.events.on('fog', ({ round }) => {
      let at = round.tVis + round.tHid * this.demoRng.range(0.65, 0.95);
      if (round.ping) at = Math.max(at, round.ping.t + 0.15);
      const p = predictHuman(publicView(round), this.demoRng, { distanceSd: 0.1, jitter: 12, readTells: 0.85 });
      this.demoPlan = { at, x: p.x, y: p.y };
    });
    this.demo.start();
  }

  _tickDemo(dt) {
    const d = this.demo;
    if (!d) return;
    d.update(dt);
    if (d.phase === 'fog' && this.demoPlan && d.roundT >= this.demoPlan.at) {
      d.click(this.demoPlan.x, this.demoPlan.y);
      this.demoPlan = null;
    }
    if (d.phase === 'reveal' && d.phaseT >= REVEAL_TIME - 0.6 && d.roundIndex >= 3) {
      // keep the attract loop short: show a few rounds, then restart on a fresh demo seed
      this._newDemo();
    } else if (d.phase === 'over') this._newDemo();
  }

  // ---------- input ----------
  activity() {
    this.idleT = 0;
  }

  // Map-space click during play.
  pointer(x, y) {
    this.activity();
    if (this.mode === 'play' && this.game) {
      return this.game.click(x, y);
    }
    return false;
  }

  typeLetter(ch) {
    this.activity();
    if (this.mode !== 'results' || this.entry.submitted) return;
    const c = sanitizeInitials(ch);
    if (!c) return;
    if (this.entry.letters.length >= 3) return;
    this.entry.letters += c[0];
    this.entry.error = '';
    this.audio.sfx('key');
    this.events.emit('entry', this.entry);
  }

  backspace() {
    this.activity();
    if (this.mode !== 'results' || this.entry.submitted) return;
    this.entry.letters = this.entry.letters.slice(0, -1);
    this.entry.error = '';
    this.events.emit('entry', this.entry);
  }

  submitInitials() {
    this.activity();
    if (this.mode !== 'results' || this.entry.submitted || !this.summary) return false;
    const s = this.entry.letters;
    if (s.length < 3) {
      this.entry.error = 'Enter 3 letters';
    } else if (BLOCKED.has(s) || !isAllowedInitials(s)) {
      this.entry.error = 'Pick other initials';
      this.entry.letters = '';
    } else {
      const entry = this.leaderboard.add({ initials: s, score: this.summary.total, seed: this.seed, t: this.now() });
      if (entry) {
        this.entry.submitted = true;
        this.entry.entry = entry;
        this.entry.error = '';
        this.audio.sfx('submit');
        this._post('score', { seed: this.seed, initials: s, score: entry.s });
      }
    }
    if (this.entry.error) this.audio.sfx('error');
    this.events.emit('entry', this.entry);
    return this.entry.submitted;
  }

  skipInitials() {
    this.activity();
    if (this.mode !== 'results' || this.entry.submitted) return;
    this.entry.skipped = true;
    this.entry.submitted = true;
    this.events.emit('entry', this.entry);
  }

  setTab(tab) {
    this.activity();
    this.tab = tab === 'all' ? 'all' : 'day';
    this.events.emit('tab', { tab: this.tab });
  }

  topScores(tab = this.tab) {
    return this.leaderboard.top({ seed: tab === 'day' ? this.seed : null, n: 10 });
  }

  // ---------- second screen ----------
  _post(type, data) {
    if (this.sync) this.sync.post(type, data);
  }

  _live() {
    const g = this.game;
    this._post('live', {
      seed: this.seed,
      mode: this.mode,
      round: g && this.mode === 'play' ? g.roundIndex : null,
      total: g ? g.total : 0,
    });
  }

  dispose() {
    this._disposeGame();
    this._disposeDemo();
    this.events.clear();
  }
}
