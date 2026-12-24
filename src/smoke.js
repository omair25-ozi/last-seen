// The whole game: an enemy runs into smoke; after 3-2-1 shoot where it is NOW.
// Nine reads in three waves, generated up front from the seed. Every position is a pure function of time.
import { createRng } from './rng.js';
import { W, H, TOP_BAR, WAVE_TIME } from './config.js';
import { LEVELS } from './levels.js';

export const SPOT = 0.7;                  // the enemy stands still, so everybody finds it
export const RUN = 1.6;                   // it runs in the open
export const ENTER = 0.5;                 // the smoke has swallowed it, the count has not started yet
export const REVEAL = 2;                  // the truth: hidden path, enemy and your shot
export const GAP = 0.15;
export const GRACE = 0.15;                // a click this soon before NOW is on time, scored at NOW
export const BULLSEYE_PX = 30;
export const HIT_PX = 60;
export const CLOSE_PX = 120;
export const WAVES = 3;
export const PER_WAVE = 3;
export const READS = WAVES * PER_WAVE;
export const DECOYS = 2;                  // reads of wave 3 with a decoy
export const FINAL_MULT = 2;              // the last cloud, CLOUD 9, pays double
export const LABELS = { head: 'HEADSHOT', hit: 'HIT', close: 'CLOSE', miss: 'MISS', early: 'TOO EARLY', bait: 'BAITED', late: 'TOO LATE' };

const HIDDEN_RUN = 2.4;                   // speed scale x hidden seconds: hidden distance is the same on every level
const STEP_GAP = 0.27;                    // seconds between two footsteps
const HOME = 100;                         // an enemy that doubles back stops this far inside the smoke
const STRAIGHT = [
  { type: 'straight', speed: [240, 285] },
  { type: 'straight', speed: [310, 360] },
  { type: 'straight', speed: [420, 470] },
];
// What it may do inside the smoke. Each has a fair hint: the first brakes in the open, the other two send a
// footstep ripple to the edge of the smoke, on the side they are now heading for.
const TRICKS = [
  { type: 'slow', speed: [350, 410] },    // brakes, then stands still
  { type: 'turn', speed: [170, 190] },    // turns off once
  { type: 'back', speed: [230, 300] },    // doubles back
];
const BOX = { x0: 90, x1: W - 90, y0: 310, y1: 880 }; // running lanes; smoke may spill past this
const FIELD = { x0: 60, x1: W - 60, y0: TOP_BAR + 70, y1: H - 60 };

// All moments of one read, in seconds from its start.
export function smokeTiming({ beat, window }, { spot = SPOT, run = RUN, enter = ENTER, reveal = REVEAL } = {}) {
  const watch = spot + run;
  const count = watch + enter;
  const now = count + 3 * beat;
  return { spot, watch, beat, count, now, late: now + window, reveal };
}

// Distance run along the first heading after t seconds.
function runDist(read, t) {
  const { from, speed } = read;
  if (read.type !== 'slow' || t <= read.slowFrom) return speed * Math.max(0, t - from);
  const T = read.slowStop - read.slowFrom;
  const k = Math.min(t, read.slowStop) - read.slowFrom;
  return speed * (read.slowFrom - from + k - (k * k) / (2 * T));
}

export function enemyAt(read, t) {
  const { x, y, angle, type, from, speed } = read;
  if ((type === 'turn' || type === 'back') && t > read.turnAt) {
    const s0 = speed * (read.turnAt - from);
    let s1 = speed * (t - read.turnAt);
    const far = type === 'back' ? s0 - read.home : Infinity;
    const moving = s1 < far;
    s1 = Math.min(s1, far);
    const u = Math.min(1, (t - read.turnAt) / 0.3); // the body turns smoothly, the feet at once
    return {
      x: x + Math.cos(angle) * s0 + Math.cos(read.angle2) * s1,
      y: y + Math.sin(angle) * s0 + Math.sin(read.angle2) * s1,
      angle: angle + (read.angle2 - angle) * u * u * (3 - 2 * u), moving,
    };
  }
  const s = runDist(read, t);
  return { x: x + Math.cos(angle) * s, y: y + Math.sin(angle) * s, angle, moving: t > from && !(type === 'slow' && t >= read.slowStop) };
}

// The hidden path as points, for drawing. The way back is drawn beside the way in, or it could not be seen.
export function hiddenPath(read, t0, t1, n = 28) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = t0 + ((t1 - t0) * i) / n;
    const p = enemyAt(read, t);
    if (read.type !== 'back' || t <= read.turnAt) return { x: p.x, y: p.y };
    const side = 18 * Math.min(1, (t - read.turnAt) / 0.12);
    return { x: p.x - Math.sin(read.angle) * side, y: p.y + Math.cos(read.angle) * side };
  });
}

