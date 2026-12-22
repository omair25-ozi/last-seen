// Canvas renderer. Reads game state, never changes it. Everything is drawn in stage pixels (1920 x 1080)
// through one transform. The art itself lives in art.js; this file does scenes, effects and the HUD.
import { W, H, TOP_BAR, DRILLS, DRILL_INFO, INTRO_TIME, TURN_TIME, COUNT_TIME, COUNT_BEATS, OUTRO_TIME, WIPE_TIME } from './config.js';
import { enemyAt, smokeDepth } from './smoke.js';
import { createRng } from './rng.js';
import {
  FONT, SKY, ICE, ORANGE, AMBER, RED, WHITE, TAU, WALL_X, clamp, clamp01, easeOut, pop,
  makeSprites, paintArena, paintWall, paintWord, drawFigure, drawBug, drawHand,
} from './art.js';
import { skinName, skinContext, skinCanvases } from './skin.js';

export const MAX_FX = 240;
const SHAKE_PX = 6;
const SHAKE_T = 0.12;
const HIT_STOP = 0.06;
const SLOW_MO = 0.25;                    // a BULLSEYE plays at half speed for this long
const HOLD_AGENT_X = 250;
const BLOOM = 0.55;
const CLOUD = { x: -200, y: -150, w: W + 400, h: H + 300, k: 0.5 }; // smoke is soft, so half size looks the same and costs a quarter

