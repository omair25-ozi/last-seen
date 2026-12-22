// Drill 2: READ THE SMOKE (game sense). An enemy runs into smoke; after 3-2-1 shoot where it is now.
// Every read is generated up front from the seed. Enemy position is a pure function of time.
import { createRng } from './rng.js';
import { W } from './config.js';
import { LEVELS } from './levels.js';

export const WATCH = 1.4;                 // enemy runs in the open
export const ENTER = 0.1;                 // smoke swallows it before the count starts
export const REVEAL = 0.8;
export const GAP = 0.08;
export const GRACE = 0.15;                // a click this soon before NOW is on time, scored at NOW
export const BULLSEYE_PX = 30;
export const CLOSE_PX = 90;
export const READS = 5;                   // six would run past 32 s with the slow count
export const ERROR_CAP = 320;             // early, late and very wild reads count as this much error

const HIDDEN_RUN = 2.04;                  // speed scale x hidden seconds: hidden distance is the same on every level
const PLAN = [
  { type: 'straight', speed: [240, 285] },
  { type: 'straight', speed: [300, 350] },
  { type: 'straight', speed: [420, 500] },
  { type: 'slow', speed: [360, 420] },    // brakes in the open, then stands still inside the smoke
  { type: 'turn', speed: [195, 215] },    // turns once inside, with a footstep ripple at the smoke edge
];
const BOX = { x0: 90, x1: W - 90, y0: 310, y1: 880 }; // running lanes; smoke may spill past this

// All moments of one read, in seconds from its start.
export function smokeTiming({ beat, window }, { watch = WATCH, reveal = REVEAL } = {}) {
  const count = watch + ENTER;
  const now = count + 3 * beat;
  return { watch, beat, count, now, late: now + window, reveal };
}

// Distance run along the first heading after t seconds.
function runDist(read, t) {
  if (read.type !== 'slow' || t <= read.slowFrom) return read.speed * t;
  const T = read.slowStop - read.slowFrom;
  const k = Math.min(t, read.slowStop) - read.slowFrom;
  return read.speed * (read.slowFrom + k - (k * k) / (2 * T));
}

