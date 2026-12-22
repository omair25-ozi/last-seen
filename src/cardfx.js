// Sparks and confetti over the scouting card, on their own small canvas. It is hidden and idle unless
// particles are alive. Positions are stage pixels; drawn at half size because everything here is soft or fast.
import { W, H } from './config.js';
import { SKY, ICE, ORANGE, AMBER, WHITE } from './art.js';

export const MAX_BITS = 260;
const SCALE = 0.5;

export class CardFx {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    this.ctx = canvas.getContext('2d');
    this.bits = [];
    canvas.hidden = true;
  }

  _add(b) {
    if (this.bits.length >= MAX_BITS) this.bits.shift();
    this.bits.push({ t: 0, ...b });
    this.canvas.hidden = false;
  }

  sparks(x, y, n, hot) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 380;
      this._add({ x, y, vx: Math.cos(a) * v + 90, vy: Math.sin(a) * v, g: 500, drag: 2, size: 4 + Math.random() * 5, color: [hot ? ORANGE : SKY, hot ? AMBER : ICE, WHITE][i % 3], life: 0.25 + Math.random() * 0.35 });
    }
  }

  confetti() {
    const colors = [SKY, ICE, ORANGE, AMBER, WHITE];
    for (let i = 0; i < 180; i++) {
      const left = i % 2 === 0;           // two cannons from the bottom corners
      this._add({
        x: left ? -20 : W + 20, y: H * 0.85, vx: (left ? 1 : -1) * (300 + Math.random() * 1500), vy: -700 - Math.random() * 1300,
        g: 1100, drag: 0.9, size: 14 + Math.random() * 14, color: colors[i % colors.length], life: 2.4 + Math.random() * 1.2,
        paper: true, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, flip: Math.random() * 6,
      });
    }
  }

  clear() {
    this.bits.length = 0;
    this.canvas.hidden = true;
  }

  frame(dt) {
    if (this.canvas.hidden) return;
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    let n = 0;
    for (const b of this.bits) {
      b.t += dt;
      if (b.t >= b.life) continue;
      this.bits[n++] = b;
      const k = Math.max(0, 1 - b.drag * dt);
      b.vx *= k;
      b.vy = b.vy * k + b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      ctx.globalAlpha = Math.min(1, (1 - b.t / b.life) * 3);
      ctx.fillStyle = b.color;
      if (b.paper) {                      // tumbling paper: turn, and squash as if flipping over
        const a = b.rot + b.spin * b.t;
        const c = Math.cos(a) * SCALE, s = Math.sin(a) * SCALE;
        const f = Math.cos(b.flip + b.t * 9);
        ctx.setTransform(c, s, -s * f, c * f, b.x * SCALE, b.y * SCALE);
        ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
      } else {
        ctx.setTransform(SCALE, 0, 0, SCALE, b.x * SCALE, b.y * SCALE);
        ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
      }
    }
    this.bits.length = n;
    if (!n) this.clear();
  }
}
