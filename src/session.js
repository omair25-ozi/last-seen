// One fan's run: FLICK -> SMOKE -> HOLD, each as
//   intro card -> (first run: ghost demo -> YOUR TURN) -> 3-2-1-GO -> drill -> short outro.
// No DOM, no timers: everything advances through update(dt), so it runs identically in Node tests.
import { Emitter } from './emitter.js';
import { FlickDrill } from './flick.js';
import { SmokeDrill } from './smoke.js';
import { HoldDrill } from './hold.js';
import { Demo } from './demo.js';
import { scoutingReport } from './ratings.js';
import { LEVELS, levelId } from './levels.js';
import { DRILLS, INTRO_TIME, TURN_TIME, COUNT_TIME, COUNT_BEATS, OUTRO_TIME } from './config.js';

export class Session {
  // demos: show the ghost demo before each drill. short: the trimmed version the attract screen loops.
  constructor({ seed, level = 'normal', demos = false, short = false }) {
    this.seed = String(seed);
    this.level = levelId(level);
    this.demos = demos;
    this.short = short;
    this.events = new Emitter();
    this.drillIndex = -1;
    this.drill = null;
    this.demo = null;
    this.phase = 'idle';
    this.phaseT = 0;
    this.points = 0;                      // points from finished drills
    this.results = {};
    this.report = null;
    this.emit = (type, payload) => this.events.emit(type, payload);
  }

  get kind() { return DRILLS[this.drillIndex] || null; }
  get active() { return this.phase !== 'idle' && this.phase !== 'over'; }
  get totalPoints() { return this.points + (this.drill && !this.results[this.kind] ? this.drill.points : 0); }

  start() { this._intro(0); }

  _make(kind) {
    const base = { seed: this.seed, emit: this.emit, cfg: LEVELS[this.level][kind] };
    if (kind === 'flick') return new FlickDrill(this.short ? { ...base, duration: 7 } : base);
    if (kind === 'smoke') return new SmokeDrill(this.short ? { ...base, pick: [0, 2] } : base);
    return new HoldDrill(this.short ? { ...base, duration: 9, count: 3 } : base);
  }

  _intro(i) {
    this.drillIndex = i;
    this.drill = this._make(DRILLS[i]);
    this._phase('intro');
    this.emit('intro', { kind: this.kind, index: i });
  }

  _phase(p) {
    this.phase = p;
    this.phaseT = 0;
    this.beats = 0;
    this.demo = p === 'demo' ? new Demo(this.kind, this.emit) : null;
    this.emit('phase', { phase: p, kind: this.kind });
  }

  update(dt) {
    if (!this.active) return;
    dt = Math.max(0, Math.min(dt, 0.1));
    this.phaseT += dt;
    if (this.phase === 'intro') {
      if (this.phaseT >= INTRO_TIME) this._phase(this.demos ? 'demo' : 'count');
    } else if (this.phase === 'demo') {
      this.demo.update(dt);
      if (this.demo.done) this._phase('turn');
    } else if (this.phase === 'turn') {
      if (this.phaseT >= TURN_TIME) this._phase('count');
    } else if (this.phase === 'count') {
      while (this.beats < COUNT_BEATS && this.phaseT >= (this.beats * COUNT_TIME) / COUNT_BEATS) {
        this.beats++;
        this.emit('count', { left: COUNT_BEATS - this.beats });
      }
      if (this.phaseT >= COUNT_TIME) this._phase('drill');
    } else if (this.phase === 'drill') {
      this.drill.update(dt);
      if (this.drill.done) {
        this.results[this.kind] = this.drill.result();
        this.points += this.drill.points;
        this._phase('outro');
      }
    } else if (this.phase === 'outro' && this.phaseT >= OUTRO_TIME) {
      if (this.drillIndex + 1 < DRILLS.length) this._intro(this.drillIndex + 1);
      else {
        this._phase('over');
        this.report = { seed: this.seed, ...scoutingReport(this.results, this.level) };
        this.emit('over', { report: this.report });
      }
    }
  }

  // Stage-space click. A click during the ghost demo skips it. Only clicks while a drill is running are shots.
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