export class Renderer {
  constructor({ canvas, ctx, makeCanvas }) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.makeCanvas = makeCanvas = skinCanvases(makeCanvas);
    this.w = W;
    this.h = H;
    this.dpr = 1;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.reduced = false;
    this.pointer = null;                 // stage-space mouse position
    this.fx = [];
    this.stop = 0;                       // hit-stop left
    this.slow = 0;                       // slow motion left
    this.shake = 0;
    this.kick = 0;
    this.flash = 0;                      // HEADSHOT edge flash
    this.clock = 0;                      // visual time; pauses during hit-stop
    this.burst = 0;                      // visual time since the smoke burst
    this.shownPoints = 0;
    this.small = 1;                      // big words shrink in the attract footage
    this.smoke = null;                   // puffs of the current read
    this.holdY = H * 0.55;               // where the next peek appears
    this.agentY = H * 0.55;
    const dust = createRng('motes');
    this.motes = Array.from({ length: 26 }, () => ({ x: dust.range(0, W), y: dust.range(0, H), v: dust.range(8, 30), r: dust.range(1.5, 3.5) }));
    this.layer = makeCanvas();
    this.wall = makeCanvas();
    this.bloom = [[480, 270], [240, 135], [120, 68], [240, 135]].map(([bw, bh]) => {
      const c = makeCanvas();
      c.width = bw;
      c.height = bh;
      return { c, g: c.getContext('2d'), w: bw, h: bh };
    });
    this.cloud = makeCanvas();
    this.cloud.width = CLOUD.w * CLOUD.k;
    this.cloud.height = CLOUD.h * CLOUD.k;
    this.cloudCtx = this.cloud.getContext('2d');
    this.sprites = makeSprites(makeCanvas);
    this.words = new Map();
  }

  resize(w, h, dpr = 1) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = Math.min(dpr, Math.max(1, 2560 / this.w)); // past this, extra pixels cost speed and show nothing
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.scale = Math.min(this.w / W, this.h / H);
    this.ox = (this.w - W * this.scale) / 2;
    this.oy = (this.h - H * this.scale) / 2;
    for (const [c, paint] of [[this.layer, paintArena], [this.wall, paintWall]]) {
      c.width = this.canvas.width;
      c.height = this.canvas.height;
      const g = c.getContext('2d');
      this._stageSpace(g);
      paint(g);
    }
  }

  // After a change of skin: paint everything that was painted in advance again.
  repaint() {
    skinContext(this.ctx);
    this.sprites = makeSprites(this.makeCanvas);
    this.words.clear();
    this.resize(this.w, this.h, this.dpr);
  }

  // CSS pixels relative to the canvas -> stage pixels
  toStage(x, y) {
    return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale };
  }

  _stageSpace(ctx, sx = 0, sy = 0) {
    const k = this.scale * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.ox + sx * this.scale) * this.dpr, (this.oy + sy * this.scale) * this.dpr);
  }

  // Copies a full-size layer without scaling it, whatever the current transform (shake) is.
  _copyLayer(c) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, this.sx * this.scale * this.dpr, this.sy * this.scale * this.dpr);
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  }

  // ---------- effects, driven by session events ----------
  attach(session) {
    this.fx.length = 0;
    this.stop = this.slow = this.shake = this.kick = this.flash = this.burst = this.shownPoints = 0;
    this.smoke = null;
    const on = {
      shot: (s, demo) => this._onShot(s, demo),
      expired: ({ target }) => {
        this._add({ type: 'fade', x: target.x, y: target.y, r: target.r, life: 0.22 });
        this._add({ type: 'puff', x: target.x, y: target.y, size: target.r * 3.4, life: 0.4 });
      },
      ripple: ({ x, y }) => { for (let i = 0; i < 3; i++) this._ring(x, y, 12, 130, AMBER, 0.7, 8, i * 0.14); },
      reveal: (o, demo) => this._onReveal(o, demo),
      tell: ({ event }, demo) => {
        this.holdY = clamp(demo || !this.pointer ? H * 0.55 : this.pointer.y, TOP_BAR + 180, H - 160);
        if (event.steps) for (let i = 0; i < 2; i++) this._ring(WALL_X, this.holdY, 10, 110, AMBER, 0.55, 7, i * 0.17);
      },
      missed: () => this._text('MISSED', WALL_X - 170, this.holdY - 130, 84, RED),
    };
    for (const type of Object.keys(on)) session.events.on(type, (p) => on[type](p, false));
    session.events.on('demo', ({ type, payload }) => { if (on[type]) on[type](payload, true); });
    session.events.on('phase', () => { this.smoke = null; });
  }

  _add(f) {
    if (this.fx.length >= MAX_FX) this.fx.shift();
    this.fx.push({ t: 0, delay: 0, ...f });
  }

  _ring(x, y, r0, r1, color, life, w, delay = 0) { this._add({ type: 'ring', x, y, r0, r1, color, life, w, delay }); }

  _text(text, x, y, size, color, life = 0.85) {
    const half = Math.max(120, text.length * size * 0.33); // keep the whole word on the field
    this._add({ type: 'text', text, x: clamp(x, half, W - half), y: clamp(y, TOP_BAR + 90, H - 70), size, color, life });
  }

  _sparks(x, y, n, colors, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = (180 + Math.random() * 720) * power;
      this._add({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: colors[i % colors.length], life: 0.25 + Math.random() * 0.4, w: 3 + Math.random() * 4 });
    }
  }

  // A ring target breaks into pieces of itself.
  _shatter(x, y, r) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.3;
      const v = 160 + Math.random() * 420;
      this._add({
        type: 'shard', x: x + Math.cos(a) * r * 0.75, y: y + Math.sin(a) * r * 0.75, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        rot: a, spin: (Math.random() - 0.5) * 16, size: r * (0.3 + Math.random() * 0.3), color: i % 3 ? ORANGE : AMBER, life: 0.45 + Math.random() * 0.25,
      });
    }
  }

  _impact(x, y, big) {
    if (!this.reduced) this.shake = SHAKE_T;
    this.stop = HIT_STOP;
    this._sparks(x, y, big ? 30 : 16, [ORANGE, AMBER, WHITE], big ? 1.25 : 1);
    this._ring(x, y, 16, big ? 230 : 140, big ? WHITE : ORANGE, 0.38, big ? 16 : 10);
    if (big) { this._ring(x, y, 10, 330, ORANGE, 0.5, 6, 0.05); this.flash = 1; }
    this._add({ type: 'glow', x, y, size: big ? 620 : 360, sprite: 'orange', life: 0.28 });
    if (big) this._add({ type: 'glow', x, y, size: 420, sprite: 'white', life: 0.14 });
  }

  _onShot(s, demo) {
    this.kick = 1;
    const hold = s.drill === 'hold';
    const from = hold ? { x: HOLD_AGENT_X + 110, y: this.agentY } : { x: W / 2, y: H + 120 };
    this._add({ type: 'tracer', x: s.x, y: s.y, a: Math.atan2(s.y - from.y, s.x - from.x), len: Math.min(460, Math.hypot(s.x - from.x, s.y - from.y)), life: 0.12 });
    this._add({ type: 'flash', x: s.x, y: s.y, rot: Math.random() * TAU, life: 0.09 });
    if (hold) this._add({ type: 'flash', x: from.x + 30, y: from.y, rot: Math.random() * TAU, life: 0.08 });
    if (s.drill === 'smoke') {
      if (s.kind === 'early') this._text('TOO EARLY', W / 2, 300, 150, RED, 1.1);
      return;                            // the reveal shows the rest
    }
    if (s.kind === 'hit') {
      const x = hold ? WALL_X - 90 : s.tx, y = hold ? this.holdY : s.ty;
      const big = s.label === 'HEADSHOT';
      this._impact(x, y, big);
      if (!hold) this._shatter(x, y, s.r);
      const side = y > TOP_BAR + 230 ? -1 : 1; // below the target when it is close to the top
      if (!demo) this._text(`+${s.points}`, x, y + side * 65, 64, WHITE);
      if (s.label) this._text(s.label, x, y + side * 145, big ? 96 : 110, AMBER, demo ? 1.1 : 0.85);
    } else if (hold) {
      this._text(s.label, s.x, s.y - 90, s.kind === 'bait' ? 130 : 84, RED, 1);
      if (s.points) this._text(String(s.points), s.x, s.y + 60, 60, RED, 1);
      if (s.kind === 'bait' && !this.reduced) this.shake = SHAKE_T * 0.6;
    } else {
      this._ring(s.x, s.y, 6, 40, '#8FA3C8', 0.22, 4);
      this._text('MISS', s.x, s.y - 50, 48, '#9FB2D4', 0.45);
    }
  }

  _onReveal(o, demo) {
    this.burst = 0;
    this._ring(o.tx, o.ty, 30, 620, '#CFE4FF', 0.6, 22);  // the shockwave that blows the smoke away
    if (o.kind === 'late') this._text('TOO LATE', W / 2, 300, 150, RED, 1);
    if (o.kind === 'late' || o.kind === 'early') return;
    const best = o.label === 'BULLSEYE';
    if (o.kind === 'hit') this._impact(o.tx, o.ty, best);
    if (best && !this.reduced) this.slow = SLOW_MO;
    const side = o.ty > 420 ? -1 : 1;
    this._text(o.label, o.tx, o.ty + side * 155, best ? 140 : 104, best ? AMBER : o.label === 'CLOSE' ? ICE : '#C2CFE8', 0.9);
    if (!demo) this._text(`+${o.points}`, o.tx, o.ty + side * 255, 72, WHITE, 0.9);
  }

  // ---------- frame ----------
  draw(app, dt) {
    const ctx = this.ctx;
    this.shake = Math.max(0, this.shake - dt);
    this.kick = Math.max(0, this.kick - dt * 7);
    this.flash = Math.max(0, this.flash - dt * 6);
    if (this.stop > 0) { this.stop -= dt; dt = 0; }
    if (this.slow > 0) { this.slow -= dt; dt *= 0.5; }
    this.clock += dt;
    this.burst += dt;

    const k = (this.shake / SHAKE_T) * SHAKE_PX;
    this.sx = k ? (Math.random() * 2 - 1) * k * 0.7 : 0;
    this.sy = k ? (Math.random() * 2 - 1) * k * 0.7 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.layer, 0, 0);
    this._stageSpace(ctx, this.sx, this.sy);
    this._drawLight(dt);

    const demo = app.mode === 'attract';
    const s = demo ? app.demo : app.session;
    if (app.mode === 'card' || !s) return;
    const ghost = s.phase === 'demo' ? s.demo : null;
    const cursor = demo ? app.demoBot.cursor : ghost ? ghost.cursor : this.pointer;
    if (demo) this.pointer = { ...cursor };
    this.small = demo ? 0.6 : 1;
    if (s.phase !== 'intro') this._drawDrill(s, ghost ? ghost.drill : s.drill, cursor);
    this._drawFx(dt, demo);
    this._bloom();
    this._stageSpace(ctx, this.sx, this.sy);
    if (s.phase === 'intro') this._drawIntro(s, demo);
    else if (ghost) this._drawGhost(ghost);
    else if (s.phase === 'turn') this._drawTurn(s);
    else if (s.phase === 'count') this._drawCount(s);
    else if (s.phase === 'drill' && s.phaseT < 0.25) this._word('GO!', W / 2, H * 0.55, 400, AMBER, 1 - s.phaseT / 0.25);

    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = this.flash * 0.7;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 40;
      ctx.strokeRect(-20, TOP_BAR - 30, W + 40, H - TOP_BAR + 50);
      ctx.restore();
    }
    this._drawWipe(s);
    if (demo) {                          // push the footage back so the title and buttons read first
      ctx.fillStyle = 'rgba(4,9,26,0.3)';
      ctx.fillRect(-W, -H, W * 3, H * 3);
    } else {
      this._stageSpace(ctx);
      this._drawHud(s, dt);
    }
    if (ghost || (demo && s.phase === 'intro')) return;
    if (cursor) this._drawCrosshair(cursor.x, cursor.y, s.phase === 'intro' ? 0.5 : 1);
  }

  // Slow light sweeps over the floor, and a little dust in them.
  _drawLight(dt) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 2; i++) {
      const u = (this.clock * 0.045 + i * 0.5) % 1;
      const x = -500 + u * (W + 1000);
      ctx.save();
      ctx.translate(x, H * (i ? 0.7 : 0.35));
      ctx.rotate(0.45);
      ctx.drawImage(this.sprites.beam, -260, -900, 520, 1800);
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(155,228,255,0.2)';
    for (const m of this.motes) {
      m.y -= m.v * dt;
      if (m.y < -10) m.y = H + 10;
      ctx.fillRect(m.x, m.y, m.r, m.r);
    }
  }

  // Cheap bloom: shrink the frame, square it so only bright things survive, add it back blurred.
  _bloom() {
    const ctx = this.ctx;
    const [a, b, c, mix] = this.bloom;
    a.g.globalCompositeOperation = 'copy';
    a.g.drawImage(this.canvas, 0, 0, a.w, a.h);
    b.g.globalCompositeOperation = 'copy';
    b.g.drawImage(a.c, 0, 0, b.w, b.h);
    b.g.globalCompositeOperation = 'multiply';
    b.g.drawImage(a.c, 0, 0, b.w, b.h);
    c.g.globalCompositeOperation = 'copy';
    c.g.drawImage(b.c, 0, 0, c.w, c.h);
    mix.g.globalCompositeOperation = 'copy'; // tight and wide glow are joined here, so only one big copy is needed
    mix.g.globalAlpha = 0.45;
    mix.g.drawImage(b.c, 0, 0, mix.w, mix.h);
    mix.g.globalCompositeOperation = 'lighter';
    mix.g.globalAlpha = 1;
    mix.g.drawImage(c.c, 0, 0, mix.w, mix.h);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = BLOOM;
    ctx.drawImage(mix.c, 0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  _drawDrill(s, drill, cursor) {
    if (s.kind === 'flick') this._drawFlick(drill);
    else if (s.kind === 'smoke') this._drawSmoke(drill, s.phase === 'drill' || s.phase === 'demo', s.phase === 'demo');
    else this._drawHold(drill, cursor);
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

  // Extruded 3D word from the sprite cache (a small fixed set of words, so the cache cannot grow).
  _word(text, x, y, size, color, alpha = 1) {
    const key = text + color;
    if (!this.words.has(key)) this.words.set(key, paintWord(this.makeCanvas, text, color));
    const { canvas, px } = this.words.get(key);
    const k = (size * this.small) / px;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = clamp01(alpha);
    ctx.drawImage(canvas, x - (canvas.width * k) / 2, y - (canvas.height * k) / 2, canvas.width * k, canvas.height * k);
    ctx.restore();
  }

  // A countdown number: punches in with a bounce and a ring pulse. u = 0..1 through its beat.
  _number(text, u, len, color = WHITE, fade = 0.5, y = H * 0.55, k = 1) {
    const ctx = this.ctx;
    const t = u * len;
    ctx.save();
    ctx.globalAlpha = clamp01(1 - u * 1.4) * 0.8;
    ctx.strokeStyle = color === WHITE ? SKY : ORANGE;
    ctx.lineWidth = 16 * (1 - u);
    ctx.beginPath();
    ctx.arc(W / 2, y, (200 + 230 * easeOut(u)) * this.small * k, 0, TAU);
    ctx.stroke();
    ctx.restore();
    this._word(text, W / 2, y, 440 * k * (this.reduced ? 1 : 1.7 - 0.7 * pop(t / 0.16)), color, clamp01(t / 0.05) * (1 - fade * u));
  }

  _figure(x, y, angle, scale, opts) {
    const draw = skinName() === 'debug' && !(opts && opts.team === 'sky') ? drawBug : drawFigure;
    draw(this.ctx, this.sprites, x, y, angle, scale, opts);
  }

  // ---------- drill 1 ----------
  _target(x, y, r, left) {
    const ctx = this.ctx;
    this._glow('orange', x, y, r * 6.4, 0.9);
    ctx.save();
    ctx.translate(x, y);
    const disc = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
    disc.addColorStop(0, 'rgba(255,190,110,0.75)');
    disc.addColorStop(0.55, 'rgba(210,80,10,0.45)');
    disc.addColorStop(1, 'rgba(255,122,26,0.3)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = ORANGE;            // the outer edge of this ring is the real hit radius
    ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,215,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.95, -2.7, -0.9); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,195,122,0.85)';
    ctx.lineWidth = r * 0.07;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {        // inner ring turns
      const a = this.clock * 2.4 + (i * TAU) / 3;
      ctx.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      ctx.arc(0, 0, r * 0.62, a, a + 1.4);
    }
    ctx.stroke();
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.35);
    core.addColorStop(0, WHITE);
    core.addColorStop(0.7, '#FFF1DC');
    core.addColorStop(1, '#FFC98A');
    ctx.fillStyle = core;                // headshot zone
    ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, TAU); ctx.fill();
    if (skinName() === 'debug') drawBug(ctx, this.sprites, 0, 0, -Math.PI / 2, r / 48, { walk: this.clock * 14, glow: 0, shadow: false });
    if (left > 0) {                      // time left
      ctx.strokeStyle = 'rgba(255,195,122,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, r + 13, -Math.PI / 2, -Math.PI / 2 + TAU * left); ctx.stroke();
    }
    ctx.restore();
  }

  _drawFlick(d) {
    const g = d.target;
    if (!g) return;
    const age = d.t - g.born;
    if (age < 0.2) {                     // spawn pop
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = 1 - age / 0.2;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r * (1 + 1.3 * easeOut(age / 0.2)), 0, TAU); ctx.stroke();
      ctx.restore();
    }
    this._target(g.x, g.y, g.r * (this.reduced ? 1 : 0.4 + 0.6 * pop(age / 0.14)), clamp01(1 - age / g.life));
  }

  // ---------- drill 2 ----------
  _puffs(read) {
    if (this.smoke && this.smoke.read === read) return this.smoke;
    const { a, b, seed } = read.smoke;
    const rng = createRng(seed);
    const n = clamp(Math.round((a * b) / 2300), 40, 60);
    const make = (d, th, size, orbit) => ({
      u: Math.cos(th) * d * a * 0.88, v: Math.sin(th) * d * b * 0.84, size, orbit, d,
      rot: rng.range(-0.3, 0.3), rock: rng.range(0.05, 0.16), phase: rng.range(0, TAU), speed: rng.range(0.4, 1), img: rng.int(0, 2),
    });
    const puffs = [];
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt((i + 0.5) / n);
      puffs.push(make(d, i * 2.39996 + rng.range(-0.2, 0.2), rng.range(280, 380) * (1.1 - 0.3 * d), rng.range(10, 28)));
    }
    puffs.sort((p, q) => q.d - p.d);     // the rim goes down first, the bright core on top
    // thin wisps that drift along the edge
    const wisps = Array.from({ length: 12 }, (_, i) => make(rng.range(1, 1.12), (i / 12) * TAU, rng.range(190, 270), rng.range(26, 48)));
    this.smoke = { read, puffs, wisps, born: this.clock };
    return this.smoke;
  }

  _drawCloud(read, burst, from) {
    const ctx = this.ctx;
    const { smoke } = read;
    const cloud = this._puffs(read);
    const c = Math.cos(smoke.rot), s = Math.sin(smoke.rot);
    const age = this.clock - cloud.born;
    const grow = 0.6 + 0.4 * easeOut(age / 0.4);
    const fade = burst === null ? clamp01(age / 0.2) : 1 - easeOut(burst / 0.55);
    if (fade <= 0.01) return;
    const push = burst === null ? 0 : easeOut(burst / 0.55);

    ctx.save();                          // shadow on the floor
    ctx.globalAlpha = 0.7 * fade;
    ctx.translate(smoke.x + 26, smoke.y + 38);
    ctx.rotate(smoke.rot);
    ctx.drawImage(this.sprites.shadow, -smoke.a * 1.45, -smoke.b * 1.55, smoke.a * 2.9, smoke.b * 3.1);
    ctx.restore();

    const g = this.cloudCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.cloud.width, this.cloud.height);
    const put = (p, img, size, alpha, dx, dy) => {
      const o = this.clock * p.speed + p.phase;
      let x = smoke.x + (p.u * c - p.v * s) * grow + Math.cos(o) * p.orbit;
      let y = smoke.y + (p.u * s + p.v * c) * grow + Math.sin(o * 0.9) * p.orbit;
      if (push) {
        const ex = x - from.x, ey = y - from.y;
        const m = Math.hypot(ex, ey) || 1;
        const f = push * (190 + 17000 / (m + 60));
        x += (ex / m) * f;
        y += (ey / m) * f;
      }
      size *= 1 + push * 0.55;
      const a = p.rot + Math.sin(o * 0.7) * p.rock; // rocks instead of spinning, so the light stays on one side
      const cos = Math.cos(a) * CLOUD.k, sin = Math.sin(a) * CLOUD.k;
      g.globalAlpha = alpha * fade;
      g.setTransform(cos, sin, -sin, cos, (x + dx - CLOUD.x) * CLOUD.k, (y + dy - CLOUD.y) * CLOUD.k);
      g.drawImage(img, -size / 2, -size / 2, size, size);
    };
    for (const p of cloud.wisps) put(p, this.sprites.puffs[p.img], p.size, 0.3, 0, 0);
    for (let i = 0; i < cloud.puffs.length; i += 3) put(cloud.puffs[i], this.sprites.base, cloud.puffs[i].size * 1.25, 1, 12, 16);
    for (const p of cloud.puffs) put(p, this.sprites.puffs[p.img], p.size, 0.78, 0, 0);
    if (skinName() === 'debug') cloud.puffs.forEach((p, i) => { if (i % 2) put(p, this.sprites.code[i % this.sprites.code.length], 170, 0.42, 0, 0); });
    ctx.drawImage(this.cloud, CLOUD.x, CLOUD.y, CLOUD.w, CLOUD.h);
  }

  _drawSmoke(d, live, ghost) {
    const ctx = this.ctx;
    const { tm, read: r, outcome: o } = d;
    const revealed = d.revealAt !== null;
    const burst = revealed ? this.burst : null;
    const e = d.enemy();

    // footprints: one every 0.14 s, so they bunch up when it brakes; older ones have faded more
    const now = Math.min(d.rt, tm.watch);
    for (let t = 0.04, i = 0; t < now; t += 0.14, i++) {
      const p = enemyAt(r, t);
      const a = 0.75 * (1 - (d.rt - t) / 2.2);
      if (a <= 0) continue;
      const side = i % 2 ? 14 : -14;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x - Math.sin(p.angle) * side, p.y + Math.cos(p.angle) * side);
      ctx.rotate(p.angle);
      ctx.fillStyle = ORANGE;
      ctx.beginPath();
      ctx.ellipse(3, 0, 10, 6.5, 0, 0, TAU);
      ctx.ellipse(-11, 0, 4.5, 5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    const walk = e.moving && !revealed && live ? d.rt * 13 : null;
    const covered = d.rt > tm.watch ? clamp01(1 - (1 - smokeDepth(r.smoke, e.x, e.y)) * (r.smoke.a / 55)) : 1;
    if (!revealed && covered > 0) this._figure(e.x, e.y, e.angle, 1.4, { walk, alpha: covered });
    this._drawCloud(r, burst, e);
    if (!revealed && r.ghost && d.rt > tm.watch) this._figure(e.x, e.y, e.angle, 1.4, { walk, alpha: r.ghost * (1 - covered), shadow: false });

    if (revealed) {
      if (o.x !== null) {
        const k = easeOut(burst / 0.18);
        ctx.save();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 6;
        ctx.setLineDash([18, 12]);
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
      this._figure(e.x, e.y, e.angle, 1.4 * (0.7 + 0.3 * pop(burst / 0.2)));
    }

    if (!live) return;
    if (d.phase === 'count') {
      const t = (d.rt - tm.count) / tm.beat;
      const n = 3 - Math.floor(t);
      // In the ghost demo the count moves up, off the enemy it is pointing out.
      if (n >= 1 && !d.early) this._number(String(n), t - Math.floor(t), tm.beat, WHITE, 0.5, ...(ghost ? [262, 0.5] : []));
    } else if (d.phase === 'now') {
      const u = d.rt - tm.now;
      ctx.save();
      ctx.strokeStyle = ORANGE;
      ctx.globalAlpha = clamp01(1 - u / (tm.late - tm.now)) * (0.65 + 0.35 * Math.cos(u * 40));
      ctx.lineWidth = 28;
      ctx.strokeRect(0, TOP_BAR, W, H - TOP_BAR);
      ctx.restore();
      const flash = 1 - 0.35 * clamp01(Math.sin(u * 40));
      this._word('SHOOT NOW!', W / 2, this.small < 1 ? 520 : 260, 205 * (0.7 + 0.3 * pop(u / 0.14)), AMBER, flash);
    }
  }

  // ---------- drill 3 ----------
  _drawHold(d, cursor) {
    const ctx = this.ctx;
    const e = d.event;
    const st = e ? d.state[d.cur] : null;
    const aimY = cursor ? clamp(cursor.y, TOP_BAR + 120, H - 100) : H * 0.55;
    this.agentY += (aimY - this.agentY) * 0.25;

    // held angle: a light cone from our agent to the corner
    ctx.save();
    const cone = ctx.createLinearGradient(HOLD_AGENT_X, 0, WALL_X, 0);
    cone.addColorStop(0, 'rgba(0,174,239,0.26)');
    cone.addColorStop(1, 'rgba(0,174,239,0.04)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(HOLD_AGENT_X, this.agentY);
    ctx.lineTo(WALL_X, this.agentY - 190);
    ctx.lineTo(WALL_X, this.agentY + 190);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(155,228,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(HOLD_AGENT_X + 120, this.agentY);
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
        const g = ctx.createRadialGradient(WALL_X, y, 10, WALL_X, y, 220);
        g.addColorStop(0, 'rgba(255,122,26,0.7)');
        g.addColorStop(0.5, 'rgba(150,55,8,0.45)');
        g.addColorStop(1, 'rgba(80,25,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(WALL_X, y, 220 * (0.6 + 0.4 * sh), 125, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      if (e.up && d.t >= e.peek && !st.hit) {
        const out = easeOut((d.t - e.peek) / 0.07) * (1 - easeOut((d.t - e.end) / 0.1));
        const reach = e.kind === 'jiggle' ? 0.55 : 1;
        if (out > 0) this._figure(WALL_X + 170 - 265 * out * reach, y, Math.PI, 2.4, { glow: e.kind === 'jiggle' ? 0.5 : 1 });
      }
    }
    this._copyLayer(this.wall);          // drawn over anything still hiding behind it
    this._figure(HOLD_AGENT_X, this.agentY, cursor ? Math.atan2(cursor.y - this.agentY, Math.max(60, cursor.x - HOLD_AGENT_X)) : 0, 1.85, { team: 'sky' });
  }

  // ---------- intro card, ghost demo, countdown, HUD ----------
  _drawIntro(s, demo) {
    const ctx = this.ctx;
    const info = DRILL_INFO[s.kind];
    const t = s.phaseT;
    const inn = this.reduced ? 1 : easeOut(t / 0.22);
    const out = this.reduced ? 0 : clamp01((t - (INTRO_TIME - 0.12)) / 0.12);
    ctx.save();
    if (demo) { ctx.translate(W / 2, H * 0.47); ctx.scale(0.42, 0.42); ctx.translate(-W / 2, -H * 0.55); }
    ctx.globalAlpha = 1 - out;
    const band = ctx.createLinearGradient(0, 0, W, 0);
    band.addColorStop(0, 'rgba(0,140,210,0.45)');
    band.addColorStop(1, 'rgba(0,80,150,0.2)');
    ctx.fillStyle = band;                // slanted band behind the word
    const x0 = -900 + 900 * inn;
    ctx.beginPath();
    ctx.moveTo(x0 - 60, 560); ctx.lineTo(x0 + W + 160, 500); ctx.lineTo(x0 + W + 60, 740); ctx.lineTo(x0 - 160, 800);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    const slide = (1 - inn) * 500 - out * 300;
    this._icon(s.kind, W / 2, 330, pop(t / 0.3), 1 - out);
    const size = this.small;
    this.small = 1;
    this._word(info.name, W / 2 + slide, 650, info.name.length > 6 ? 200 : 290, WHITE, inn * (1 - out));
    this.small = size;
    this._type(info.hint, W / 2 - slide, 860, 96, AMBER, inn * (1 - out));
    ctx.restore();
  }

  _icon(kind, x, y, k, alpha) {
    const ctx = this.ctx;
    const ticks = (r0, r1) => {
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(dx * r0, dy * r0); ctx.lineTo(dx * r1, dy * r1); }
      ctx.stroke();
    };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.globalAlpha = alpha;
    if (kind === 'flick') {
      this._target(0, 0, 112, 0);
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 14;
      ticks(82, 165);
    } else if (kind === 'smoke') {
      for (const [dx, dy, r] of [[-90, 30, 260], [90, 35, 270], [0, -35, 320], [10, 50, 280]]) ctx.drawImage(this.sprites.puffs[2], dx - r / 2, dy - r / 2, r, r);
      this._figure(-14, 5, 0, 2, { alpha: 0.6 * alpha, glow: 0.8, shadow: false });
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 12;
      ticks(95, 150);
    } else {
      this._figure(-55, 0, Math.PI, 2.6, { alpha });
      const wall = ctx.createLinearGradient(10, 0, 180, 0);
      wall.addColorStop(0, '#CFF2FF');
      wall.addColorStop(0.08, '#2A6FB0');
      wall.addColorStop(1, '#122A57');
      ctx.fillStyle = wall;
      ctx.fillRect(10, -150, 170, 300);
    }
    ctx.restore();
  }

  // The ghost: a see-through hand that clicks, the word WATCH, and a big X over the fake.
  _drawGhost(demo) {
    const ctx = this.ctx;
    const press = clamp01(1 - (demo.t - demo.clickT) / 0.18);
    if (demo.showFake) {
      const y = this.holdY, x = WALL_X - 60;
      const k = pop((demo.t - demo.fake[0]) / 0.16) * 105;
      ctx.save();
      ctx.lineCap = 'round';
      for (const [w, color] of [[44, 'rgba(3,7,20,0.85)'], [28, RED]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k);
        ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k);
        ctx.stroke();
      }
      ctx.restore();
      this._type('FAKE', x, y - 205, 150, RED);
    }
    drawHand(ctx, demo.cursor.x, demo.cursor.y, press);
    const on = demo.t % 0.8 < 0.55;
    ctx.fillStyle = on ? RED : 'rgba(255,77,94,0.25)';
    ctx.beginPath(); ctx.arc(W / 2 - 205, H - 88, 22, 0, TAU); ctx.fill();
    this._type('WATCH', W / 2 + 30, H - 84, 110, WHITE);
  }

  _drawTurn(s) {
    const u = s.phaseT / TURN_TIME;
    this._word('YOUR TURN', W / 2, H * 0.55, 250 * (0.7 + 0.3 * pop(s.phaseT / 0.18)), AMBER, clamp01((1 - u) * 5));
  }

  _drawCount(s) {
    const len = COUNT_TIME / COUNT_BEATS;
    const i = Math.min(COUNT_BEATS - 1, Math.floor(s.phaseT / len));
    this._number(['3', '2', '1', 'GO!'][i], (s.phaseT - i * len) / len, len, i === 3 ? AMBER : WHITE, i === 3 ? 0 : 0.4);
  }

  // Slanted bars sweep across the cut from one drill to the next: 0.15 s in, 0.15 s out.
  _drawWipe(s) {
    const half = WIPE_TIME / 2;
    let p = null;                        // 0..1 covering, 1..2 uncovering
    if (s.phase === 'outro' && s.phaseT > OUTRO_TIME - half) p = (s.phaseT - (OUTRO_TIME - half)) / half;
    else if (s.phase === 'intro' && s.phaseT < half) p = 1 + s.phaseT / half;
    if (p === null || this.reduced) return;
    const ctx = this.ctx;
    const L = W + 700;
    const x = p < 1 ? -L - 350 + L * easeOut(p) : -350 + L * (p - 1) * (p - 1);
    for (const [dx, color] of [[p < 1 ? 130 : -130, SKY], [p < 1 ? 60 : -60, '#0A4C86'], [0, '#061130']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + dx + 200, -20); ctx.lineTo(x + dx + L + 200, -20); ctx.lineTo(x + dx + L - 200, H + 20); ctx.lineTo(x + dx - 200, H + 20);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawHud(s, dt) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,9,26,0.97)';
    ctx.fillRect(-960, -960, W + 1920, 960 + TOP_BAR - 12);
    ctx.fillStyle = 'rgba(155,228,255,0.10)';
    ctx.fillRect(-960, TOP_BAR - 15, W + 1920, 3);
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
    if (left > 0 && left < 1) this._glow(left < 0.2 ? 'orange' : 'sky', W * left, TOP_BAR - 6, 90, 0.9);
  }

  _drawCrosshair(x, y, alpha = 1) {
    const ctx = this.ctx;
    const gap = 13 + this.kick * 16;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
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
      if (f.vx !== undefined) {
        f.vx *= 1 - 4 * dt; f.vy *= 1 - 4 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
      }
      if (f.type === 'text') {
        if (demo && f.y < 470) continue; // the attract title lives up there
        this._type(f.text, f.x, f.y - 46 * easeOut(u), f.size * this.small * (0.6 + 0.4 * pop(f.t / 0.14)), f.color, clamp01((1 - u) * 2.5));
        continue;
      }
      if (f.type === 'glow') { this._glow(f.sprite, f.x, f.y, f.size, 1 - u); continue; }
      ctx.save();
      ctx.globalAlpha = 1 - u;
      if (f.type === 'spark') {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.w;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - f.vx * 0.035, f.y - f.vy * 0.035);
        ctx.stroke();
      } else if (f.type === 'shard') {
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot + f.spin * f.t);
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.moveTo(f.size * 0.6, -f.size * 0.15);
        ctx.lineTo(-f.size * 0.3, -f.size * 0.5);
        ctx.lineTo(-f.size * 0.45, f.size * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,215,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (f.type === 'ring') {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = Math.max(1, f.w * (1 - u));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * easeOut(u), 0, TAU);
        ctx.stroke();
      } else if (f.type === 'fade') {    // an expired target goes grey and shrinks
        ctx.globalAlpha = 0.6 * (1 - u);
        ctx.strokeStyle = '#8FA3C8';
        ctx.lineWidth = f.r * 0.16;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.92 - 0.5 * u), 0, TAU); ctx.stroke();
      } else if (f.type === 'puff') {
        const size = f.size * (0.6 + 0.7 * easeOut(u));
        ctx.globalAlpha = 0.4 * (1 - u);
        ctx.drawImage(this.sprites.puffs[0], f.x - size / 2, f.y - size / 2 - 30 * u, size, size);
      } else if (f.type === 'tracer') {
        const c = Math.cos(f.a), s = Math.sin(f.a);
        const tail = f.len * (1 - u);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (const [w, color] of [[18, 'rgba(0,174,239,0.35)'], [5, 'rgba(220,245,255,0.95)']]) {
          ctx.lineWidth = w;
          ctx.strokeStyle = color;
          ctx.beginPath();
          ctx.moveTo(f.x - c * tail, f.y - s * tail);
          ctx.lineTo(f.x - c * tail * 0.15, f.y - s * tail * 0.15);
          ctx.stroke();
        }
      } else {                           // muzzle flash
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(f.x, f.y);
        ctx.drawImage(this.sprites.white, -90, -90, 180, 180);
        ctx.rotate(f.rot);
        ctx.fillStyle = '#FFF3D6';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 13 : 62 * (1 - u * 0.5);
          ctx.lineTo(Math.cos((i / 10) * TAU) * r, Math.sin((i / 10) * TAU) * r);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    this.fx.length = n;
  }
}
