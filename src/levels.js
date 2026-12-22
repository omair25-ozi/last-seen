// Difficulty levels. Every number a drill changes per level lives here, so "EASY is never harder than
// NORMAL, NORMAL never harder than PRO" can be checked parameter by parameter (tests/levels.test.js).
// The rating formulas are the same for all levels; `curve` then makes an OVR mean about the same skill:
// rating = 99 x (raw / 99) ^ curve. Above 1 takes points away in the middle, below 1 gives some back, and
// 0 and 99 stay put. A plain multiplier cannot do this: one that is fair to a pro is 8 points unfair to a beginner.
export const LEVELS = {
  easy: {
    name: 'EASY',
    curve: 1.15,
    flick: { life: [2.6, 1.4], radius: [70, 44] },
    smoke: { beat: 0.9, window: 1.3, ghosts: [0.35, 0.25, 0.15, 0, 0] },
    hold: { fakes: 0.25, up: [1.0, 0.7] },
  },
  normal: {
    name: 'NORMAL',
    curve: 1,
    flick: { life: [2.0, 1.0], radius: [60, 34] },
    smoke: { beat: 0.75, window: 1.0, ghosts: [0.35, 0.15, 0, 0, 0] },
    hold: { fakes: 0.4, up: [0.7, 0.45] },
  },
  pro: {
    name: 'PRO',
    curve: 0.8,
    flick: { life: [1.4, 0.7], radius: [50, 26] },
    smoke: { beat: 0.6, window: 0.8, ghosts: [0.35, 0, 0, 0, 0] },
    hold: { fakes: 0.5, up: [0.55, 0.4] },
  },
};
export const LEVEL_IDS = Object.keys(LEVELS);

// Anything unknown, including scores saved before levels existed, counts as NORMAL.
export const levelId = (id) => (Object.hasOwn(LEVELS, id ?? '') ? id : 'normal');
