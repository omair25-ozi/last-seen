// Drill 1: FLICK (aim). One target at a time; targets get smaller and die faster.
// Pure logic: advances through update(dt), no DOM, no timers. Positions depend only on the seed.
import { createRng } from './rng.js';
import { W, H, TOP_BAR } from './config.js';
import { LEVELS } from './levels.js';

export const FLICK_TIME = 25;
export const EDGE = 120;                  // keep targets this far from the edges and the top bar
export const HEAD_SHARE = 0.35;           // inner 35% of the radius = headshot
const GAP = 0.16;                         // pause between targets
const FIRST = 0.15;
const MIN_JUMP = 260;                     // consecutive targets are never on top of each other

const lerp = (r, u) => r[0] + (r[1] - r[0]) * u;

export class FlickDrill {
  // cfg: life and radius, each [start, end] of the drill. script: fixed target positions (the ghost demo).
  constructor({ seed, duration = FLICK_TIME, cfg = LEVELS.normal.flick, script = null, emit = () => {} }) {
    this.kind = 'flick';
    this.cfg = cfg;
    this.script = script;
    this.rng = createRng(`${seed}|flick`);
    this.duration = duration;
    this.emit = emit;
    this.t = 0;
    this.points = 0;
    this.done = false;
    this.target = null;
    this.nextAt = FIRST;
    this.last = { x: W / 2, y: H / 2 };
    this.records = [];                    // one per target that was hit or expired
    this.misses = 0;                      // clicks that hit nothing
    this.spawned = 0;
  }

  get progress() {
    return Math.min(1, this.t / this.duration);
  }

  _spawn(at) {
    const u = Math.min(1, at / this.duration);
    let [x, y] = this.script ? this.script[this.spawned] : [0, 0];
    if (!this.script) do {
      x = this.rng.range(EDGE, W - EDGE);
      y = this.rng.range(TOP_BAR + EDGE, H - EDGE);
    } while (Math.hypot(x - this.last.x, y - this.last.y) < MIN_JUMP);
    this.target = { id: this.spawned++, x, y, r: lerp(this.cfg.radius, u), life: lerp(this.cfg.life, u), born: at };
    this.last = this.target;
    this.emit('spawn', { target: this.target });
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    // Spawn and expiry happen at exact times, not at frame times, so frame rate cannot change the drill.
    for (;;) {
      const g = this.target;
      if (g && this.t >= g.born + g.life && g.born + g.life <= this.duration) {
        this.target = null;
        this.nextAt = g.born + g.life + GAP;
        this.records.push({ id: g.id, result: 'expired', ms: null, dist: null, head: false });
        this.emit('expired', { target: g });
      } else if (!g && this.t >= this.nextAt && this.nextAt < this.duration - 0.35 && !(this.script && this.spawned >= this.script.length)) {
        this._spawn(this.nextAt);
      } else break;
    }
    if (this.t >= this.duration) {
      this.target = null;                 // a target still alive at the bell counts for nothing
      this.done = true;
    }
  }

  click(x, y) {
    if (this.done) return null;
    const g = this.target;
    const d = g ? Math.hypot(x - g.x, y - g.y) : Infinity;
    if (!g || d > g.r) {
      this.misses++;
      const shot = { drill: 'flick', kind: 'miss', x, y, points: 0, label: 'MISS' };
      this.emit('shot', shot);
      return shot;
    }
    const ms = (this.t - g.born) * 1000;
    const head = d <= g.r * HEAD_SHARE;
    const points = 100 + Math.round(100 * Math.max(0, 1 - ms / 1000 / g.life)) + (head ? 50 : 0);
    this.points += points;
    this.records.push({ id: g.id, result: 'hit', ms, dist: d, head });
    this.target = null;
    this.nextAt = this.t + GAP;
    const shot = { drill: 'flick', kind: 'hit', x, y, tx: g.x, ty: g.y, r: g.r, head, ms, points, label: head ? 'HEADSHOT' : '' };
    this.emit('shot', shot);
    return shot;
  }

  result() {
    const hits = this.records.filter((r) => r.result === 'hit');
    const expired = this.records.length - hits.length;
    const tries = hits.length + this.misses + expired;
    const sumMs = hits.reduce((a, r) => a + r.ms, 0);
    return {
      hits: hits.length,
      misses: this.misses,
      expired,
      headshots: hits.filter((r) => r.head).length,
      accuracy: tries ? hits.length / tries : 0,
      headShare: hits.length ? hits.filter((r) => r.head).length / hits.length : 0,
      sumMs,
      avgMs: hits.length ? sumMs / hits.length : null,
      points: this.points,
    };
  }
}
