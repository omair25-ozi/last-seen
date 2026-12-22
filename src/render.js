// Canvas renderer. Reads game state, never changes it. Everything is drawn in stage pixels (1920 x 1080)
// through one transform. Soft things (glow, smoke) are sprites painted once in code, so a frame is cheap.
import { W, H, TOP_BAR, DRILLS, DRILL_INFO, INTRO_TIME, COUNT_TIME, COUNT_BEATS } from './config.js';
import { enemyAt, smokeDepth, WATCH, T_COUNT, T_NOW, BEAT } from './smoke.js';
import { createRng } from './rng.js';

export const FONT = 'Bahnschrift, "DIN Alternate", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
export const MAX_FX = 240;
const SKY = '#00AEEF';
const ICE = '#9BE4FF';
const ORANGE = '#FF7A1A';
const AMBER = '#FFC37A';
const RED = '#FF4D5E';
const WHITE = '#FFFFFF';
const TAU = Math.PI * 2;

const SHAKE_PX = 6;
const SHAKE_T = 0.12;
const HIT_STOP = 0.06;
export const WALL_X = 1090;              // HOLD: the corner the enemy peeks from
const HOLD_AGENT_X = 250;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const pop = (t) => { const u = clamp01(t) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }; // overshoot, settles at 1

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export class Renderer {
  constructor({ canvas, ctx, makeCanvas }) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.makeCanvas = makeCanvas;
    this.w = W;
    this.h = H;
    this.dpr = 1;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.reduced = false;
    this.pointer = null;                 // stage-space mouse position
    this.fx = [];
    this.stop = 0;
    this.shake = 0;
    this.kick = 0;
    this.clock = 0;                      // visual time; pauses during hit-stop
    this.shownPoints = 0;
    this.small = 1;
    this.smoke = null;                   // puffs of the current read
    this.holdY = H * 0.55;               // where the next peek appears
    this.agentY = H * 0.55;
    const dust = createRng('motes');
    this.motes = Array.from({ length: 26 }, () => ({ x: dust.range(0, W), y: dust.range(0, H), v: dust.range(8, 30), r: dust.range(1.5, 3.5) }));
    this.layer = makeCanvas();
    this.sprites = this._makeSprites();
  }

  resize(w, h, dpr = 1) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = dpr;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.scale = Math.min(this.w / W, this.h / H);
    this.ox = (this.w - W * this.scale) / 2;
    this.oy = (this.h - H * this.scale) / 2;
    this._paintArena();
  }

  // CSS pixels relative to the canvas -> stage pixels
  toStage(x, y) {
    return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale };
  }

  _stageSpace(ctx, sx = 0, sy = 0) {
    const k = this.scale * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.ox + sx * this.scale) * this.dpr, (this.oy + sy * this.scale) * this.dpr);
  }

  // ---------- sprites and static art ----------
  _sprite(size, paint) {
    const c = this.makeCanvas();
    c.width = size;
    c.height = size;
    paint(c.getContext('2d'), size);
    return c;
  }

  _makeSprites() {
    const glow = (hex) => this._sprite(256, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, rgba(hex, 0.85));
      r.addColorStop(0.25, rgba(hex, 0.4));
      r.addColorStop(0.6, rgba(hex, 0.1));
      r.addColorStop(1, rgba(hex, 0));
      g.fillStyle = r;
      g.fillRect(0, 0, s, s);
    });
    // One puff = many small soft blobs, lit from the top left.
    const puff = (seed, light, dark) => this._sprite(256, (g, s) => {
      const rng = createRng(`puff${seed}`);
      const blob = (x, y, r, hex, a) => {
        const p = g.createRadialGradient(x, y, 0, x, y, r);
        p.addColorStop(0, rgba(hex, a));
        p.addColorStop(0.55, rgba(hex, a * 0.55));
        p.addColorStop(1, rgba(hex, 0));
        g.fillStyle = p;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      };
      blob(s / 2, s / 2, s * 0.46, dark, 0.95);
      for (let i = 0; i < 22; i++) {
        const a = rng.range(0, TAU);
        const d = Math.sqrt(rng.next()) * s * 0.27;
        const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
        const lit = clamp01(0.5 - (Math.cos(a) + Math.sin(a)) * (d / (s * 0.27)) * 0.4);
        blob(x, y, rng.range(s * 0.09, s * 0.2), rng.next() < lit ? light : dark, rng.range(0.25, 0.5));
      }
    });
    return {
      orange: glow(ORANGE), sky: glow(SKY), white: glow(WHITE), red: glow(RED),
      puffs: [puff(1, '#C9DCF2', '#50688F'), puff(2, '#B4CBE8', '#435A80'), puff(3, '#DDEBFA', '#5F7AA3')],
      base: puff(4, '#8CA6CB', '#3A5076'),
    };
  }

  _paintArena() {
    const c = this.layer;
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createLinearGradient(0, 0, c.width * 0.6, c.height);
    bg.addColorStop(0, '#050B1E');
    bg.addColorStop(0.55, '#0A1A3A');
    bg.addColorStop(1, '#060E26');
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    this._stageSpace(g);

    // floor plates
    g.fillStyle = 'rgba(0,174,239,0.022)';
    for (const [x, y, w, h] of [[96, 192, 480, 288], [1344, 192, 480, 288], [96, 672, 480, 288], [1344, 672, 480, 288], [672, 384, 576, 384]]) {
      g.beginPath();
      g.moveTo(x + 40, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - 40);
      g.lineTo(x + w - 40, y + h); g.lineTo(x, y + h); g.lineTo(x, y + 40);
      g.closePath();
      g.fill();
    }
    // neon grid (runs past the stage so odd-shaped screens have no hard edge)
    for (let i = -10; i <= 30; i++) {
      const major = i % 4 === 0;
      g.strokeStyle = major ? 'rgba(0,174,239,0.17)' : 'rgba(0,174,239,0.065)';
      g.lineWidth = major ? 2 : 1.5;
      g.beginPath();
      g.moveTo(i * 96, -960); g.lineTo(i * 96, H + 960);
      g.moveTo(-960, i * 96); g.lineTo(W + 960, i * 96);
      g.stroke();
    }
    g.strokeStyle = 'rgba(155,228,255,0.35)';
    g.lineWidth = 3;
    for (let x = 0; x <= W; x += 384) {
      for (let y = 0; y <= H; y += 384) {
        g.beginPath();
        g.moveTo(x - 9, y); g.lineTo(x + 9, y);
        g.moveTo(x, y - 9); g.lineTo(x, y + 9);
        g.stroke();
      }
    }
    // centre mark
    g.strokeStyle = 'rgba(0,174,239,0.10)';
    g.lineWidth = 4;
    for (const r of [210, 330]) {
      g.beginPath();
      g.arc(W / 2, H * 0.55, r, 0, TAU);
      g.stroke();
    }
    const v = g.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 1250);
    v.addColorStop(0, 'rgba(3,7,20,0)');
    v.addColorStop(1, 'rgba(3,7,20,0.8)');
    g.fillStyle = v;
    g.fillRect(-960, -960, W + 1920, H + 1920);
  }

  // ---------- effects, driven by session events ----------
  attach(session) {
    this.fx.length = 0;
    this.stop = 0;
    this.shake = 0;
    this.kick = 0;
    this.shownPoints = 0;
    this.smoke = null;
    const ev = session.events;
    ev.on('shot', (s) => this._onShot(s, session));
    ev.on('expired', ({ target }) => this._add({ type: 'ring', x: target.x, y: target.y, r0: target.r, r1: target.r * 0.3, color: '#6D83AB', life: 0.2, w: 4 }));
    ev.on('ripple', ({ x, y }) => { for (let i = 0; i < 3; i++) this._add({ type: 'ring', x, y, r0: 12, r1: 130, color: AMBER, life: 0.7, w: 8, delay: i * 0.14 }); });
    ev.on('reveal', (o) => this._onReveal(o));
    ev.on('tell', ({ event }) => {
      this.holdY = clamp(this.pointer ? this.pointer.y : H * 0.55, TOP_BAR + 180, H - 160);
      if (event.kind === 'step') for (let i = 0; i < 2; i++) this._add({ type: 'ring', x: WALL_X, y: this.holdY, r0: 10, r1: 110, color: AMBER, life: 0.55, w: 7, delay: i * 0.17 });
    });
    ev.on('missed', () => this._text('MISSED', WALL_X - 170, this.holdY - 130, 84, RED));
  }

  _add(f) {
    if (this.fx.length >= MAX_FX) this.fx.shift();
    this.fx.push({ t: 0, delay: 0, ...f });
  }

  _text(text, x, y, size, color, life = 0.85) {
    this._add({ type: 'text', text, x: clamp(x, 260, W - 260), y: clamp(y, TOP_BAR + 90, H - 70), size, color, life });
  }

  _sparks(x, y, n, colors, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = (180 + Math.random() * 720) * power;
      this._add({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: colors[i % colors.length], life: 0.25 + Math.random() * 0.4, w: 3 + Math.random() * 4 });
    }
  }

  _impact(x, y, big) {
    if (!this.reduced) this.shake = SHAKE_T;
    this.stop = HIT_STOP;
    this._sparks(x, y, big ? 34 : 20, [ORANGE, AMBER, WHITE], big ? 1.25 : 1);
    this._add({ type: 'ring', x, y, r0: 16, r1: big ? 210 : 130, color: big ? WHITE : ORANGE, life: 0.35, w: big ? 14 : 9 });
    this._add({ type: 'glow', x, y, size: big ? 520 : 340, sprite: 'orange', life: 0.25 });
  }

  _onShot(s, session) {
    this.kick = 1;
    const hold = s.drill === 'hold';
    const from = hold ? { x: HOLD_AGENT_X + 80, y: this.agentY } : { x: W / 2, y: H + 120 };
    this._add({ type: 'tracer', x: s.x, y: s.y, a: Math.atan2(s.y - from.y, s.x - from.x), len: Math.min(420, Math.hypot(s.x - from.x, s.y - from.y)), life: 0.11 });
    this._add({ type: 'flash', x: s.x, y: s.y, rot: Math.random() * TAU, life: 0.09 });
    if (s.drill === 'smoke') {
      if (s.kind === 'early') this._text('TOO EARLY', W / 2, 300, 150, RED, 1.1);
      return;                            // the reveal shows the rest
    }
    if (s.kind === 'hit') {
      const x = hold ? WALL_X - 90 : s.tx, y = hold ? this.holdY : s.ty;
      const big = s.label === 'HEADSHOT';
      this._impact(x, y, big);
      this._text(`+${s.points}`, x, y - (big ? 60 : 80), 64, WHITE);
      if (big) this._text('HEADSHOT', x, y - 135, 88, AMBER);
    } else if (hold) {
      this._text(s.label, s.x, s.y - 90, s.kind === 'bait' ? 130 : 84, RED, 1);
      if (s.points) this._text(String(s.points), s.x, s.y + 60, 60, RED, 1);
      if (s.kind === 'bait' && !this.reduced) this.shake = SHAKE_T * 0.6;
    } else {
      this._add({ type: 'ring', x: s.x, y: s.y, r0: 6, r1: 40, color: '#8FA3C8', life: 0.22, w: 4 });
      if (session.phase === 'drill') this._text('MISS', s.x, s.y - 50, 48, '#9FB2D4', 0.45);
    }
  }

  _onReveal(o) {
    const side = o.ty > 420 ? -1 : 1;
    if (o.kind === 'hit') this._impact(o.tx, o.ty, o.label === 'BULLSEYE');
    if (o.kind === 'late') this._text('TOO LATE', W / 2, 300, 150, RED, 1);
    if (o.kind === 'late' || o.kind === 'early') return;
    const color = o.label === 'BULLSEYE' ? AMBER : o.label === 'CLOSE' ? ICE : '#C2CFE8';
    this._text(o.label, o.tx, o.ty + side * 150, o.label === 'BULLSEYE' ? 132 : 104, color, 0.95);
    this._text(`+${o.points}`, o.tx, o.ty + side * (side < 0 ? 250 : 245), 72, WHITE, 0.95);
  }

  // ---------- frame ----------
  draw(app, dt) {
    const ctx = this.ctx;
    this.shake = Math.max(0, this.shake - dt);
    this.kick = Math.max(0, this.kick - dt * 7);
    if (this.stop > 0) { this.stop -= dt; dt = 0; }
    this.clock += dt;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.layer, 0, 0);
    const k = (this.shake / SHAKE_T) * SHAKE_PX;
    this._stageSpace(ctx, k ? (Math.random() * 2 - 1) * k * 0.7 : 0, k ? (Math.random() * 2 - 1) * k * 0.7 : 0);
    this._drawMotes(dt);

    const s = app.mode === 'attract' ? app.demo : app.session;
    if (app.mode === 'card' || !s) return;
    const demo = app.mode === 'attract';
    const cursor = demo ? app.demoBot.cursor : this.pointer;
    if (demo) this.pointer = { ...cursor };
    this.small = demo ? 0.6 : 1;         // big words shrink in the attract footage
    if (s.phase !== 'intro') this._drawDrill(s, cursor);
    this._drawFx(dt, demo);
    if (s.phase === 'intro') this._drawIntro(s, demo);
    else if (s.phase === 'count') this._drawCount(s);
    else if (s.phase === 'drill' && s.phaseT < 0.25) this._big('GO!', W / 2, H * 0.55, 420, AMBER, 1 - s.phaseT / 0.25);

    if (demo) {                          // push the footage back so the title and button read first
      ctx.fillStyle = 'rgba(4,9,26,0.25)';
      ctx.fillRect(-W, -H, W * 3, H * 3);
    } else {
      this._stageSpace(ctx);
      this._drawHud(s, dt);
    }
    if (cursor && s.phase !== 'intro') this._drawCrosshair(cursor.x, cursor.y);
    else if (cursor && !demo) this._drawCrosshair(cursor.x, cursor.y, 0.5);
  }

  _drawMotes(dt) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(155,228,255,0.2)';
    for (const m of this.motes) {
      m.y -= m.v * dt;
      if (m.y < -10) m.y = H + 10;
      ctx.fillRect(m.x, m.y, m.r, m.r);
    }
  }

  _drawDrill(s, cursor) {
    if (s.kind === 'flick') this._drawFlick(s.drill);
    else if (s.kind === 'smoke') this._drawSmoke(s);
    else this._drawHold(s.drill, cursor);
  }

  _glow(name, x, y, size, alpha = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.sprites[name], x - size / 2, y - size / 2, size, size);
    ctx.restore();
  }

  _type(text, x, y, size, color, alpha = 1, align = 'center') {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `italic 700 ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(6, size * 0.12);
    ctx.strokeStyle = 'rgba(3,7,20,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  _big(text, x, y, size, color, fade) {
    this._type(text, x, y, size * this.small * (1.25 - 0.25 * fade), color, clamp01(fade));
  }

  // ---------- figure seen from above: feet, shoulders, arms, head, facing ----------
  _figure(x, y, angle, scale, { team = 'orange', walk = null, alpha = 1, glow = 1 } = {}) {
    const ctx = this.ctx;
    const o = team === 'orange';
    const main = o ? ORANGE : SKY, light = o ? AMBER : ICE, dark = o ? '#8A3305' : '#04507A', mid = o ? '#C9520B' : '#0784B8';
    if (glow) this._glow(o ? 'orange' : 'sky', x, y, 250 * scale, 0.75 * alpha * glow);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const step = walk === null ? 0 : Math.sin(walk);
    ctx.fillStyle = dark;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(step * side * 17, side * 12, 13, 7, 0, 0, TAU);
      ctx.fill();
    }
    ctx.rotate(step * 0.12);
    ctx.strokeStyle = mid;               // arms, meeting in front
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(2, -23); ctx.lineTo(24, -17); ctx.lineTo(35, -3);
    ctx.moveTo(2, 23); ctx.lineTo(22, 15); ctx.lineTo(31, 4);
    ctx.stroke();
    ctx.strokeStyle = '#0B1024';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(50, 0);
    ctx.stroke();
    ctx.fillStyle = main;                // shoulders
    ctx.strokeStyle = light;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 31, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = dark;                // back plate
    ctx.beginPath();
    ctx.ellipse(-9, 0, 6, 15, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = light;               // head
    ctx.beginPath();
    ctx.arc(4, 0, 13.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = WHITE;               // visor shows where it looks
    ctx.beginPath();
    ctx.arc(4, 0, 13.5, -0.75, 0.75);
    ctx.arc(1, 0, 8, 0.75, -0.75, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- drill 1 ----------
  _drawFlick(d) {
    const g = d.target;
    if (!g) return;
    const ctx = this.ctx;
    const age = d.t - g.born;
    const r = g.r * (age < 0.08 ? 0.5 + 0.5 * (age / 0.08) : 1);
    const left = clamp01(1 - age / g.life);
    this._glow('orange', g.x, g.y, r * 6, 0.9);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.fillStyle = 'rgba(255,122,26,0.22)';
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.5, 0, TAU);      // the outer edge of the ring is the real hit radius
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, TAU);     // headshot zone
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,195,122,0.8)'; // time left
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- drill 2 ----------
  _puffs(read) {
    if (this.smoke && this.smoke.read === read) return this.smoke;
    const { a, b, seed } = read.smoke;
    const rng = createRng(seed);
    const n = clamp(Math.round((a * b) / 2700), 34, 64);
    const puffs = [];
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt((i + 0.5) / n);
      const th = i * 2.39996 + rng.range(-0.2, 0.2);
      puffs.push({
        u: Math.cos(th) * d * a * 0.88, v: Math.sin(th) * d * b * 0.84,
        size: rng.range(290, 390) * (1.1 - 0.3 * d), rot: rng.range(0, TAU), spin: rng.range(-0.25, 0.25),
        orbit: rng.range(8, 24), phase: rng.range(0, TAU), speed: rng.range(0.5, 1.1), img: rng.int(0, 2), d,
      });
    }
    puffs.sort((p, q) => q.d - p.d);     // the rim goes down first, the bright core on top
    this.smoke = { read, puffs, born: this.clock };
    return this.smoke;
  }

  _drawCloud(read, burst, from) {
    const ctx = this.ctx;
    const { smoke } = read;
    const cloud = this._puffs(read);
    const c = Math.cos(smoke.rot), s = Math.sin(smoke.rot);
    const grow = 0.6 + 0.4 * easeOut((this.clock - cloud.born) / 0.35);
    const fade = burst === null ? clamp01((this.clock - cloud.born) / 0.2) : 1 - easeOut(burst / 0.55);
    if (fade <= 0.01) return;
    const push = burst === null ? 0 : easeOut(burst / 0.55);
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < cloud.puffs.length; i++) {
        const p = cloud.puffs[i];
        if (layer === 0 && i % 2) continue; // a darker, larger bed under the bright puffs
        const o = this.clock * p.speed + p.phase;
        let x = smoke.x + p.u * grow * c - p.v * grow * s + Math.cos(o) * p.orbit;
        let y = smoke.y + p.u * grow * s + p.v * grow * c + Math.sin(o) * p.orbit;
        if (push) {
          const dx = x - from.x, dy = y - from.y;
          const m = Math.hypot(dx, dy) || 1;
          x += (dx / m) * push * (150 + 14000 / (m + 60));
          y += (dy / m) * push * (150 + 14000 / (m + 60));
        }
        const size = p.size * (layer ? 1 : 1.15) * (1 + push * 0.5);
        ctx.save();
        ctx.globalAlpha = fade * (layer ? 0.8 : 1);
        ctx.translate(x, y);
        ctx.rotate(p.rot + this.clock * p.spin);
        ctx.drawImage(layer ? this.sprites.puffs[p.img] : this.sprites.base, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawSmoke(s) {
    const d = s.drill;
    const ctx = this.ctx;
    const r = d.read;
    const o = d.outcome;
    const revealed = d.revealAt !== null;
    const burst = revealed ? d.rt - d.revealAt : null;
    const e = d.enemy();

    // footprints: one every 0.11 s, so they bunch up when it brakes
    const now = Math.min(d.rt, WATCH);
    for (let t = 0.04, i = 0; t < now; t += 0.11, i++) {
      const p = enemyAt(r, t);
      const a = 0.75 * (1 - (d.rt - t) / 1.9);
      if (a <= 0) continue;
      const side = i % 2 ? 13 : -13;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = ORANGE;
      ctx.translate(p.x - Math.sin(p.angle) * side, p.y + Math.cos(p.angle) * side);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 6.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    const walk = e.moving && !revealed && s.phase === 'drill' ? d.rt * 16 : null;
    const covered = d.rt > WATCH ? clamp01(1 - (1 - smokeDepth(r.smoke, e.x, e.y)) * (r.smoke.a / 55)) : 1;
    if (!revealed && covered > 0) this._figure(e.x, e.y, e.angle, 1.35, { walk, alpha: covered });
    this._drawCloud(r, burst, e);
    if (!revealed && r.ghost && d.rt > WATCH) this._figure(e.x, e.y, e.angle, 1.35, { walk, alpha: r.ghost * (1 - covered) });

    if (revealed) {
      if (o.x !== null) {
        ctx.save();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 6;
        ctx.setLineDash([18, 12]);
        const k = easeOut(burst / 0.18);
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + (e.x - o.x) * k, o.y + (e.y - o.y) * k);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(o.x - 17, o.y - 17); ctx.lineTo(o.x + 17, o.y + 17);
        ctx.moveTo(o.x + 17, o.y - 17); ctx.lineTo(o.x - 17, o.y + 17);
        ctx.stroke();
        ctx.restore();
      }
      this._figure(e.x, e.y, e.angle, 1.35 * (0.7 + 0.3 * pop(burst / 0.2)), {});
    }

    if (d.phase === 'count') {
      const t = (d.rt - T_COUNT) / BEAT;
      const u = t - Math.floor(t);
      const n = 3 - Math.floor(t);
      if (n >= 1 && !d.early) this._type(String(n), W / 2, H * 0.55, 470 * this.small * (1.2 - 0.2 * easeOut(u * 3)), WHITE, 0.95 - 0.55 * u);
    } else if (d.phase === 'now') {
      const u = d.rt - T_NOW;
      ctx.save();
      ctx.strokeStyle = ORANGE;
      ctx.globalAlpha = clamp01(1 - u / 0.7);
      ctx.lineWidth = 26;
      ctx.strokeRect(0, TOP_BAR, W, H - TOP_BAR);
      ctx.restore();
      this._type('SHOOT!', W / 2, this.small < 1 ? 520 : 270, 220 * this.small * (0.75 + 0.25 * pop(u / 0.12)), ORANGE);
    }
  }

  // ---------- drill 3 ----------
  _drawHold(d, cursor) {
    const ctx = this.ctx;
    const e = d.event;
    const st = e ? d.state[d.cur] : null;
    const aimY = cursor ? clamp(cursor.y, TOP_BAR + 120, H - 100) : H * 0.55;
    this.agentY += (aimY - this.agentY) * 0.25;

    // held angle: a faint light cone from our agent to the corner
    ctx.save();
    const cone = ctx.createLinearGradient(HOLD_AGENT_X, 0, WALL_X, 0);
    cone.addColorStop(0, 'rgba(0,174,239,0.20)');
    cone.addColorStop(1, 'rgba(0,174,239,0.03)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(HOLD_AGENT_X, this.agentY);
    ctx.lineTo(WALL_X, this.agentY - 190);
    ctx.lineTo(WALL_X, this.agentY + 190);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(155,228,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(HOLD_AGENT_X + 90, this.agentY);
    ctx.lineTo(cursor ? cursor.x : WALL_X, cursor ? cursor.y : this.agentY);
    ctx.stroke();
    ctx.restore();

    const y = this.holdY;
    if (e && d.t < e.over + 0.15) {
      // the shadow is the same for real peeks and fakes: that is the trap
      let sh = easeOut((d.t - e.start) / Math.max(0.2, e.tell * 0.8));
      if (e.kind === 'flicker') sh *= 0.55 + 0.45 * Math.sign(Math.sin((d.t - e.start) * 34));
      if (d.t > e.end) sh *= clamp01(1 - (d.t - e.end) / Math.max(0.12, e.fade));
      if (st.hit) sh = 0;
      if (sh > 0) {
        ctx.save();
        ctx.globalAlpha = sh;
        const g = ctx.createRadialGradient(WALL_X, y, 10, WALL_X, y, 210);
        g.addColorStop(0, 'rgba(255,122,26,0.62)');
        g.addColorStop(0.5, 'rgba(150,55,8,0.42)');
        g.addColorStop(1, 'rgba(80,25,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(WALL_X, y, 210 * (0.6 + 0.4 * sh), 120, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      if (e.up && d.t >= e.peek && !st.hit) {
        const out = easeOut((d.t - e.peek) / 0.07) * (1 - easeOut((d.t - e.end) / 0.1));
        const reach = e.kind === 'jiggle' ? 0.5 : 1;
        if (out > 0) this._figure(WALL_X + 130 - 220 * out * reach, y, Math.PI, 2.5, { glow: e.kind === 'jiggle' ? 0.5 : 1 });
      }
    }

    // the wall, drawn over anything still hiding behind it
    const right = W + 960;
    const wall = ctx.createLinearGradient(WALL_X, 0, W, 0);
    wall.addColorStop(0, '#16305F');
    wall.addColorStop(0.12, '#0E2148');
    wall.addColorStop(1, '#081430');
    ctx.fillStyle = wall;
    ctx.fillRect(WALL_X, -960, right - WALL_X, H + 1920);
    ctx.save();                          // hatching
    ctx.beginPath();
    ctx.rect(WALL_X + 40, TOP_BAR + 40, W - WALL_X - 80, H - TOP_BAR - 80);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,174,239,0.07)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    for (let x = WALL_X; x < W + 520; x += 100) { ctx.moveTo(x, TOP_BAR); ctx.lineTo(x - 490, H); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,174,239,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(WALL_X + 40, TOP_BAR + 40, W - WALL_X - 80, H - TOP_BAR - 80);
    ctx.fillStyle = 'rgba(0,174,239,0.22)';
    ctx.fillRect(WALL_X - 12, -960, 36, H + 1920);
    ctx.fillStyle = ICE;
    ctx.fillRect(WALL_X, -960, 7, H + 1920);

    this._figure(HOLD_AGENT_X, this.agentY, cursor ? Math.atan2(cursor.y - this.agentY, Math.max(60, cursor.x - HOLD_AGENT_X)) : 0, 1.9, { team: 'sky' });
  }

  // ---------- intro card, countdown, HUD ----------
  _drawIntro(s, demo) {
    const ctx = this.ctx;
    const info = DRILL_INFO[s.kind];
    const t = s.phaseT;
    const inn = this.reduced ? 1 : easeOut(t / 0.22);
    const out = this.reduced ? 0 : clamp01((t - (INTRO_TIME - 0.12)) / 0.12);
    ctx.save();
    if (demo) { ctx.translate(W / 2, H * 0.51); ctx.scale(0.55, 0.55); ctx.translate(-W / 2, -H * 0.55); }
    ctx.globalAlpha = 1 - out;
    ctx.fillStyle = 'rgba(0,120,190,0.28)';   // slanted band behind the word
    ctx.beginPath();
    const x0 = -900 + 900 * inn;
    ctx.moveTo(x0 - 60, 560); ctx.lineTo(x0 + W + 160, 500); ctx.lineTo(x0 + W + 60, 740); ctx.lineTo(x0 - 160, 800);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (demo) { ctx.translate(W / 2, H * 0.51); ctx.scale(0.55, 0.55); ctx.translate(-W / 2, -H * 0.55); }
    const slide = (1 - inn) * 500 - out * 300;
    this._icon(s.kind, W / 2, 330, pop(t / 0.3), 1 - out);
    this._type(info.name, W / 2 + slide, 645, info.name.length > 6 ? 200 : 290, WHITE, inn * (1 - out));
    this._type(info.hint, W / 2 - slide, 850, 96, AMBER, inn * (1 - out));
    ctx.restore();
  }

  _icon(kind, x, y, k, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.globalAlpha = alpha;
    if (kind === 'flick') {
      this._glow('orange', 0, 0, 560, 0.8 * alpha);
      ctx.strokeStyle = ORANGE;
      ctx.lineWidth = 18;
      ctx.beginPath(); ctx.arc(0, 0, 105, 0, TAU); ctx.stroke();
      ctx.fillStyle = WHITE;
      ctx.beginPath(); ctx.arc(0, 0, 38, 0, TAU); ctx.fill();
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 14;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(dx * 78, dy * 78); ctx.lineTo(dx * 155, dy * 155); }
      ctx.stroke();
    } else if (kind === 'smoke') {
      for (const [dx, dy, r] of [[-90, 30, 260], [90, 35, 270], [0, -35, 320], [10, 50, 280]]) ctx.drawImage(this.sprites.puffs[2], dx - r / 2, dy - r / 2, r, r);
      this._figure(0, 5, 0, 2.1, { alpha: 0.55 * alpha, glow: 0.8 });
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 12;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(dx * 95, 5 + dy * 95); ctx.lineTo(dx * 150, 5 + dy * 150); }
      ctx.stroke();
    } else {
      this._figure(-55, 0, Math.PI, 2.9, { alpha });
      ctx.fillStyle = '#16305F';
      ctx.fillRect(10, -150, 170, 300);
      ctx.fillStyle = ICE;
      ctx.fillRect(10, -150, 9, 300);
    }
    ctx.restore();
  }

  _drawCount(s) {
    const len = COUNT_TIME / COUNT_BEATS;
    const i = Math.min(COUNT_BEATS - 1, Math.floor(s.phaseT / len));
    const u = (s.phaseT - i * len) / len;
    this._big(['3', '2', '1', 'GO!'][i], W / 2, H * 0.55, 420, i === 3 ? AMBER : WHITE, 1 - 0.45 * u);
  }

  _drawHud(s, dt) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,9,26,0.97)';
    ctx.fillRect(-960, -960, W + 1920, 960 + TOP_BAR - 12);
    this._type(DRILL_INFO[s.kind].name, 48, 45, 60, WHITE, 1, 'left');
    this.shownPoints += (s.totalPoints - this.shownPoints) * Math.min(1, dt * 14);
    if (Math.abs(s.totalPoints - this.shownPoints) < 1) this.shownPoints = s.totalPoints;
    this._type(Math.round(this.shownPoints).toLocaleString('en-US'), W - 48, 45, 68, AMBER, 1, 'right');
    for (let i = 0; i < DRILLS.length; i++) {
      ctx.fillStyle = i < s.drillIndex ? ICE : i === s.drillIndex ? SKY : 'rgba(155,228,255,0.18)';
      ctx.beginPath();
      const x = W / 2 - 105 + i * 75;
      ctx.moveTo(x + 9, 32); ctx.lineTo(x + 69, 32); ctx.lineTo(x + 60, 56); ctx.lineTo(x, 56);
      ctx.closePath();
      ctx.fill();
    }
    const left = s.phase === 'drill' ? 1 - s.drill.progress : s.phase === 'outro' ? 0 : 1;
    ctx.fillStyle = 'rgba(155,228,255,0.12)';
    ctx.fillRect(0, TOP_BAR - 12, W, 12);
    ctx.fillStyle = left < 0.2 ? ORANGE : SKY;
    ctx.fillRect(0, TOP_BAR - 12, W * left, 12);
  }

  _drawCrosshair(x, y, alpha = 1) {
    const ctx = this.ctx;
    const gap = 13 + this.kick * 16;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.lineCap = 'butt';
    for (const [color, w, pad] of [['rgba(3,7,20,0.9)', 11, 3], [WHITE, 5, 0]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(dx * (gap - pad), dy * (gap - pad));
        ctx.lineTo(dx * (gap + 20 + pad), dy * (gap + 20 + pad));
      }
      ctx.stroke();
      ctx.fillStyle = pad ? color : SKY;
      ctx.beginPath();
      ctx.arc(0, 0, pad ? 7 : 4.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawFx(dt, demo) {
    const ctx = this.ctx;
    let n = 0;
    for (const f of this.fx) {
      if (f.delay > 0) f.delay -= dt; else f.t += dt;
      if (f.t >= f.life) continue;
      this.fx[n++] = f;
      if (f.delay > 0) continue;
      const u = f.t / f.life;
      ctx.save();
      if (f.type === 'spark') {
        f.vx *= 1 - 4 * dt; f.vy *= 1 - 4 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.w;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - f.vx * 0.035, f.y - f.vy * 0.035);
        ctx.stroke();
      } else if (f.type === 'ring') {
        ctx.globalAlpha = 1 - u;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = Math.max(1, f.w * (1 - u));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * easeOut(u), 0, TAU);
        ctx.stroke();
      } else if (f.type === 'glow') {
        ctx.restore();
        this._glow(f.sprite, f.x, f.y, f.size, 1 - u);
        continue;
      } else if (f.type === 'tracer') {
        const c = Math.cos(f.a), s = Math.sin(f.a);
        const tail = f.len * (1 - u);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (const [w, color] of [[16, 'rgba(0,174,239,0.35)'], [5, 'rgba(220,245,255,0.95)']]) {
          ctx.lineWidth = w;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(f.x - c * tail, f.y - s * tail);
          ctx.lineTo(f.x - c * tail * 0.15, f.y - s * tail * 0.15);
          ctx.stroke();
        }
      } else if (f.type === 'flash') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 1 - u;
        ctx.translate(f.x, f.y);
        ctx.drawImage(this.sprites.white, -80, -80, 160, 160);
        ctx.rotate(f.rot);
        ctx.fillStyle = '#FFF3D6';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 13 : 62 * (1 - u * 0.5);
          ctx.lineTo(Math.cos((i / 10) * TAU) * r, Math.sin((i / 10) * TAU) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.restore();
        if (demo && f.y < 480) continue; // the attract title lives up there
        this._type(f.text, f.x, f.y - 46 * easeOut(u), f.size * (0.6 + 0.4 * pop(f.t / 0.14)), f.color, clamp01((1 - u) * 2.5));
        continue;
      }
      ctx.restore();
    }
    this.fx.length = n;
  }
}
