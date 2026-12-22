// Difficulty levels. Every number a drill changes per level lives here, so "EASY is never harder than
// NORMAL, NORMAL never harder than PRO" can be checked parameter by parameter (tests/levels.test.js).
// The rating curves are the same for all levels; `mult` then makes an OVR mean about the same skill.
export const LEVELS = {
  easy: {
    name: 'EASY',
    mult: 0.85,
    flick: { life: [2.6, 1.4], radius: [70, 44] },
    smoke: { beat: 0.9, window: 1.3, ghosts: [0.35, 0.25, 0.15, 0, 0] },
    hold: { fakes: 0.25, up: [1.0, 0.7] },
  },
  normal: {
    name: 'NORMAL',
    mult: 1,
    flick: { life: [2.0, 1.0], radius: [60, 34] },
    smoke: { beat: 0.75, window: 1.0, ghosts: [0.35, 0.15, 0, 0, 0] },
    hold: { fakes: 0.4, up: [0.7, 0.45] },
  },
  pro: {
    name: 'PRO',
    mult: 1.1,
    flick: { life: [1.4, 0.7], radius: [50, 26] },
    smoke: { beat: 0.6, window: 0.8, ghosts: [0.35, 0, 0, 0, 0] },
    hold: { fakes: 0.5, up: [0.55, 0.4] },
  },
};
export const LEVEL_IDS = Object.keys(LEVELS);

// Anything unknown, including scores saved before levels existed, counts as NORMAL.
export const levelId = (id) => (Object.hasOwn(LEVELS, id ?? '') ? id : 'normal');
