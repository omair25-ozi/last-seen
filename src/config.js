// Shared constants. All distances are design pixels: the game is laid out on a 1920 x 1080 stage and
// scaled to the real screen, so logic, scores and tests never depend on the monitor.

export const STORAGE_PREFIX = 'lastseen.';

export const W = 1920;
export const H = 1080;
export const TOP_BAR = 100;       // height of the play HUD; nothing clickable appears under it

// Session pacing (seconds). The game's only 3-2-1 is the one you shoot on, so a run starts without a countdown.
export const INTRO_TIME = 1.6;    // LAST SEEN + the one question
export const DEMO_TIME = 5;       // wordless ghost demo, first run only
export const TURN_TIME = 0.8;     // YOUR TURN
export const WAVE_TIME = 2.2;     // "WAVE 2" between waves and "CLOUD 9" before the last read, each with one short line
export const OUTRO_TIME = 0.8;    // short beat after the last read
export const HERO_TIME = 5;       // title picture between two rounds of attract footage
export const WIPE_TIME = 0.3;     // wipe into and out of the run, half on each side of the cut

// Booth behaviour (seconds)
export const RESULTS_IDLE = 20;   // no input on the card -> attract
export const TAKEHOME_IDLE = 30;  // ... while the card shows a QR code: time to take out a phone
export const ABANDON_IDLE = 18;   // no click and no mouse movement during the run -> attract, nothing saved. Longer than two shots can be apart

// Result card (seconds from the card appearing)
export const REPLAY_START = 0.5;  // the truth replay starts ...
export const REPLAY_TIME = 3;     // ... and shows all reads in this time
export const CARD_SCORE = 3.7;    // title and numbers land
export const CARD_DONE = 4.3;     // initials entry opens
export const PHONE_ENTRY = 2.4;   // ... this much later on a phone, where the big letters cover the card. A tap opens them at once

export const PLAY_URL = 'https://omair25-ozi.github.io/last-seen/'; // where the QR code leads when the game runs from a local file; never opened by the game itself
export const DEFAULT_EVENT = 'FAN BOOTH'; // printed on the card; ?event=NAME changes it
