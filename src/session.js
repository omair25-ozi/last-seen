// One fan's run:  intro -> (first run: ghost demo -> YOUR TURN) -> nine reads in three waves -> outro.
// No DOM, no timers: everything advances through update(dt), so it runs identically in Node tests.
import { Emitter } from './emitter.js';
import { SmokeDrill } from './smoke.js';
import { Demo } from './demo.js';
import { runReport } from './results.js';
import { LEVELS, levelId } from './levels.js';
import { INTRO_TIME, HERO_TIME, TURN_TIME, OUTRO_TIME } from './config.js';

// Attract footage: a straight run, a trick and a decoy, if possible the one of the last cloud.
const TEASER = (reads) => [reads[1], reads[3], reads.findLast((r) => r.decoy)];

export class Session {
  // demos: show the ghost demo first. short: the trimmed version the attract screen loops.
  constructor({ seed, level = 'normal', demos = false, short = false, readCount = 9 }) {
    this.seed = String(seed);
    this.level = levelId(level);
    this.demos = demos;
    this.short = short;
    this.events = new Emitter();
    this.emit = (type, payload) => this.events.emit(type, payload);
    this.drill = new SmokeDrill({ seed: this.seed, emit: this.emit, cfg: LEVELS[this.level], pick: short ? TEASER : null, readCount });
    this.demo = null;
    this.phase = 'idle';
    this.phaseT = 0;
    this.report = null;
  }

  get active() { return this.phase !== 'idle' && this.phase !== 'over'; }
  get points() { return this.drill.points; }
  get wave() { return this.drill.wave; }

  start() { this._phase('intro'); }

  _phase(p) {
    this.phase = p;
    this.phaseT = 0;
    this.demo = p === 'demo' ? new Demo(this.emit) : null;
    this.emit('phase', { phase: p });
  }

  update(dt) {
    if (!this.active) return;
    dt = Math.max(0, Math.min(dt, 0.1));
    this.phaseT += dt;
    if (this.phase === 'intro') {
      if (this.phaseT >= (this.short ? HERO_TIME : INTRO_TIME)) this._phase(this.demos ? 'demo' : 'drill');
    } else if (this.phase === 'demo') {
      this.demo.update(dt);
      if (this.demo.done) this._phase('turn');
    } else if (this.phase === 'turn') {
      if (this.phaseT >= TURN_TIME) this._phase('drill');
    } else if (this.phase === 'drill') {
      this.drill.update(dt);
      if (this.drill.done) this._phase('outro');
    } else if (this.phase === 'outro' && this.phaseT >= OUTRO_TIME) {
      this._phase('over');
      this.report = { seed: this.seed, ...runReport(this.drill.records, this.drill.points, this.level) };
      this.emit('over', { report: this.report });
    }
  }

  // Stage-space click. A click during the ghost demo skips it. Only clicks while the reads are running are shots.
  click(x, y) {
    if (this.phase === 'demo') this._phase('turn');
    return this.phase === 'drill' ? this.drill.click(x, y) : null;
  }

  dispose() {
    this.events.clear();
    this.phase = 'idle';
    this.demo = null;
  }
}
