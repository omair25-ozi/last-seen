// Shared test helpers: simulated players driving the real Game state machine, and a fake canvas.
import { Game } from '../src/game.js';
import { createRng } from '../src/rng.js';
import { publicView, predictIdeal, predictNaive, predictLinear, predictRandom, predictHuman } from '../src/players.js';

export const STRATEGIES = {
  ideal: (round) => predictIdeal(publicView(round)),
  human: (round, rng) => predictHuman(publicView(round), rng),
  linear: (round) => predictLinear(publicView(round)),
  naive: (round) => predictNaive(publicView(round)),
  random: (round, rng) => predictRandom(rng),
};

// When a player commits: most of the ring, and always after the footstep ping.
export function clickTime(round, rng, frac = 0.9) {
  let t = round.tVis + round.tHid * (rng ? rng.range(frac - 0.1, frac + 0.05) : frac);
  if (round.ping) t = Math.max(t, round.ping.t + 0.1);
  return t;
}

// Play one full game through Game.update/click with a strategy. Returns the finished Game.
export function playGame(seed, strategy, { dt = 1 / 30, rngSeed = 'player', game = null } = {}) {
  const rng = createRng(`${rngSeed}|${seed}`);
  const g = game || new Game({ seed });
  g.start();
  let plan = null;
  let guard = 0;
  while (g.phase !== 'over' && guard++ < 100000) {
    g.update(dt);
    if (g.phase === 'fog') {
      if (!plan || plan.index !== g.roundIndex) {
        const p = strategy(g.round, rng);
        plan = { index: g.roundIndex, at: clickTime(g.round, rng), p };
      }
      if (plan.p && g.roundT >= plan.at) g.click(plan.p.x, plan.p.y);
    } else if (g.phase === 'reveal' && g.phaseT > 1.0) {
      g.click(0, 0);
    }
  }
  if (g.phase !== 'over') throw new Error('game did not finish');
  return g;
}

export function fakeContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const store = {
    measureText: (s) => ({ width: String(s).length * 12 }),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  };
  return new Proxy(store, {
    get(t, p) { return p in t ? t[p] : noop; },
    set(t, p, v) { t[p] = v; return true; },
  });
}

export function fakeCanvas() {
  const ctx = fakeContext();
  return { width: 1, height: 1, getContext: () => ctx };
}

export function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function sd(arr) {
  const m = mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, arr.length - 1));
}
