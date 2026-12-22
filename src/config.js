// Shared constants. All distances are design pixels: the game is laid out on a 1920 x 1080 stage and
// scaled to the real screen, so logic, ratings and tests never depend on the monitor.

export const STORAGE_PREFIX = 'scouted.v1.';

export const W = 1920;
export const H = 1080;
export const TOP_BAR = 100;       // height of the play HUD; nothing clickable appears under it

// Session pacing (seconds)
export const INTRO_TIME = 1.4;    // icon + one word + max 4 small words
export const COUNT_TIME = 0.9;    // 3 - 2 - 1 - GO
export const COUNT_BEATS = 4;
export const OUTRO_TIME = 0.8;    // short beat so the last hit can land before the next card
export const DEMO_TIME = 3;       // wordless ghost demo before each drill, first run only
export const TURN_TIME = 0.6;     // YOUR TURN
export const WIPE_TIME = 0.3;     // wipe between drills, half on each side of the cut
export const DRILLS = ['flick', 'smoke', 'hold'];
export const DRILL_INFO = {
  flick: { name: 'FLICK', hint: 'CLICK THE TARGETS', live: 'FLICK' },
  smoke: { name: 'READ THE SMOKE', hint: 'SHOOT WHERE IT IS', live: 'SMOKE' },
  hold: { name: 'HOLD', hint: 'SHOOT ONLY REAL PEEKS', live: 'HOLD' },
};

// Booth behaviour (seconds)
export const RESULTS_IDLE = 20;   // no input on the card -> attract
export const ABANDON_IDLE = 12;   // no click during a drill -> attract, nothing saved

// Scouting card reveal (seconds from the card appearing)
export const CARD_BARS = [0.5, 1.3, 2.1]; // when each bar starts to fill
export const CARD_BAR_FILL = 0.65;
export const CARD_OVR = 3.0;      // the big number lands
export const CARD_DONE = 3.8;     // initials entry opens

// Placeholder until booth staff can set a real pro score (later task).
export const DEFAULT_BENCHMARK = { label: 'SAMPLE PRO (placeholder)', ovr: 88 };
