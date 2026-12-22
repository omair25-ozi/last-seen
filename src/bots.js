// Simulated players with human-like limits. They tune the scoring (tests), play the attract footage and the
// PRO BOT line on the card.
//   read     px of error when guessing a hidden enemy (sd, in x and in y)
//   beat     s of error when clicking on the count (sd)
//   bait     chance to shoot at a decoy, and to miss that an enemy brakes, turns or doubles back
//   react    ms from seeing a decoy to shooting at it (sd: a fifth of that)
import { createRng } from './rng.js';
import { W, H, TOP_BAR } from './config.js';
import { enemyAt, decoyAt } from './smoke.js';
import { Session } from './session.js';

export const BOTS = {
  random: { random: true },
  realFirstTimer: { read: 70, beat: 0.12, bait: 0.4, react: 420 },
  good: { read: 42, beat: 0.07, bait: 0.15, react: 330 },
  pro: { read: 20, beat: 0.035, bait: 0.03, react: 260 },
};

// One dial from beginner (0) to pro (1), for "better skill never scores worse" checks.
export function botAt(skill) {
  const mix = (a, b) => a + (b - a) * skill;
  return { read: mix(110, 16), beat: mix(0.16, 0.03), bait: mix(0.6, 0), react: mix(480, 250) };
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
    this.plan = null;                     // { at, x, y, start } in read time
    this.key = null;
    this.clicks = 0;
  }

  _set(at, x, y) {
    this.from = { ...this.cursor };
    this.plan = { start: this.session.drill.rt, at, x, y };
  }

  // Call once after every session.update().
  act() {
    const s = this.session;
    if (s.phase !== 'drill' || s.drill.done) { this.plan = null; this.key = null; return; }
    const d = s.drill;
    if (d.phase === 'wave' || d.revealAt !== null) { this.plan = null; return; }
    if (this.key !== d.index) {
      this.key = d.index;
      this._think(d);
    }
    this._run(d.rt);
  }

  _think({ read: r, tm }) {
    const { rng, skill } = this;
    if (skill.random) {
      this._set(rng.range(tm.spot, tm.late), rng.range(0, W), rng.range(TOP_BAR, H));
      return;
    }
    const at = tm.now + rng.gauss(0, skill.beat); // people click on the beat, a little early or late
    if (r.decoy && rng.chance(skill.bait)) {
      const bite = r.decoy.at + Math.max(0.15, rng.gauss(skill.react, skill.react / 5) / 1000);
      const p = decoyAt(r, bite);
      if (p) { this._set(bite, p.x + rng.gauss(0, 20), p.y + rng.gauss(0, 20)); return; }
    }
    const fooled = r.type !== 'straight' && rng.chance(skill.bait);
    const e = enemyAt(fooled ? { ...r, type: 'straight' } : r, Math.max(at, tm.now));
    const k = r.ghost ? 1 - 1.6 * r.ghost : 1; // a visible ghost makes the read easier
    this._set(at, e.x + rng.gauss(0, skill.read * k), e.y + rng.gauss(0, skill.read * k));
  }

  _run(t) {
    const p = this.plan;
    if (!p) return;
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

// The PRO BOT line on the card: the pro bot really plays the same nine reads.
export function proBotRun(seed, level, readCount = 9) {
  const { score, timingMs, readPx } = playSession(new Session({ seed, level, readCount }), BOTS.pro, `${seed}|pro`).report;
  return { label: 'PRO BOT', score, timingMs, readPx };
}
