// One play-through: 10 rounds of  intro -> visible -> fog -> reveal.  No DOM, no timers:
// everything advances through update(dt), so it runs identically in Node tests.
import { Emitter } from './emitter.js';
import { generateRounds } from './rounds.js';
import { analyzeClick, pickInsight } from './insight.js';
import { scoreDistance, streakBonus, rankTitle, HIT_RADIUS } from './scoring.js';
import { TICK, INTRO_TIME, GRACE_TIME, REVEAL_TIME, REVEAL_MIN, ROUND_COUNT } from './config.js';

export class Game {
  constructor({ seed, count = ROUND_COUNT, rounds = null } = {}) {
    this.seed = String(seed);
    this.rounds = rounds || generateRounds(this.seed, { count });
    this.events = new Emitter();
    this.reset();
  }

  reset() {
    this.phase = 'idle';
    this.phaseT = 0;
    this.roundT = 0;
    this.roundIndex = 0;
    this.results = [];
    this.total = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.current = null;
    this.blipCount = 0;
    this.tickCount = 0;
    this.pinged = false;
    this.ringClosed = false;
    this.summary = null;
    this.elapsed = 0;
  }

  start() {
    this.reset();
    this.events.emit('start', { seed: this.seed, count: this.rounds.length });
    this._enter(0);
  }

  get round() {
    return this.rounds[this.roundIndex] || null;
  }

  get active() {
    return this.phase !== 'idle' && this.phase !== 'over';
  }

  _enter(i) {
    this.roundIndex = i;
    this.phase = 'intro';
    this.phaseT = 0;
    this.roundT = 0;
    this.current = null;
    this.blipCount = 0;
    this.tickCount = 0;
    this.pinged = false;
    this.ringClosed = false;
    this.events.emit('roundStart', { index: i, round: this.round });
  }

  update(dt) {
    if (!this.active) return;
    dt = Math.max(0, Math.min(dt, 0.1));
    this.elapsed += dt;
    this.phaseT += dt;
    const r = this.round;

    if (this.phase === 'intro') {
      if (this.phaseT >= INTRO_TIME) {
        this.phase = 'visible';
        this.phaseT = 0;
        this.roundT = 0;
        this.blipCount = 1;
        this.events.emit('visible', { round: r });
      }
      return;
    }

    if (this.phase === 'visible') {
      this.roundT += dt;
      const k = Math.min(r.visTicks, Math.floor(this.roundT / TICK + 1e-9));
      while (this.blipCount <= k) {
        this.events.emit('blip', { k: this.blipCount, round: r });
        this.blipCount++;
      }
      if (this.roundT >= r.tVis) {
        this.phase = 'fog';
        this.phaseT = this.roundT - r.tVis;
        this.events.emit('fog', { round: r });
      }
      return;
    }

    if (this.phase === 'fog') {
      this.roundT += dt;
      const hidT = this.roundT - r.tVis;
      const k = Math.min(r.hidTicks, Math.floor(hidT / TICK + 1e-9));
      while (this.tickCount < k) {
        this.tickCount++;
        this.events.emit('tick', { k: this.tickCount, left: r.hidTicks - this.tickCount, round: r });
      }
      if (r.ping && !this.pinged && this.roundT >= r.ping.t) {
        this.pinged = true;
        this.events.emit('ping', { ping: r.ping, round: r });
      }
      if (!this.ringClosed && hidT >= r.tHid) {
        this.ringClosed = true;
        this.events.emit('ringClosed', { round: r });
      }
      if (hidT >= r.tHid + GRACE_TIME) this._resolve(null);
      return;
    }

    if (this.phase === 'reveal' && this.phaseT >= REVEAL_TIME) this._advance();
  }

  // Map-space click. Returns true if the click did something.
  click(x, y) {
    if (this.phase === 'fog') {
      this._resolve({ x, y, t: this.roundT });
      return true;
    }
    if (this.phase === 'reveal' && this.phaseT >= REVEAL_MIN) {
      this._advance();
      return true;
    }
    return false;
  }

  _resolve(click) {
    const r = this.round;
    const res = analyzeClick(r, click);
    const sc = scoreDistance(res.dist);
    const hit = res.dist <= HIT_RADIUS;
    this.streak = hit ? this.streak + 1 : 0;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const bonus = hit ? streakBonus(this.streak) : 0;
    res.points = sc.points;
    res.perfect = sc.perfect;
    res.grade = sc.grade;
    res.bonus = bonus;
    res.streak = this.streak;
    res.gained = sc.points + bonus;
    this.total += res.gained;
    res.total = this.total;
    this.results.push(res);
    this.current = res;
    this.phase = 'reveal';
    this.phaseT = 0;
    this.events.emit('result', { result: res, round: r });
  }

  _advance() {
    if (this.roundIndex + 1 < this.rounds.length) {
      this._enter(this.roundIndex + 1);
      return;
    }
    this.phase = 'over';
    this.phaseT = 0;
    this.summary = summarize(this.results, this.total, this.bestStreak, this.seed);
    this.events.emit('over', { summary: this.summary });
  }

  dispose() {
    this.events.clear();
    this.reset();
  }
}

export function summarize(results, total, bestStreak, seed) {
  const played = results.filter((r) => !r.late);
  const avg = played.length ? played.reduce((a, r) => a + r.bodies, 0) / played.length : null;
  let best = null;
  for (const r of played) if (!best || r.dist < best.dist) best = r;
  return {
    seed,
    total,
    rank: rankTitle(total),
    rounds: results.map((r) => ({
      index: r.index, title: r.title, type: r.type, grade: r.grade, points: r.gained,
      bodies: Number.isFinite(r.bodies) ? r.bodies : null,
    })),
    perfects: results.filter((r) => r.perfect).length,
    hits: results.filter((r) => r.dist <= HIT_RADIUS).length,
    avgBodies: avg,
    bestStreak,
    bestRound: best ? best.index : null,
    insight: pickInsight(results),
  };
}
