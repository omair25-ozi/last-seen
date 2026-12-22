// Drill 2: READ THE SMOKE (game sense). An enemy runs into smoke; after 3-2-1 shoot where it is now.
// Every read is generated up front from the seed. Enemy position is a pure function of time.
import { createRng } from './rng.js';
import { W } from './config.js';

export const WATCH = 1.0;                 // enemy runs in the open
export const ENTER = 0.1;                 // smoke swallows it before the count starts
export const BEAT = 0.45;                 // 3 - 2 - 1
export const NOW_WINDOW = 0.7;            // time to shoot after NOW
export const REVEAL = 0.8;
export const GAP = 0.2;
export const T_COUNT = WATCH + ENTER;
export const T_NOW = T_COUNT + 3 * BEAT;
export const T_LATE = T_NOW + NOW_WINDOW;
export const BULLSEYE_PX = 30;
export const CLOSE_PX = 90;
export const READS = 6;
export const ERROR_CAP = 320;             // early, late and very wild reads count as this much error

export const SLOW_FROM = WATCH - 0.5;     // read 5: starts braking in the open...
export const SLOW_STOP = WATCH + 0.8;     // ...and stands still inside the smoke
export const TURN_AT = WATCH + 0.45;      // read 6: turns here, with a footstep ripple at the smoke edge

const PLAN = [
  { type: 'straight', ghost: 0.35, speed: [240, 285] },
  { type: 'straight', ghost: 0.15, speed: [300, 350] },
  { type: 'straight', ghost: 0, speed: [370, 430] },
  { type: 'straight', ghost: 0, speed: [470, 520] },
  { type: 'slow', ghost: 0, speed: [360, 420] },
  { type: 'turn', ghost: 0, speed: [195, 215] },
];
const BOX = { x0: 90, x1: W - 90, y0: 310, y1: 880 }; // running lanes; smoke may spill past this

// Distance run along the first heading after t seconds.
function runDist(read, t) {
  if (read.type !== 'slow' || t <= SLOW_FROM) return read.speed * t;
  const T = SLOW_STOP - SLOW_FROM;
  const k = Math.min(t, SLOW_STOP) - SLOW_FROM;
  return read.speed * (SLOW_FROM + k - (k * k) / (2 * T));
}

export function enemyAt(read, t) {
  const { x, y, angle, type } = read;
  if (type === 'turn' && t > TURN_AT) {
    const s0 = read.speed * TURN_AT;
    const s1 = read.speed * (t - TURN_AT);
    return {
      x: x + Math.cos(angle) * s0 + Math.cos(read.angle2) * s1,
      y: y + Math.sin(angle) * s0 + Math.sin(read.angle2) * s1,
      angle: read.angle2, moving: true,
    };
  }
  const s = runDist(read, t);
  return { x: x + Math.cos(angle) * s, y: y + Math.sin(angle) * s, angle, moving: !(type === 'slow' && t >= SLOW_STOP) };
}

// Position in the smoke's own axes, scaled so that 1 = the edge of the cloud.
export function smokeDepth(smoke, px, py) {
  const dx = px - smoke.x, dy = py - smoke.y;
  const c = Math.cos(smoke.rot), s = Math.sin(smoke.rot);
  return Math.hypot((dx * c + dy * s) / smoke.a, (-dx * s + dy * c) / smoke.b);
}

function edgePoint(smoke, px, py, angle) {
  let lo = 0, hi = 2000;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (smokeDepth(smoke, px + Math.cos(angle) * m, py + Math.sin(angle) * m) < 1) lo = m; else hi = m;
  }
  return { x: px + Math.cos(angle) * lo, y: py + Math.sin(angle) * lo };
}

function makeRead(plan, index, rng) {
  const speed = rng.range(plan.speed[0], plan.speed[1]);
  const full = speed * T_LATE;            // the run if it never braked or turned: the smoke is sized for this,
  const turn = plan.type === 'turn';      // so its shape never gives the trick away
  const maxTilt = turn ? 0.08 : Math.min(0.5, Math.asin(Math.min(1, (BOX.y1 - BOX.y0) / full)));
  const tilt = rng.range(-maxTilt, maxTilt);
  const dir = rng.chance(0.5) ? 1 : -1;
  const angle = dir > 0 ? tilt : Math.PI - tilt;
  const dx = Math.cos(angle) * full, dy = Math.sin(angle) * full;
  const x = rng.range(BOX.x0 + Math.max(0, -dx), BOX.x1 - Math.max(0, dx));
  const y = turn
    ? rng.range(570, 630)
    : rng.range(BOX.y0 + Math.max(0, -dy), BOX.y1 - Math.max(0, dy));
  const read = { index, type: plan.type, ghost: plan.ghost, speed, x, y, angle, angle2: angle, ripple: null };
  if (turn) read.angle2 = angle + (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 0.95);

  const enter = enemyAt(read, WATCH);
  const b = turn ? 370 : rng.range(190, 235);
  const off = turn ? 0 : rng.range(-35, 35); // the run does not always cut the cloud through its middle
  const k = Math.sqrt(1 - (off / b) ** 2);
  const a = (speed * (T_LATE - WATCH) + rng.range(100, 200)) / (2 * k);
  read.smoke = {
    x: enter.x + Math.cos(angle) * a * k - Math.sin(angle) * off,
    y: enter.y + Math.sin(angle) * a * k + Math.cos(angle) * off,
    a, b, rot: angle, seed: rng.int(0, 1e9),
  };
  if (turn) {
    const p = enemyAt(read, TURN_AT);
    read.ripple = edgePoint(read.smoke, p.x, p.y, read.angle2);
  }
  return read;
}

