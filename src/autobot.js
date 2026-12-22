// Proof of sustained use: a bot plays N full sessions through the booth, the way fans do:
// attract -> nine reads -> card -> initials (or skip) -> leaderboard -> 20 s idle reset -> attract.
// No DOM here, so the browser run (?autobot=N) and the Node run (npm run soak) share the same flow.
import { Bot, BOTS } from './bots.js';
import { LEVEL_IDS } from './levels.js';
import { W, H } from './config.js';

export const AUTOBOT_DT = 1 / 60;        // game seconds per logic step, the same as in real play
export const CHECK_EVERY = 50;
const TITLE_TIME = 1;                    // game seconds on the title screen between players
const PLAYERS = Object.keys(BOTS);

// ?autobot -> 1000, ?autobot=200 -> 200, no autobot -> 0
export function autobotCount(search = '') {
  const v = new URLSearchParams(search).get('autobot');
  if (v === null) return 0;
  const n = Math.floor(Number(v));
  return n >= 1 && n <= 100000 ? n : 1000;
}

export class Autobot {
  // onSession(n): after every finished session, back on the title screen.
  constructor({ app, sessions = 1000, onSession = () => {} }) {
    this.app = app;
    this.sessions = sessions;
    this.onSession = onSession;
    this.n = 0;
    this.saved = 0;
    this.gameTime = 0;
    this.waitT = 0;
    this.bot = null;
  }

  get done() { return this.n >= this.sessions; }
  get cursor() { return this.bot ? this.bot.cursor : null; }

  step(dt = AUTOBOT_DT) {
    if (this.done) return;
    const { app, n } = this;
    app.tick(dt);
    this.gameTime += dt;
    if (app.mode === 'attract') {
      if (this.bot) {                    // the card just reset itself
        this.bot = null;
        this.waitT = 0;
        this.n++;
        this.onSession(this.n);
        return;
      }
      this.waitT += dt;
      if (this.waitT < TITLE_TIME) return;
      if (n % 3) app.startGame({ level: LEVEL_IDS[Math.floor(n / 3) % 3] }); // the EASY / PRO buttons
      else app.pointer(W / 2, H / 2);
      this.bot = new Bot(app.session, BOTS[PLAYERS[n % PLAYERS.length]], `auto-${n}`, (x, y) => app.pointer(x, y));
    } else if (app.mode === 'play') this.bot.act();
    else if (app.cardReady && !app.entry.closed) {
      if (n % 5 === 4) app.skipInitials();
      else if (app.entry.letters.length < 3) app.typeLetter('BOT'[app.entry.letters.length]);
      else if (app.submitInitials()) this.saved++;
    }
  }
}

const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10);

// Collects one row per CHECK_EVERY sessions. Heap: the lowest and highest reading in that stretch; the
// lowest one is what is left right after the browser cleaned up, so a leak shows up there.
export class SoakMeter {
  constructor({ kind, sessions, info = {} }) {
    this.report = { game: 'LAST SEEN', kind, sessions, completed: 0, every: CHECK_EVERY, startedAt: new Date().toISOString(), realSeconds: 0, gameHours: 0, errors: 0, longestFrameMs: null, ...info, points: [] };
    this.t = 0;
    this.sec = { t: 0, n: 0 };
    this._reset();
  }

  _reset() { this.win = { t: 0, n: 0, fpsMin: null, lo: null, hi: null }; }

  // One rendered frame that took ms of real time.
  frame(ms) {
    const { win, sec, report } = this;
    this.t += ms;
    win.t += ms; win.n++;
    sec.t += ms; sec.n++;
    report.longestFrameMs = Math.max(report.longestFrameMs || 0, Math.round(ms));
    if (sec.t >= 1000) {                 // the slowest full second counts as the minimum
      const fps = (sec.n * 1000) / sec.t;
      win.fpsMin = win.fpsMin === null ? fps : Math.min(win.fpsMin, fps);
      this.sec = { t: 0, n: 0 };
    }
  }

  heap(mb) {
    const { win } = this;
    win.lo = win.lo === null ? mb : Math.min(win.lo, mb);
    win.hi = win.hi === null ? mb : Math.max(win.hi, mb);
  }

  // extra: { domNodes, storageKB, listeners }
  point(session, gameTime, extra) {
    const { win, report } = this;
    const p = { session, fpsAvg: win.t ? r1((win.n * 1000) / win.t) : null, fpsMin: r1(win.fpsMin), heapMB: r1(win.lo), heapMaxMB: r1(win.hi), ...extra };
    report.points.push(p);
    report.completed = session;
    report.realSeconds = Math.round(this.t / 1000);
    report.gameHours = r1(gameTime / 3600);
    this._reset();
    return p;
  }
}
