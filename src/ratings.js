// Turns raw drill results into the scouting card: three ratings (0-99), OVR, role and tier.
// Every rating only ever goes up when an input gets better (see tests/ratings.test.js).
// The curves are calibrated against the simulated players in bots.js (see tests/bots.test.js).
import { LEVELS } from './levels.js';

export const ROLES = { aim: 'ENTRY FRAGGER', sense: 'SHOT CALLER', discipline: 'ANCHOR', flex: 'FLEX' };
export const FLEX_SPREAD = 8;
export const TIERS = [
  { min: 85, name: 'PRO PROSPECT' },
  { min: 70, name: 'SEMI-PRO' },
  { min: 50, name: 'RANKED' },
  { min: 0, name: 'ROOKIE' },
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const rating = (v) => Math.round(99 * clamp01(v));
// 1 at `best` ms or faster, 0 at `worst` ms or slower.
const speed = (ms, best, worst) => (ms === null || ms === undefined ? 0 : clamp01((worst - ms) / (worst - best)));

export function aimRating({ avgMs, accuracy, headShare }) {
  return rating(Math.pow(clamp01(accuracy), 0.9) * (0.2 + 0.65 * speed(avgMs, 420, 960) + 0.15 * clamp01(headShare)));
}

export function senseRating({ ratedError }) {
  const curve = (e) => 1 / (1 + Math.pow(e / 130, 1.6));
  const zero = curve(320);
  return rating((curve(Math.max(0, ratedError)) - zero) / (1 - zero));
}

export function disciplineRating({ hitShare, avgMs, baited, wild }) {
  const quick = 0.4 + 0.6 * speed(avgMs, 160, 640);
  return rating(clamp01(hitShare) * quick * Math.pow(0.85, baited + wild));
}

export function overall({ aim, sense, discipline }) {
  return Math.round((aim + sense + discipline) / 3);
}

export function roleFor({ aim, sense, discipline }) {
  const max = Math.max(aim, sense, discipline);
  if (max - Math.min(aim, sense, discipline) <= FLEX_SPREAD) return 'flex';
  if (aim === max) return 'aim';
  return sense === max ? 'sense' : 'discipline';
}

export function tierFor(ovr) {
  return TIERS.find((t) => ovr >= t.min).name;
}

// Same formulas on every level, then the level's curve: EASY counts for a little less, PRO for a little more.
export const forLevel = (value, level) => Math.round(99 * Math.pow(value / 99, LEVELS[level].curve));

export function scoutingReport({ flick, smoke, hold }, level = 'normal') {
  const raw = { aim: aimRating(flick), sense: senseRating(smoke), discipline: disciplineRating(hold) };
  const ratings = { aim: forLevel(raw.aim, level), sense: forLevel(raw.sense, level), discipline: forLevel(raw.discipline, level) };
  const ovr = overall(ratings);
  const role = roleFor(ratings);
  const kills = flick.hits + hold.hits;
  return {
    level,
    raw,
    ratings,
    ovr,
    role,
    roleName: ROLES[role],
    tier: tierFor(ovr),
    points: flick.points + smoke.points + hold.points,
    stats: {
      reactionMs: kills ? Math.round((flick.sumMs + hold.sumMs) / kills) : null, // seen -> shot, FLICK and HOLD
      accuracy: Math.round(flick.accuracy * 100),
      smokeError: smoke.avgError === null ? null : Math.round(smoke.avgError),
      smokeOnTime: smoke.onTime,
      smokeReads: smoke.reads.length,
      baited: hold.baited,
    },
  };
}