export function enemyAt(read, t) {
  const { x, y, angle, type } = read;
  if (type === 'turn' && t > read.turnAt) {
    const s0 = read.speed * read.turnAt;
    const s1 = read.speed * (t - read.turnAt);
    const u = Math.min(1, (t - read.turnAt) / 0.3); // the body turns smoothly, the feet at once
    return {
      x: x + Math.cos(angle) * s0 + Math.cos(read.angle2) * s1,
      y: y + Math.sin(angle) * s0 + Math.sin(read.angle2) * s1,
      angle: angle + (read.angle2 - angle) * u * u * (3 - 2 * u), moving: true,
    };
  }
  const s = runDist(read, t);
  return { x: x + Math.cos(angle) * s, y: y + Math.sin(angle) * s, angle, moving: !(type === 'slow' && t >= read.slowStop) };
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

// Wraps a run in smoke. The cloud is sized for a run that never brakes or turns, so its shape never
// gives the trick away. b = half height, off = how far off centre the run cuts it, extra = spare length.
function addSmoke(read, tm, { b, off, extra, seed }) {
  read.slowFrom = tm.watch - 0.7;
  read.slowStop = tm.watch + 1.2;
  read.turnAt = tm.watch + 0.7;
  const { angle } = read;
  const enter = enemyAt(read, tm.watch);
  const k = Math.sqrt(1 - (off / b) ** 2);
  const a = (read.speed * (tm.late - tm.watch) + extra) / (2 * k);
  read.smoke = {
    x: enter.x + Math.cos(angle) * a * k - Math.sin(angle) * off,
    y: enter.y + Math.sin(angle) * a * k + Math.cos(angle) * off,
    a, b, rot: angle, seed,
  };
  if (read.type === 'turn') {
    const p = enemyAt(read, read.turnAt);
    read.ripple = edgePoint(read.smoke, p.x, p.y, read.angle2);
  }
  return read;
}

function makeRead(plan, index, ghost, tm, rng) {
  const speed = rng.range(plan.speed[0], plan.speed[1]) * (HIDDEN_RUN / (tm.late - tm.watch));
  const full = speed * tm.late;
  const turn = plan.type === 'turn';
  const maxTilt = turn ? 0.08 : Math.min(0.5, Math.asin(Math.min(1, (BOX.y1 - BOX.y0) / full)));
  const tilt = rng.range(-maxTilt, maxTilt);
  const angle = rng.chance(0.5) ? tilt : Math.PI - tilt;
  const dx = Math.cos(angle) * full, dy = Math.sin(angle) * full;
  const x = rng.range(BOX.x0 + Math.max(0, -dx), BOX.x1 - Math.max(0, dx));
  const y = turn
    ? rng.range(570, 630)
    : rng.range(BOX.y0 + Math.max(0, -dy), BOX.y1 - Math.max(0, dy));
  const angle2 = turn ? angle + (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 0.95) : angle;
  return addSmoke({ index, type: plan.type, ghost, speed, x, y, angle, angle2, ripple: null }, tm, {
    b: turn ? 370 : rng.range(190, 235),
    off: turn ? 0 : rng.range(-35, 35),
    extra: rng.range(100, 200),
    seed: rng.int(0, 1e9),
  });
}

export function generateReads(seed, cfg = LEVELS.normal.smoke) {
  const rng = createRng(`${seed}|smoke`);
  const tm = smokeTiming(cfg);
  return PLAN.map((p, i) => makeRead(p, i, cfg.ghosts[i], tm, rng));
}

// The one fixed read the ghost demo shows, with its own quick timing.
export function demoRead(tm) {
  return addSmoke({ index: 0, type: 'straight', ghost: 0.35, speed: 330, x: 520, y: 590, angle: 0, angle2: 0, ripple: null },
    tm, { b: 215, off: 0, extra: 130, seed: 7 });
}

export function readPoints(error) {
  if (error < BULLSEYE_PX) return 1000;
  if (error < CLOSE_PX) return Math.round(800 - 400 * ((error - BULLSEYE_PX) / (CLOSE_PX - BULLSEYE_PX)));
  return Math.max(0, Math.round(300 * (1 - (error - CLOSE_PX) / 200)));
}

export class SmokeDrill {
  // pick: indexes of the reads to play (attract). script: { tm, reads } for the ghost demo.
  constructor({ seed, cfg = LEVELS.normal.smoke, pick = null, script = null, emit = () => {} }) {
    this.kind = 'smoke';
    this.tm = script ? script.tm : smokeTiming(cfg);
    const all = script ? script.reads : generateReads(seed, cfg);
    this.reads = pick ? pick.map((i) => all[i]) : all;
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
    this.started = false;
    this.entered = false;
    this.stepped = false;
    this.revealAt = null;                 // read time at which the smoke burst
    this.truthAt = 0;                     // read time the shot is scored against
    this.outcome = null;
  }

  get read() { return this.reads[this.index]; }
  get phase() {
    if (this.revealAt !== null) return 'reveal';
    if (this.rt < this.tm.count) return 'watch';
    return this.rt < this.tm.now ? 'count' : 'now';
  }
  get _length() { return this.tm.late + this.tm.reveal + GAP; }
  get progress() {
    const here = this.revealAt === null ? this.rt : this.tm.late + (this.rt - this.revealAt);
    return Math.min(1, (this.index + Math.min(1, here / this._length)) / this.reads.length);
  }
  // Where the enemy is drawn: frozen where it was scored once the smoke has burst.
  enemy() { return enemyAt(this.read, this.revealAt === null ? this.rt : this.truthAt); }

  update(dt) {
    if (this.done) return;
    const { tm, read: r } = this;
    if (!this.started) { this.started = true; this.emit('read', { read: r }); }
    this.rt += dt;
    if (this.revealAt === null) {
      if (!this.entered && this.rt >= tm.watch) { this.entered = true; this.emit('enterSmoke', { read: r }); }
      if (!this.stepped && r.ripple && this.rt >= r.turnAt) { this.stepped = true; this.emit('ripple', { read: r, ...r.ripple }); }
      while (this.beats < 3 && this.rt >= tm.count + this.beats * tm.beat) {
        this.emit('beat', { n: 3 - this.beats, read: r });
        this.beats++;
      }
      if (this.rt >= tm.now && !this.open) {
        this.open = true;
        if (this.early) { this._reveal(tm.now, null); return; }
        this.emit('now', { read: r });
      }
      if (this.rt >= tm.late) this._reveal(tm.late, null);
    } else if (this.rt >= this.revealAt + tm.reveal + GAP) {
      const over = this.rt - (this.revealAt + tm.reveal + GAP);
      if (this.index + 1 >= this.reads.length) { this.done = true; return; }
      this._begin(this.index + 1);
      this.rt = over;
    }
  }

  click(x, y) {
    if (this.done || this.revealAt !== null || this.early) return null;
    if (this.rt < this.tm.now - GRACE) {
      this.early = true;                  // the read plays on, so the player still sees where it went
      const shot = { drill: 'smoke', kind: 'early', x, y, points: 0, label: 'TOO EARLY' };
      this.emit('shot', shot);
      return shot;
    }
    return this._reveal(Math.max(this.rt, this.tm.now), { x, y });
  }

  _reveal(truthAt, click) {
    const e = enemyAt(this.read, truthAt);
    this.truthAt = truthAt;
    this.revealAt = click ? this.rt : truthAt;
    const error = click ? Math.hypot(click.x - e.x, click.y - e.y) : null;
    let label = this.early ? 'TOO EARLY' : 'TOO LATE';
    if (click) label = error < BULLSEYE_PX ? 'BULLSEYE' : error < CLOSE_PX ? 'CLOSE' : 'MISS';
    const points = click ? readPoints(error) : 0;
    this.points += points;
    const o = {
      drill: 'smoke', kind: click ? (error < CLOSE_PX ? 'hit' : 'miss') : this.early ? 'early' : 'late',
      x: click ? click.x : null, y: click ? click.y : null, tx: e.x, ty: e.y, error, points, label,
      ms: click ? (truthAt - this.tm.now) * 1000 : null, index: this.index,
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
      onTime: shot.length,
      avgError: shot.length ? shot.reduce((a, r) => a + r.error, 0) / shot.length : null,
      ratedError: capped.length ? capped.reduce((a, b) => a + b, 0) / capped.length : ERROR_CAP,
      points: this.points,
    };
  }
}