// The decoy at time t, or null while it is not out.
export function decoyAt({ decoy }, t) {
  if (!decoy || t < decoy.at || t > decoy.end) return null;
  const s = decoy.speed * (t - decoy.at);
  return { x: decoy.x + Math.cos(decoy.angle) * s, y: decoy.y + Math.sin(decoy.angle) * s, angle: decoy.angle };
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
  read.from = tm.spot;
  read.slowFrom = tm.watch - 0.7;
  read.slowStop = tm.watch + 1.2;
  read.home = read.speed * (tm.watch - tm.spot) + HOME;
  const { angle } = read;
  const enter = { x: read.x + Math.cos(angle) * read.speed * (tm.watch - tm.spot), y: read.y + Math.sin(angle) * read.speed * (tm.watch - tm.spot) };
  if (read.type === 'slow') Object.assign(enter, enemyAt(read, tm.watch));
  const k = Math.sqrt(1 - (off / b) ** 2);
  const a = (read.speed * (tm.late - tm.watch) + extra) / (2 * k);
  read.smoke = {
    x: enter.x + Math.cos(angle) * a * k - Math.sin(angle) * off,
    y: enter.y + Math.sin(angle) * a * k + Math.cos(angle) * off,
    a, b, rot: angle, seed,
  };
  if (read.turnAt) {
    const p = enemyAt(read, read.turnAt);
    read.ripple = edgePoint(read.smoke, p.x, p.y, read.angle2);
  }
  return read;
}

// A decoy that bursts out of the cloud during the count, on a side with room to run.
function makeDecoy({ smoke }, tm, rng) {
  const at = tm.count + rng.range(0.25, 0.8) * tm.beat;
  const end = tm.now + 0.35;
  const ways = [];
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const p = edgePoint(smoke, smoke.x, smoke.y, angle);
    const c = Math.cos(angle), s = Math.sin(angle);
    const room = Math.min(c > 1e-6 ? (FIELD.x1 - p.x) / c : c < -1e-6 ? (FIELD.x0 - p.x) / c : Infinity, s > 1e-6 ? (FIELD.y1 - p.y) / s : s < -1e-6 ? (FIELD.y0 - p.y) / s : Infinity);
    ways.push({ angle, room, x: p.x - c * 50, y: p.y - s * 50 }); // starts just inside
  }
  const good = ways.filter((w) => w.room >= 320);
  const way = good.length ? rng.pick(good) : ways.reduce((a, b) => (b.room > a.room ? b : a));
  return { at, end, angle: way.angle, x: way.x, y: way.y, speed: Math.min(430, (way.room + 50) / (end - at)) };
}

function makeRead(plan, index, { ghost, decoy, final }, tm, rng, perWave = PER_WAVE) {
  const speed = rng.range(plan.speed[0], plan.speed[1]) * (HIDDEN_RUN / (tm.late - tm.watch));
  const full = speed * (tm.late - tm.spot);
  const turn = plan.type === 'turn';
  const maxTilt = turn ? 0.08 : Math.min(0.5, Math.asin(Math.min(1, (BOX.y1 - BOX.y0) / full)));
  const tilt = rng.range(-maxTilt, maxTilt);
  const angle = rng.chance(0.5) ? tilt : Math.PI - tilt;
  const dx = Math.cos(angle) * full, dy = Math.sin(angle) * full;
  const x = rng.range(BOX.x0 + Math.max(0, -dx), BOX.x1 - Math.max(0, dx));
  const y = turn
    ? rng.range(570, 630)
    : rng.range(BOX.y0 + Math.max(0, -dy), BOX.y1 - Math.max(0, dy));
  const wave = Math.floor(index / perWave) + 1;
  const read = { index, wave, final, type: plan.type, ghost, speed, x, y, angle, angle2: angle, turnAt: 0, ripple: null, decoy: null };
  if (turn) {
    read.angle2 = angle + (rng.chance(0.5) ? 1 : -1) * rng.range(0.8, 0.95);
    read.turnAt = tm.count + rng.range(0.25, 0.7) * tm.beat;
  } else if (plan.type === 'back') {
    read.angle2 = angle + Math.PI;
    read.turnAt = tm.count + rng.range(0.9, 2) * tm.beat;
  }
  addSmoke(read, tm, {
    b: wave === 1 ? rng.range(190, 235) : rng.range(355, 385), // waves 2 and 3: always big enough for a turn
    off: turn ? 0 : rng.range(-35, 35),
    extra: rng.range(100, 200),
    seed: rng.int(0, 1e9),
  });
  if (decoy) read.decoy = makeDecoy(read, tm, rng);
  return read;
}

