// Simulated players with human-like limits. They calibrate the ratings (tests) and play the attract demo.
// Skill parameters: react (ms, seen -> clicked), aim (px of click scatter), read (px of error when guessing
// a hidden enemy), bait (chance to bite on a fake, and to fall for a braking or turning enemy).
import { createRng } from './rng.js';
import { W, H, TOP_BAR } from './config.js';
import { T_NOW, enemyAt } from './smoke.js';

export const BOTS = {
  random: { random: true },
  firstTimer: { react: 420, reactSd: 70, aim: 21, read: 105, bait: 0.4 },
  good: { react: 300, reactSd: 45, aim: 14, read: 60, bait: 0.15 },
  pro: { react: 210, reactSd: 25, aim: 7, read: 22, bait: 0.03 },
};

// One dial from beginner (0) to pro (1), for "better skill never scores worse" checks.
export function botAt(skill) {
  const mix = (a, b) => a + (b - a) * skill;
  return { react: mix(520, 200), reactSd: mix(90, 20), aim: mix(30, 6), read: mix(150, 18), bait: mix(0.6, 0) };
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

  _react(scale = 1) {
    return Math.max(120, this.rng.gauss(this.skill.react, this.skill.reactSd)) / 1000 * scale;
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
      this._set(g.born + this._react(), g.x + rng.gauss(0, skill.aim), g.y + rng.gauss(0, skill.aim));
    } else if (!this.plan) {              // missed: correct and shoot again
      this._set(d.t + this._react(0.6), g.x + rng.gauss(0, skill.aim), g.y + rng.gauss(0, skill.aim));
    }
  }

  _smoke(d) {
    const { rng, skill } = this;
    const r = d.read;
    if (d.revealAt !== null) { this.plan = null; return; }
    if (this.key !== r.index) {
      this.key = r.index;
      // The count makes NOW predictable, so the shot comes sooner than a cold reaction.
      const at = T_NOW + rng.gauss(skill.react * 0.6, skill.reactSd * 1.3) / 1000;
      const fooled = r.type !== 'straight' && rng.chance(skill.bait);
      const e = enemyAt(fooled ? { ...r, type: 'straight' } : r, Math.max(at, 0));
      const k = r.ghost ? 1 - 1.6 * r.ghost : 1; // a visible ghost makes the read easier
      this._set(at, e.x + rng.gauss(0, skill.read * k * 0.8), e.y + rng.gauss(0, skill.read * k * 0.8));
    }
  }

  _hold(d) {
    const { rng, skill } = this;
    const e = d.event;
    if (!e || this.key === e.index) return;
    this.key = e.index;
    const y = H * 0.55;
    const aim = () => [1010 + rng.gauss(0, 12), y + rng.gauss(0, 12)];
    if (e.kind === 'real') this._set(e.peek + this._react(), ...aim());
    else if (rng.chance(skill.bait)) this._set((e.kind === 'jiggle' ? e.peek : e.start) + this._react(), ...aim());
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