export function generateReads(seed, plan = PLAN) {
  const rng = createRng(`${seed}|smoke`);
  return plan.map((p, i) => makeRead(p, i, rng));
}

export function readPoints(error) {
  if (error < BULLSEYE_PX) return 1000;
  if (error < CLOSE_PX) return Math.round(800 - 400 * ((error - BULLSEYE_PX) / (CLOSE_PX - BULLSEYE_PX)));
  return Math.max(0, Math.round(300 * (1 - (error - CLOSE_PX) / 200)));
}

export class SmokeDrill {
  constructor({ seed, reads = null, emit = () => {} }) {
    this.kind = 'smoke';
    this.reads = generateReads(seed, reads ? reads.map((i) => PLAN[i]) : PLAN);
    this.emit = emit;
    this.points = 0;
    this.done = false;
    this.records = [];
    this._begin(0);
  }

  _begin(i) {
    this.index = i;
    this.rt = 0;                          // time inside this read
    this.beats = 0;
    this.open = false;                    // true between NOW and the shot / TOO LATE
    this.early = false;
    this.entered = false;
    this.stepped = false;
    this.revealAt = null;                 // read time at which the smoke burst
    this.outcome = null;
  }

  get read() { return this.reads[this.index]; }
  get phase() {
    if (this.revealAt !== null) return 'reveal';
    if (this.rt < T_COUNT) return 'watch';
    return this.rt < T_NOW ? 'count' : 'now';
  }
  get progress() {
    const full = T_LATE + REVEAL + GAP;
    const here = this.revealAt === null ? this.rt : T_LATE + (this.rt - this.revealAt);
    return Math.min(1, (this.index + Math.min(1, here / full)) / this.reads.length);
  }
  // Where the enemy is drawn: frozen at the moment the smoke burst.
  enemy() { return enemyAt(this.read, this.revealAt === null ? this.rt : this.revealAt); }

  update(dt) {
    if (this.done) return;
    this.rt += dt;
    const r = this.read;
    if (this.revealAt === null) {
      if (!this.entered && this.rt >= WATCH) { this.entered = true; this.emit('enterSmoke', { read: r }); }
      if (!this.stepped && r.ripple && this.rt >= TURN_AT) { this.stepped = true; this.emit('ripple', { read: r, ...r.ripple }); }
      while (this.beats < 3 && this.rt >= T_COUNT + this.beats * BEAT) {
        this.emit('beat', { n: 3 - this.beats, read: r });
        this.beats++;
      }
      if (this.rt >= T_NOW && !this.open) {
        this.open = true;
        if (this.early) { this._reveal(T_NOW, null); return; }
        this.emit('now', { read: r });
      }
      if (this.rt >= T_LATE) this._reveal(T_LATE, null);
    } else if (this.rt >= this.revealAt + REVEAL + GAP) {
      const over = this.rt - (this.revealAt + REVEAL + GAP);
      if (this.index + 1 >= this.reads.length) { this.done = true; return; }
      this._begin(this.index + 1);
      this.rt = over;
      this.emit('read', { read: this.read });
    }
  }

  click(x, y) {
    if (this.done || this.revealAt !== null || this.early) return null;
    if (this.rt < T_NOW) {
      this.early = true;                  // the read plays on, so the player still sees where it went
      const shot = { drill: 'smoke', kind: 'early', x, y, points: 0, label: 'TOO EARLY' };
      this.emit('shot', shot);
      return shot;
    }
    return this._reveal(this.rt, { x, y });
  }

  _reveal(at, click) {
    const e = enemyAt(this.read, at);
    this.revealAt = at;
    const error = click ? Math.hypot(click.x - e.x, click.y - e.y) : null;
    let label = this.early ? 'TOO EARLY' : 'TOO LATE';
    if (click) label = error < BULLSEYE_PX ? 'BULLSEYE' : error < CLOSE_PX ? 'CLOSE' : 'MISS';
    const points = click ? readPoints(error) : 0;
    this.points += points;
    const o = {
      drill: 'smoke', kind: click ? (error < CLOSE_PX ? 'hit' : 'miss') : this.early ? 'early' : 'late',
      x: click ? click.x : null, y: click ? click.y : null, tx: e.x, ty: e.y, error, points, label,
      ms: click ? (at - T_NOW) * 1000 : null, index: this.index,
    };
    this.outcome = o;
    this.records.push({ index: this.index, error, early: this.early, late: !click && !this.early, ms: o.ms, points, label });
    if (click) this.emit('shot', o);
    this.emit('reveal', o);
    return o;
  }

  result() {
    const shot = this.records.filter((r) => r.error !== null);
    const capped = this.records.map((r) => (r.error === null ? ERROR_CAP : Math.min(ERROR_CAP, r.error)));
    return {
      reads: this.records.slice(),
      early: this.records.filter((r) => r.early).length,
      late: this.records.filter((r) => r.late).length,
      avgError: shot.length ? shot.reduce((a, r) => a + r.error, 0) / shot.length : null,
      ratedError: capped.length ? capped.reduce((a, b) => a + b, 0) / capped.length : ERROR_CAP,
      points: this.points,
    };
  }
}
