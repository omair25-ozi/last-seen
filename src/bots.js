// Simulated players with human-like limits. They calibrate the ratings (tests) and play the attract demo.
//   react    ms from seeing a target to starting to move (sd: reactSd)
//   fitts    [a, b] mouse travel = a + b x log2(distance / target width + 1) ms (Fitts' law)
//   aim      px of click scatter (sd)
//   read     px of error when guessing a hidden enemy (sd)
//   beat     s of error when clicking on the count (sd)
//   hold     ms to react to a peek
//   bait     chance to bite on a fake, and to fall for a braking or turning enemy
import { createRng } from './rng.js';
import { W, H, TOP_BAR } from './config.js';
import { enemyAt } from './smoke.js';

export const BOTS = {
  random: { random: true },
  realFirstTimer: { react: 300, reactSd: 60, fitts: [150, 120], aim: 12, read: 70, beat: 0.12, hold: 420, bait: 0.4 },
  good: { react: 240, reactSd: 40, fitts: [100, 95], aim: 10, read: 42, beat: 0.07, hold: 300, bait: 0.15 },
  pro: { react: 190, reactSd: 25, fitts: [70, 70], aim: 7, read: 20, beat: 0.035, hold: 210, bait: 0.03 },
};

// One dial from beginner (0) to pro (1), for "better skill never scores worse" checks.
export function botAt(skill) {
  const mix = (a, b) => a + (b - a) * skill;
  return {
    react: mix(360, 180), reactSd: mix(80, 20), fitts: [mix(190, 60), mix(150, 65)], aim: mix(18, 6),
    read: mix(110, 16), beat: mix(0.16, 0.03), hold: mix(520, 200), bait: mix(0.6, 0),
  };
}

export class Bot {
  // click: where shots go. Pass app.pointer to play through the booth the way a fan does.
  constructor(session, skill, seed, click = (x, y) => session.click(x, y)) {
    this.session = session;
    this.click = click;
    this.skill = skill;
    this.rng = createRng(`${seed}|bot`);
    this.cursor = { x: W / 2, y: H / 2 };
    this.from = { x: W / 2, y: H / 2 };
    this.plan = null;                     // { at, x, y, start } in drill time
    this.key = null;
    this.clicks = 0;
  }

  _time() {
    const d = this.session.drill;
    return d.kind === 'smoke' ? d.rt : d.t;
  }

  _react(ms) {
    return Math.max(110, this.rng.gauss(ms, this.skill.reactSd)) / 1000;
  }

  _travel(g) {
    const [a, b] = this.skill.fitts;
    return (a + b * Math.log2(Math.hypot(g.x - this.cursor.x, g.y - this.cursor.y) / (2 * g.r) + 1)) / 1000;
  }

  _set(at, x, y) {
    this.from = { ...this.cursor };
    this.plan = { start: this._time(), at, x, y };
  }

  // Call once after every session.update().
  act() {
    const s = this.session;
    if (s.phase !== 'drill' || s.drill.done) { this.plan = null; this.key = null; return; }
    if (this.skill.random) this._random();
    else if (s.kind === 'flick') this._flick(s.drill);
    else if (s.kind === 'smoke') this._smoke(s.drill);
    else this._hold(s.drill);
    this._run();
  }

  _run() {
    const p = this.plan;
    if (!p) return;
    const t = this._time();
    const u = p.at > p.start ? Math.min(1, Math.max(0, (t - p.start) / (p.at - p.start))) : 1;
    const e = u * u * (3 - 2 * u);
    this.cursor.x = this.from.x + (p.x - this.from.x) * e;
    this.cursor.y = this.from.y + (p.y - this.from.y) * e;
    if (t >= p.at) {
      this.plan = null;
      this.clicks++;
      this.click(p.x, p.y);
    }
  }

  _random() {
    if (this.plan && this.key === this._keyOf()) return;
    this.key = this._keyOf();
    this._set(this._time() + this.rng.range(0.25, 1.1), this.rng.range(0, W), this.rng.range(TOP_BAR, H));
  }

  _keyOf() {
    const d = this.session.drill;
    return `${d.kind}${d.kind === 'smoke' ? d.index : ''}`;
  }

  _flick(d) {
    const g = d.target;
    if (!g) { this.key = null; return; }
    const { rng, skill } = this;
    if (this.key !== g.id) {
      this.key = g.id;
      this._set(g.born + this._react(skill.react) + this._travel(g), g.x + rng.gauss(0, skill.aim), g.y + rng.gauss(0, skill.aim));
    } else if (!this.plan) {              // missed: correct and shoot again
      this._set(d.t + this._react(skill.react * 0.7) + this._travel(g), g.x + rng.gauss(0, skill.aim), g.y + rng.gauss(0, skill.aim));
    }
  }

  _smoke(d) {
    const { rng, skill } = this;
    const r = d.read;
    if (d.revealAt !== null) { this.plan = null; return; }
    if (this.key !== r.index) {
      this.key = r.index;
      const at = d.tm.now + rng.gauss(0, skill.beat); // people click on the beat, a little early or late
      const fooled = r.type !== 'straight' && rng.chance(skill.bait);
      const e = enemyAt(fooled ? { ...r, type: 'straight' } : r, Math.max(at, d.tm.now));
      const k = r.ghost ? 1 - 1.6 * r.ghost : 1; // a visible ghost makes the read easier
      this._set(at, e.x + rng.gauss(0, skill.read * k), e.y + rng.gauss(0, skill.read * k));
    }
  }

  _hold(d) {
    const { rng, skill } = this;
    const e = d.event;
    if (!e || this.key === e.index) return;
    this.key = e.index;
    const y = H * 0.55;
    const aim = () => [1010 + rng.gauss(0, 12), y + rng.gauss(0, 12)];
    if (e.kind === 'real') this._set(e.peek + this._react(this.skill.hold), ...aim());
    else if (rng.chance(skill.bait)) this._set((e.kind === 'jiggle' ? e.peek : e.start) + this._react(this.skill.hold), ...aim());
  }
}

// Plays one full session and returns it (its .report holds the card).
export function playSession(session, skill, seed, { dt = 1 / 60, onStep = null } = {}) {
  const bot = new Bot(session, skill, seed);
  session.start();
  let guard = 0;
  while (session.active) {
    session.update(dt);
    bot.act();
    if (onStep) onStep(session, bot);
    if (guard++ > 60000) throw new Error('session did not finish');
  }
  return session;
}
