// The ghost demo before a fan's first run: no reading, just show it once.
// It plays the real game logic on one fixed read with its own drill object, so nothing it does can
// reach the player's shots or score. Its events go out wrapped as 'demo' events.
import { DEMO_TIME } from './config.js';
import { SmokeDrill, smokeTiming, demoRead, enemyAt } from './smoke.js';

const ease = (u) => u * u * (3 - 2 * u);

export class Demo {
  constructor(emit) {
    this.t = 0;
    const tm = smokeTiming({ beat: 0.55, window: 0.6 }, { spot: 0.3, run: 1, enter: 0.15, reveal: 2 });
    const read = demoRead(tm);
    const at = tm.now + 0.04;
    const e = enemyAt(read, at);
    this.drill = new SmokeDrill({ seed: 'demo', script: { tm, reads: [read] }, emit: (type, payload) => emit('demo', { type, payload }) });
    this.moves = [{ t: 1.1, x: 700, y: 850 }, { t: at - 0.15, x: e.x - 25, y: e.y }, { t: at, x: e.x, y: e.y, click: true }];
    this.cursor = { x: this.moves[0].x, y: this.moves[0].y };
    this.next = 0;
    this.clickT = -9;                     // when the ghost last clicked, for its press animation
  }

  get done() { return this.t >= DEMO_TIME; }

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
