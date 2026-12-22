// Drill 3: HOLD (discipline). Shadows, footsteps and shoulder jiggles try to bait a shot; only a full
// peek counts. Every event opens with a "tell" (a shadow at the corner), so a fake starts like a real one.
import { createRng } from './rng.js';
import { LEVELS } from './levels.js';

export const HOLD_TIME = 25;
export const JIGGLE = 0.12;               // shoulder peek
export const GAP_MIN = 0.8;
export const GAP_MAX = 2.5;
export const FAKES = ['flicker', 'step', 'jiggle'];
const TAIL = 0.6;                         // quiet time before the bell
const LATE_GRACE = 0.5;                   // a shot this soon after a missed peek is just late, not a false shot
const DOUBLE_CLICK = 0.3;

// cfg.fakes: share of fakes. cfg.up: how long a real peek stays up, [start, end] of the drill.
export function generateHold(seed, { duration = HOLD_TIME, count = 0, cfg = LEVELS.normal.hold } = {}) {
  const rng = createRng(`${seed}|hold`);
  const n = count || rng.int(7, 8);       // 6 events cannot fill 25 s with gaps of at most 2.5 s
  const nFakes = Math.max(1, Math.round(n * cfg.fakes));

  // Order: the first event is always real (it teaches the drill) and never three fakes in a row.
  let order;
  do {
    const rest = Array.from({ length: n - 1 }, (_, i) => i < nFakes);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    order = [false, ...rest];
  } while (order.some((f, i) => f && order[i + 1] && order[i + 2]));

  const kinds = FAKES.slice();
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  let fk = 0;
  const events = order.map((fake, i) => {
    const kind = fake ? kinds[fk++ % kinds.length] : 'real';
    const tell = rng.range(0.3, 0.65);
    const up = kind === 'real' ? cfg.up[0] + (cfg.up[1] - cfg.up[0]) * (n > 1 ? i / (n - 1) : 0)
      : kind === 'jiggle' ? JIGGLE : 0;
    const fade = kind === 'real' ? 0 : kind === 'jiggle' ? 0.35 : rng.range(0.45, 0.65);
    // Some real peeks have footsteps too, so the sound alone never gives a fake away.
    const steps = kind === 'step' || (kind === 'real' && rng.chance(0.4));
    return { index: i, kind, steps, tell, up, fade, length: tell + up + fade, gap: rng.range(GAP_MIN, GAP_MAX) };
  });

  // Nudge the random gaps so the last event ends just before the bell, staying inside [min, max].
  const want = duration - TAIL - events.reduce((a, e) => a + e.length, 0);
  for (let k = 0; k < 50; k++) {
    const d = want - events.reduce((a, e) => a + e.gap, 0);
    if (Math.abs(d) < 1e-6) break;
    for (const e of events) e.gap = Math.max(GAP_MIN, Math.min(GAP_MAX, e.gap + d / n));
  }
  let t = 0;
  for (const e of events) {
    e.start = t + e.gap;
    e.peek = e.start + e.tell;            // body (or shoulder) comes out
    e.end = e.peek + e.up;                // body goes back
    e.over = e.end + e.fade;              // shadow gone
    t = e.over;
  }
  return events;
}

export class HoldDrill {
  // events: a fixed list (the ghost demo) instead of a generated one.
  constructor({ seed, duration = HOLD_TIME, count = 0, cfg = LEVELS.normal.hold, events = null, emit = () => {} }) {
    this.kind = 'hold';
    this.duration = duration;
    this.events = events || generateHold(seed, { duration, count, cfg });
    this.emit = emit;
    this.t = 0;
    this.points = 0;
    this.done = false;
    this.cur = -1;                        // index of the event that started last
    this.stage = 0;                       // 0 = nothing yet, 1 = tell, 2 = body out, 3 = body gone
    this.hits = [];
    this.missed = 0;
    this.baited = 0;
    this.wild = 0;
    this.lastFalse = -9;
    this.state = this.events.map(() => ({ hit: false, hitT: 0, bait: false, missed: false }));
  }

  get progress() { return Math.min(1, this.t / this.duration); }
  get event() { return this.cur >= 0 ? this.events[this.cur] : null; }
  get realUp() {
    const e = this.event;
    return !!e && e.kind === 'real' && this.t >= e.peek && this.t < e.end && !this.state[this.cur].hit;
  }

  update(dt) {
    if (this.done) return;
    this.t += dt;
    for (;;) {
      const e = this.event;
      if (e && this.stage === 1 && this.t >= e.peek) {
        this.stage = 2;
        if (e.up) this.emit('peek', { event: e });
      } else if (e && this.stage === 2 && this.t >= e.end) {
        this.stage = 3;
        const s = this.state[this.cur];
        if (e.kind === 'real' && !s.hit) {
          s.missed = true;
          this.missed++;
          this.emit('missed', { event: e });
        }
      } else if ((!e || this.stage === 3) && this.cur + 1 < this.events.length && this.t >= this.events[this.cur + 1].start) {
        this.cur++;
        this.stage = 1;
        this.emit('tell', { event: this.event });
      } else break;
    }
    if (this.t >= this.duration) this.done = true;
  }

  click(x, y) {
    if (this.done) return null;
    const e = this.event;
    const s = e ? this.state[this.cur] : null;
    if (this.realUp) {
      const ms = (this.t - e.peek) * 1000;
      s.hit = true;
      s.hitT = this.t;
      this.hits.push(ms);
      const points = 400 + Math.round(600 * Math.max(0, 1 - ms / 1000 / e.up));
      this.points += points;
      return this._shot({ kind: 'hit', x, y, ms, points, label: ms < 260 ? 'HEADSHOT' : 'HIT', event: e });
    }
    if (s && s.hit && this.t - s.hitT < DOUBLE_CLICK) return null;
    if (this.t - this.lastFalse < DOUBLE_CLICK) return null;
    if (s && s.missed && this.t - e.end < LATE_GRACE) return this._shot({ kind: 'late', x, y, points: 0, label: 'TOO LATE', event: e });

    this.lastFalse = this.t;
    // Shooting at a shadow, during a fake or after it: baited (once per event). Anything else is a wild shot.
    const lured = e && !s.bait && (e.kind !== 'real' || this.t < e.peek);
    if (lured) { s.bait = true; this.baited++; } else this.wild++;
    const cost = Math.min(this.points, lured ? 150 : 100);
    this.points -= cost;
    return this._shot({ kind: lured ? 'bait' : 'wild', x, y, points: -cost, label: lured ? 'BAITED!' : 'NO TARGET', event: e });
  }

  _shot(o) {
    const shot = { drill: 'hold', ...o };
    this.emit('shot', shot);
    return shot;
  }

  result() {
    const reals = this.hits.length + this.missed;
    const sumMs = this.hits.reduce((a, b) => a + b, 0);
    return {
      hits: this.hits.length,
      missed: this.missed,
      baited: this.baited,
      wild: this.wild,
      hitShare: reals ? this.hits.length / reals : 0,
      sumMs,
      avgMs: this.hits.length ? sumMs / this.hits.length : null,
      points: this.points,
    };
  }
}
