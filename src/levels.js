// Difficulty levels. Every number that changes per level lives here, so "EASY is never harder than NORMAL,
// NORMAL never harder than PRO" can be checked parameter by parameter (tests/levels.test.js).
//   beat     seconds between 3, 2, 1 and NOW          window   seconds to shoot after NOW
//   ghosts   how visible the hidden enemy is in the reads of wave 1 (0 = not at all)
//   mult     every score is multiplied by this, so the same player gets about the same score on every level
export const LEVELS = {
  easy: { name: 'EASY', beat: 0.9, window: 1.3, ghosts: [0.35, 0.25, 0.15], mult: 0.98 },
  normal: { name: 'NORMAL', beat: 0.75, window: 1.0, ghosts: [0.35, 0.15, 0], mult: 1 },
  pro: { name: 'PRO', beat: 0.6, window: 0.8, ghosts: [0.35, 0, 0], mult: 1.02 },
};
export const LEVEL_IDS = Object.keys(LEVELS);

// Anything unknown counts as NORMAL.
export const levelId = (id) => (Object.hasOwn(LEVELS, id ?? '') ? id : 'normal');