const shuffle = (list, rng) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export function generateReads(seed, cfg = LEVELS.normal, readCount = READS) {
  const rng = createRng(`${seed}|smoke`);
  const tm = smokeTiming(cfg);
  const perWave = readCount === 6 ? 2 : PER_WAVE;
  const waveThreeStart = perWave * 2;
  const plan = perWave === 3
    ? [
      ...STRAIGHT,                        // wave 1: straight runs, getting faster
      ...shuffle(TRICKS, rng),            // wave 2: one of each trick
      ...shuffle([STRAIGHT[2], ...shuffle(TRICKS, rng).slice(0, 2)], rng), // wave 3: a mix, with decoys
    ]
    : [
      ...STRAIGHT.slice(0, perWave),      // wave 1: straight runs, getting faster
      ...shuffle(TRICKS, rng).slice(0, perWave), // wave 2: a selection of tricks
      ...shuffle([STRAIGHT[2], ...shuffle(TRICKS, rng).slice(0, 1)], rng), // wave 3: a mix, with decoys
    ];
  const decoys = Math.round(perWave * DECOYS / PER_WAVE);
  const calm = shuffle(Array.from({ length: perWave }, (_, i) => waveThreeStart + i), rng).slice(0, perWave - decoys);
  return plan.map((p, i) => makeRead(p, i, {
    ghost: i < perWave ? cfg.ghosts[i] || 0 : 0,
    decoy: i >= waveThreeStart && !calm.includes(i),
    final: i === plan.length - 1,
  }, tm, rng, perWave));
}

// The one fixed read the ghost demo shows, with its own quick timing.
export function demoRead(tm) {
  return addSmoke({ index: 0, wave: 1, type: 'straight', ghost: 0.35, speed: 235, x: 480, y: 590, angle: 0, angle2: 0, turnAt: 0, ripple: null, decoy: null },
    tm, { b: 215, off: 0, extra: 130, seed: 7 });
}

// ---------- scoring ----------
const PLACE_POINTS = 850, BEAT_POINTS = 150;
// Up to 850 for the place and up to 150 for the beat. A MISS is a miss: nothing.
export function readPoints(error, offMs = 0) {
  if (error >= CLOSE_PX) return 0;
  const place = 1 - Math.pow(Math.max(0, error - 12) / 270, 0.9);
  const beat = Math.max(0, 1 - Math.max(0, Math.abs(offMs) - 40) / 360);
  return Math.round(PLACE_POINTS * place + BEAT_POINTS * beat);
}

export const bandFor = (error) => (error < BULLSEYE_PX ? 'head' : error < HIT_PX ? 'hit' : error < CLOSE_PX ? 'close' : 'miss');

// Three good reads in a row and every further one add a tenth, up to x1.5.
export const MAX_STREAK_MULT = 1.5;
export const streakMult = (n) => (n < 3 ? 1 : Math.min(MAX_STREAK_MULT, 1 + (n - 2) / 10));

// The best score a run can reach on NORMAL: nine perfect reads, the last one double.
export const maxScore = (readCount = READS) => Array.from({ length: readCount }, (_, i) => 1000 * streakMult(i + 1) * (i === readCount - 1 ? FINAL_MULT : 1)).reduce((a, b) => a + b, 0);
export const MAX_SCORE = maxScore();

export class SmokeDrill {
  // pick: which reads to play, as a function of all of them (attract). script: { tm, reads } for the ghost demo.
  constructor({ seed, cfg = LEVELS.normal, pick = null, script = null, readCount = READS, emit = () => {} }) {
    this.tm = script ? script.tm : smokeTiming(cfg);
    this.mult = script ? 1 : cfg.mult;
    const all = script ? script.reads : generateReads(seed, cfg, readCount);
    this.reads = pick ? pick(all) : all;
    this.readsPerWave = this.reads.length / 3;
    this.cards = !pick && !script;        // wave cards and the CLOUD 9 card
    this.emit = emit;
    this.points = 0;
    this.streak = 0;                      // HEADSHOTs and HITs in a row
    this.done = false;
    this.records = [];
    this.waveLeft = 0;
    this._begin(0);
  }

  _begin(i) {
    const before = i ? this.reads[i - 1].wave : 0;
    this.index = i;
    this.newWave = this.read.wave !== before;
    this.finale = !!this.read.final && this.cards;
    this.newFinale = this.finale;
    if ((this.newWave || this.finale) && i && this.cards) this.waveLeft = WAVE_TIME;
    this.rt = 0;                          // time inside this read
    this.beats = 0;
    this.steps = 0;
    this.decoySteps = 0;
    this.open = false;                    // true between NOW and the shot / TOO LATE
    this.early = null;                    // a shot fired before NOW: { band, x, y, offMs }
    this.started = false;
    this.entered = false;
    this.stepped = false;
    this.revealAt = null;                 // read time at which the smoke burst
    this.truthAt = 0;                     // read time the shot is scored against
    this.outcome = null;
  }

