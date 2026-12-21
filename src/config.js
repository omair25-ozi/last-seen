// Shared constants. All distances are in "map units" (the map is 1600 x 1000).

export const MAP_W = 1600;
export const MAP_H = 1000;

export const CORRIDOR = 64;      // corridor width (visual)
export const BODY = 32;          // one enemy body-length, used for scoring and insight text
export const TICK = 0.25;        // seconds between radar blips; one ring segment = one tick

export const ROUND_COUNT = 10;
export const INTRO_TIME = 1.2;   // round banner
export const GRACE_TIME = 1.5;   // time after the ring closes before the round counts as "too late"
export const REVEAL_TIME = 2.6;  // reveal animation length
export const REVEAL_MIN = 0.8;   // after this a click skips the rest of the reveal
export const RESULTS_IDLE = 20;  // seconds of no input on the results screen before attract mode
export const TAG_LEAD = 0.75;    // the speed tag appears this long before the fog
export const PING_OFFSET = 70;   // footstep ping fires this far past the hidden junction

export const STORAGE_PREFIX = 'lastseen.v1.';
