// Scoring: smooth Gaussian falloff with distance, plus a bonus for near-perfect reads.
import { BODY } from './config.js';

export const CORE_POINTS = 800;
export const TAIL_POINTS = 200;
export const SIGMA_CORE = 1.75 * BODY; // 56 units: the "you nailed it" zone
export const SIGMA_TAIL = 7 * BODY;    // 224 units: still worth something if you read the direction
export const PERFECT_RADIUS = 0.5 * BODY;
export const PERFECT_BONUS = 250;
export const MAX_ROUND_POINTS = CORE_POINTS + TAIL_POINTS + PERFECT_BONUS; // 1250
export const HIT_RADIUS = 3 * BODY;    // a "hit" keeps the streak alive
export const STREAK_STEP = 50;
export const STREAK_MAX_BONUS = 200;

export const GRADES = [
  { name: 'PERFECT', max: PERFECT_RADIUS },
  { name: 'GREAT', max: 1.5 * BODY },
  { name: 'GOOD', max: HIT_RADIUS },
  { name: 'CLOSE', max: 6 * BODY },
  { name: 'MISS', max: Infinity },
];

export function gradeFor(d) {
  if (!Number.isFinite(d)) return 'LATE';
  for (const g of GRADES) if (d <= g.max) return g.name;
  return 'MISS';
}

// Points for a miss distance d (map units). Monotonic non-increasing, bounded to [0, 1250].
export function scoreDistance(d) {
  if (!Number.isFinite(d) || d < 0) return { points: 0, perfect: false, grade: gradeFor(d) };
  const core = CORE_POINTS * Math.exp(-(d * d) / (2 * SIGMA_CORE * SIGMA_CORE));
  const tail = TAIL_POINTS * Math.exp(-(d * d) / (2 * SIGMA_TAIL * SIGMA_TAIL));
  const perfect = d <= PERFECT_RADIUS;
  const points = Math.round(core + tail) + (perfect ? PERFECT_BONUS : 0);
  return { points, perfect, grade: gradeFor(d) };
}

// Streak bonus for the n-th hit in a row (n >= 2 earns 50, 100, 150, 200 max).
export function streakBonus(streak) {
  if (streak < 2) return 0;
  return Math.min(STREAK_MAX_BONUS, STREAK_STEP * (streak - 1));
}

export function maxTotal(rounds) {
  let total = 0;
  for (let i = 0; i < rounds; i++) total += MAX_ROUND_POINTS + streakBonus(i + 1);
  return total;
}

// Titles are calibrated against the simulated players (see tests/players.test.js).
export const RANKS = [
  { min: 10000, title: 'ORACLE' },
  { min: 7000, title: 'HUNTER' },
  { min: 4500, title: 'TRACKER' },
  { min: 2000, title: 'SCOUT' },
  { min: 0, title: 'ROOKIE' },
];

export function rankTitle(total) {
  for (const r of RANKS) if (total >= r.min) return r.title;
  return 'ROOKIE';
}