  get read() { return this.reads[this.index]; }
  get wave() { return this.read.wave; }
  get phase() {
    if (this.waveLeft > 0) return 'wave';
    if (this.revealAt !== null) return 'reveal';
    if (this.rt < this.tm.count) return 'watch';
    return this.rt < this.tm.now ? 'count' : 'now';
  }
  get _length() { return this.tm.late + this.tm.reveal + GAP; }
  get progress() {
    const here = this.revealAt === null ? this.rt : this.tm.late + (this.rt - this.revealAt);
    return this.done ? 1 : Math.min(1, (this.index + Math.min(1, here / this._length)) / this.reads.length);
  }
  // Where the enemy is drawn: frozen where it was scored once the smoke has burst.
  enemy() { return enemyAt(this.read, this.revealAt === null ? this.rt : this.truthAt); }

  update(dt) {
    if (this.done) return;
    const { tm, read: r } = this;
    if (this.newWave) { this.newWave = false; this.emit('wave', { wave: r.wave, card: this.waveLeft > 0 }); }
    if (this.newFinale) { this.newFinale = false; this.emit('finale', { read: r }); }
    if (this.waveLeft > 0) {
      this.waveLeft -= dt;
      if (this.waveLeft > 0) return;
      dt = -this.waveLeft;
      this.waveLeft = 0;
    }
    if (!this.started) { this.started = true; this.emit('read', { read: r }); }
    this.rt += dt;
    if (this.revealAt === null) {
      this._feet();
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
      if (this.waveLeft > 0) this.waveLeft -= over; else this.rt = over;
    }
  }

  // Footsteps: the enemy's while you can see it, the decoy's (louder) while it runs.
  _feet() {
    const { tm, read: r } = this;
    while (tm.spot + this.steps * STEP_GAP < Math.min(this.rt, tm.watch)) {
      this.emit('step', { ...enemyAt(r, tm.spot + this.steps * STEP_GAP), read: r });
      this.steps++;
    }
    while (r.decoy && r.decoy.at + this.decoySteps * 0.17 <= Math.min(this.rt, r.decoy.end)) {
      const p = decoyAt(r, r.decoy.at + this.decoySteps * 0.17);
      if (!this.decoySteps) this.emit('decoy', { ...p, read: r });
      this.emit('decoyStep', p);
      this.decoySteps++;
    }
  }

  click(x, y) {
    if (this.done || this.waveLeft > 0 || this.revealAt !== null || this.early || this.rt < this.tm.spot) return null;
    const offMs = (this.rt - this.tm.now) * 1000;
    if (this.rt < this.tm.now - GRACE) {
      const { decoy } = this.read;
      const band = decoy && this.rt >= decoy.at ? 'bait' : 'early';
      this.early = { band, x, y, offMs };  // the read plays on, so the player still sees where it went
      this.streak = 0;
      const shot = { band, label: LABELS[band], x, y, points: 0, offMs, decoy: band === 'bait' ? decoyAt(this.read, this.rt) : null };
      this.emit('shot', shot);
      return shot;
    }
    return this._reveal(Math.max(this.rt, this.tm.now), { x, y, offMs });
  }

  _reveal(truthAt, click) {
    const e = enemyAt(this.read, truthAt);
    this.truthAt = truthAt;
    this.revealAt = click ? this.rt : truthAt;
    const shot = click || this.early;
    const error = click ? Math.hypot(click.x - e.x, click.y - e.y) : null;
    const band = click ? bandFor(error) : this.early ? this.early.band : 'late';
    this.streak = band === 'head' || band === 'hit' ? this.streak + 1 : 0;
    const mult = streakMult(this.streak);
    const base = click ? readPoints(error, click.offMs) : 0;
    const points = Math.round(base * mult * this.mult * (this.read.final ? FINAL_MULT : 1));
    this.points += points;
    const o = {
      band, label: LABELS[band], x: shot ? shot.x : null, y: shot ? shot.y : null, tx: e.x, ty: e.y,
      error, offMs: shot ? shot.offMs : null, base, points, streak: this.streak, mult, index: this.index, wave: this.read.wave,
    };
    this.outcome = o;
    this.records.push({ ...o, truthAt, enterAt: this.tm.watch, read: this.read });
    if (click) this.emit('shot', o);
    this.emit('reveal', o);
    return o;
  }
}
