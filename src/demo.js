// The 3-second ghost demo before each drill on a fan's first run: no reading, just show it.
// It plays the real drill logic on a fixed script with its own drill object, so nothing it does can
// reach the player's shots, score or ratings. Its events go out wrapped as 'demo' events.
import { DEMO_TIME, W, H } from './config.js';
import { FlickDrill } from './flick.js';
import { SmokeDrill, smokeTiming, demoRead, enemyAt } from './smoke.js';
import { HoldDrill } from './hold.js';

const ease = (u) => u * u * (3 - 2 * u);

function script(kind, emit) {
  if (kind === 'flick') {
    const targets = [[690, 470], [1240, 660]];
    return {
      drill: new FlickDrill({ seed: 'demo', duration: DEMO_TIME, script: targets, emit }),
      moves: [ // the first hit is off centre, the second is the HEADSHOT
        { t: 0.3, x: W / 2, y: 820 }, { t: 0.85, x: 690 + 34, y: 470 + 12, click: true },
        { t: 1.25, x: 724, y: 482 }, { t: 1.85, x: 1240, y: 660, click: true },
      ],
    };
  }
  if (kind === 'smoke') {
    const tm = smokeTiming({ beat: 0.36, window: 0.6 }, { watch: 0.62, reveal: 1.2 });
    const read = demoRead(tm);
    const at = tm.now + 0.08;
    const e = enemyAt(read, at);
    return {
      drill: new SmokeDrill({ seed: 'demo', script: { tm, reads: [read] }, emit }),
      moves: [{ t: 0.7, x: 700, y: 840 }, { t: at - 0.1, x: e.x - 20, y: e.y }, { t: at, x: e.x, y: e.y, click: true }],
    };
  }
  const event = (index, name, start, tell, up, fade) => {
    const peek = start + tell, end = peek + up;
    return { index, kind: name, steps: false, tell, up, fade, start, peek, end, over: end + fade, length: tell + up + fade, gap: 0 };
  };
  return {
    drill: new HoldDrill({ seed: 'demo', duration: DEMO_TIME, events: [event(0, 'flicker', 0.15, 0.5, 0, 0.55), event(1, 'real', 1.45, 0.3, 0.7, 0)], emit }),
    moves: [{ t: 0, x: 1000, y: H * 0.55 }, { t: 2.05, x: 1000, y: H * 0.55, click: true }],
    fake: [0.4, 1.3], // the ghost holds its fire: big X + FAKE
  };
}

export class Demo {
  constructor(kind, emit) {
    this.kind = kind;
    this.t = 0;
    Object.assign(this, { fake: null }, script(kind, (type, payload) => emit('demo', { type, payload })));
    this.cursor = { x: this.moves[0].x, y: this.moves[0].y };
    this.next = 0;
    this.clickT = -9;                     // when the ghost last clicked, for its press animation
  }

  get done() { return this.t >= DEMO_TIME; }
  get showFake() { return !!this.fake && this.t >= this.fake[0] && this.t < this.fake[1]; }

  update(dt) {
    this.t += dt;
    this.drill.update(dt);
    while (this.next < this.moves.length && this.t >= this.moves[this.next].t) {
      const m = this.moves[this.next++];
      this.cursor = { x: m.x, y: m.y };
      if (m.click) { this.clickT = this.t; this.drill.click(m.x, m.y); }
    }
    const a = this.moves[this.next - 1], b = this.moves[this.next];
    if (a && b) {
      const u = ease((this.t - a.t) / (b.t - a.t));
      this.cursor = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
  }
}
