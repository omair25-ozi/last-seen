// Canvas renderer. Reads game state, never changes it. Everything is drawn in stage pixels (1920 x 1080)
// through one transform. The art itself lives in art.js; this file does scenes, effects and the HUD.
import { W, H, TOP_BAR, INTRO_TIME, HERO_TIME, TURN_TIME, WAVE_TIME, OUTRO_TIME, WIPE_TIME } from './config.js';
import { enemyAt, decoyAt, hiddenPath, smokeDepth, PER_WAVE, READS } from './smoke.js';
import { createRng } from './rng.js';
import {
  FONT, SKY, ICE, ORANGE, AMBER, RED, WHITE, TAU, BAND_COLOR, clamp, clamp01, easeOut, pop,
  makeSprites, paintArena, paintWord, drawFigure, drawBug, drawOutline, drawHand,
} from './art.js';
import { skinName, skinContext, skinCanvases } from './skin.js';

export const MAX_FX = 240;
const SHAKE_PX = 6;
const SHAKE_T = 0.12;
const KICK_PX = 11;                      // the view jumps up a little with every shot
const HIT_STOP = 0.06;
const SLOW_MO = 0.25;                    // a HEADSHOT plays at half speed for this long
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
    const dust = createRng('motes');
    this.motes = Array.from({ length: 26 }, () => ({ x: dust.range(0, W), y: dust.range(0, H), v: dust.range(8, 30), r: dust.range(1.5, 3.5) }));
    this.layer = makeCanvas();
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
    this.layer.width = this.canvas.width;
    this.layer.height = this.canvas.height;
    const g = this.layer.getContext('2d');
    this._stageSpace(g);
    paintArena(g);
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

  // ---------- effects, driven by session events ----------
  attach(session) {
    this.fx.length = 0;
    this.stop = this.slow = this.shake = this.kick = this.flash = this.burst = this.shownPoints = 0;
    this.smoke = null;
    const on = {
      shot: (s, demo) => this._onShot(s, demo),
      ripple: ({ x, y }) => { for (let i = 0; i < 3; i++) this._ring(x, y, 12, 130, AMBER, 0.7, 8, i * 0.14); },
      decoy: ({ x, y }) => { for (let i = 0; i < 4; i++) this._add({ type: 'puff', x: x + (Math.random() - 0.5) * 90, y: y + (Math.random() - 0.5) * 90, size: 210, life: 0.5 }); },
      decoyStep: ({ x, y }) => this._ring(x, y, 8, 70, ORANGE, 0.4, 5),
      reveal: (o, demo) => this._onReveal(o, demo),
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

  _impact(x, y, big) {
    if (!this.reduced) this.shake = SHAKE_T;
    this.stop = HIT_STOP;
    this._sparks(x, y, big ? 30 : 16, [ORANGE, AMBER, WHITE], big ? 1.25 : 1);
    this._ring(x, y, 16, big ? 230 : 140, big ? WHITE : ORANGE, 0.38, big ? 16 : 10);
    if (big) { this._ring(x, y, 10, 330, ORANGE, 0.5, 6, 0.05); this.flash = 1; }
    this._add({ type: 'glow', x, y, size: big ? 620 : 360, sprite: 'orange', life: 0.28 });
    if (big) this._add({ type: 'glow', x, y, size: 420, sprite: 'white', life: 0.14 });
  }

  _onShot(s) {
    this.kick = 1;
    const from = { x: W / 2, y: H + 120 };
    this._add({ type: 'tracer', x: s.x, y: s.y, a: Math.atan2(s.y - from.y, s.x - from.x), len: Math.min(460, Math.hypot(s.x - from.x, s.y - from.y)), life: 0.12 });
    this._add({ type: 'flash', x: s.x, y: s.y, rot: Math.random() * TAU, life: 0.09 });
    this._add({ type: 'shell', x: s.x + 24, y: s.y + 6, vx: 260 + Math.random() * 160, vy: -330 - Math.random() * 120, g: 1900, rot: Math.random() * 6, spin: 16 + Math.random() * 10, life: 0.5 });
    if (s.band !== 'early' && s.band !== 'bait') return; // the reveal shows the rest
    this._text(s.label, W / 2, 300, s.band === 'bait' ? 190 : 150, s.band === 'bait' ? BAND_COLOR.bait : RED, 1.3);
    if (s.decoy) {
      for (let i = 0; i < 2; i++) this._ring(s.decoy.x, s.decoy.y, 40, 170, BAND_COLOR.bait, 0.7, 12, i * 0.15);
      if (!this.reduced) this.shake = SHAKE_T;
    }
  }

  _onReveal(o, demo) {
    this.burst = 0;
    this._ring(o.tx, o.ty, 30, 620, '#CFE4FF', 0.6, 22);  // the shockwave that blows the smoke away
    if (o.band === 'late') this._text(o.label, W / 2, 300, 150, RED, 1.2);
    if (o.error === null) return;        // no shot on time: the big word has been shown already
    const head = o.band === 'head';
    if (head || o.band === 'hit') {
      this._impact(o.tx, o.ty, head);
      this._add({ type: 'hitmark', x: o.x, y: o.y, color: head ? RED : WHITE, life: 0.35 });
    }
    if (head && !this.reduced) this.slow = SLOW_MO;
    const side = o.ty > 400 ? -1 : 1;
    this._text(o.label, clamp(o.tx, 420, W - 420), o.ty + side * 140, head ? 150 : 120, BAND_COLOR[o.band], 1.2);
    if (demo) return;
    this._text(`+${o.points}`, clamp(o.tx, 420, W - 420), o.ty + side * 235, 72, WHITE, 1.2);
    if (o.streak >= 3) this._text(`x${o.streak} STREAK`, W / 2, o.ty > 560 ? 230 : 960, 104, ORANGE, 1.4);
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
    this.sy = (k ? (Math.random() * 2 - 1) * k * 0.7 : 0) - (this.reduced ? 0 : this.kick * KICK_PX);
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
    const d = ghost ? ghost.drill : s.drill;
    if (d.phase === 'wave') this.smoke = null;
    else if (s.phase === 'demo' || s.phase === 'drill' || s.phase === 'outro') this._drawSmoke(d, s.phase !== 'outro');
    this._drawFx(dt, demo);
    this._bloom();
    this._stageSpace(ctx, this.sx, this.sy);
    if (s.phase === 'intro') this._drawIntro(s, demo);
    else if (ghost) this._drawGhost(ghost);
    else if (s.phase === 'turn') this._drawTurn(s);
    else if (d.phase === 'wave') this._drawWave(d);

    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = this.flash * 0.7;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 40;
      ctx.strokeRect(-20, TOP_BAR - 30, W + 40, H - TOP_BAR + 50);
      ctx.restore();
    }
    if (!demo) this._drawWipe(s);
    if (demo && s.phase !== 'intro') {                          // push the footage back so the title and buttons read first
      ctx.fillStyle = 'rgba(4,9,26,0.3)';
      ctx.fillRect(-W, -H, W * 3, H * 3);
    } else if (!demo) {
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

  // ---------- the read ----------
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

  _drawSmoke(d, live) {
    const ctx = this.ctx;
    const { tm, read: r, outcome: o } = d;
    const revealed = d.revealAt !== null;
    const burst = revealed ? this.burst : null;
    const e = d.enemy();

    // footprints: one every 0.14 s, so they bunch up when it brakes; older ones have faded more
    const now = Math.min(d.rt, tm.watch);
    for (let t = r.from + 0.04, i = 0; t < now; t += 0.14, i++) {
      const a = 0.75 * (1 - (d.rt - t) / 2.2);
      if (a > 0) this._footprint(enemyAt(r, t), i, a);
    }

    const walk = e.moving && !revealed && live ? d.rt * 13 : null;
    const covered = d.rt > tm.watch ? clamp01(1 - (1 - smokeDepth(r.smoke, e.x, e.y)) * (r.smoke.a / 55)) : 1;
    if (!revealed && d.rt < r.from + 0.2) this._spotted(e, d.rt / r.from);
    if (!revealed && covered > 0) this._figure(e.x, e.y, e.angle, 1.4 * (this.reduced ? 1 : pop(d.rt / 0.25)), { walk, alpha: covered });
    this._drawCloud(r, burst, e);
    if (!revealed && r.ghost && d.rt > tm.watch) this._figure(e.x, e.y, e.angle, 1.4, { walk, alpha: r.ghost * (1 - covered), shadow: false });
    if (d.rt > tm.watch + 0.1) this._lastSeen(enemyAt(r, tm.watch - 0.12), clamp01((d.rt - tm.watch - 0.1) / 0.25) * (revealed ? 0.55 : 1));

    const out = decoyAt(r, revealed ? d.revealAt + burst : d.rt);
    if (out) {
      const bitten = d.early && d.early.band === 'bait';
      const fade = clamp01((r.decoy.end - (revealed ? d.revealAt + burst : d.rt)) / 0.3);
      this._glow('orange', out.x, out.y, 230, 0.35 * fade);
      drawOutline(ctx, out.x, out.y, out.angle, 1.5, { walk: d.rt * 17, color: bitten ? BAND_COLOR.bait : ORANGE, alpha: fade });
    }

    if (revealed) this._truth(d, o, e, burst);

    if (!live) return;
    if (d.phase === 'count') {
      const t = (d.rt - tm.count) / tm.beat;
      const n = 3 - Math.floor(t);
      // At the top, where SHOOT NOW! appears: off the smoke, the ripples and the decoy. (The attract title is there.)
      if (n >= 1 && !d.early) this._number(String(n), t - Math.floor(t), tm.beat, WHITE, 0.5, ...(this.small < 1 ? [] : [262, 0.55]));
    } else if (d.phase === 'now') {
      const u = d.rt - tm.now;
      ctx.save();
      ctx.strokeStyle = ORANGE;
      ctx.globalAlpha = clamp01(1 - u / (tm.late - tm.now)) * (0.65 + 0.35 * Math.cos(u * 40));
      ctx.lineWidth = 28;
      ctx.strokeRect(0, TOP_BAR, W, H - TOP_BAR);
      ctx.restore();
      const flash = 1 - 0.35 * clamp01(Math.sin(u * 40));
      this._word('SHOOT NOW!', W / 2, this.small < 1 ? 540 : 260, 205 * (0.7 + 0.3 * pop(u / 0.14)), AMBER, flash);
    }
  }

  _footprint(p, i, alpha, k = 1) {
    const ctx = this.ctx;
    const side = (i % 2 ? 14 : -14) * k;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x - Math.sin(p.angle) * side, p.y + Math.cos(p.angle) * side);
    ctx.rotate(p.angle);
    ctx.scale(k, k);
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.ellipse(3, 0, 10, 6.5, 0, 0, TAU);
    ctx.ellipse(-11, 0, 4.5, 5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Corner brackets close in on a new enemy, so everybody looks at the right place. u = 0..1 while it stands still.
  _spotted(e, u) {
    const ctx = this.ctx;
    const r = 70 + 110 * (1 - easeOut(u * 2));
    ctx.save();
    ctx.globalAlpha = clamp01(u * 6) * clamp01((1.28 - u) * 5);
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      ctx.moveTo(e.x + sx * r, e.y + sy * (r - 30)); ctx.lineTo(e.x + sx * r, e.y + sy * r); ctx.lineTo(e.x + sx * (r - 30), e.y + sy * r);
    }
    ctx.stroke();
    ctx.restore();
  }

  // The marker the game is named after: where the enemy went into the smoke.
  _lastSeen(p, alpha, scale = 1.4, size = 34) {
    drawOutline(this.ctx, p.x, p.y, p.angle, scale, { color: ICE, alpha: alpha * 0.9, dash: [7, 6], fill: 'rgba(4,9,26,0.35)' });
    this._type('LAST SEEN', clamp(p.x, 120, W - 120), p.y + 62 * (scale / 1.4) + size * 0.4, size, ICE, alpha);
  }

  // The truth: the smoke is gone, a dotted line shows the hidden run, another one how far off the shot was.
  _truth(d, o, e, burst) {
    const ctx = this.ctx;
    const path = hiddenPath(d.read, d.tm.watch, d.truthAt, 40);
    const upTo = Math.round(40 * (this.reduced ? 1 : easeOut(burst / 0.55)));
    const tip = path[upTo];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([2, 20]);
    for (const [w, color] of [[17, 'rgba(3,7,20,0.8)'], [10, ORANGE]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i <= upTo; i++) ctx.lineTo(path[i].x, path[i].y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (o.error !== null) {
      const k = easeOut(burst / 0.18);
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.lineTo(o.x + (e.x - o.x) * k, o.y + (e.y - o.y) * k);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (o.x !== null) {                  // your shot
      for (const [w, color] of [[16, 'rgba(3,7,20,0.85)'], [8, BAND_COLOR[o.band]]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(o.x - 18, o.y - 18); ctx.lineTo(o.x + 18, o.y + 18);
        ctx.moveTo(o.x + 18, o.y - 18); ctx.lineTo(o.x - 18, o.y + 18);
        ctx.stroke();
      }
    }
    ctx.restore();
    if (upTo < 40) this._glow('orange', tip.x, tip.y, 90, 0.8);
    this._figure(e.x, e.y, e.angle, 1.4 * (0.7 + 0.3 * pop(burst / 0.2)));
  }

  // ---------- intro, title picture, ghost demo, waves, HUD ----------
  _drawIntro(s, demo) {
    if (demo) { this._drawHero(s.phaseT); return; }
    const ctx = this.ctx;
    const t = s.phaseT;
    const inn = this.reduced ? 1 : easeOut(t / 0.22);
    const out = this.reduced ? 0 : clamp01((t - (INTRO_TIME - 0.12)) / 0.12);
    ctx.save();
    ctx.globalAlpha = 1 - out;
    this._band(inn, 330, 620);
    ctx.globalAlpha = 1;
    const slide = (1 - inn) * 500 - out * 300;
    this._word('LAST SEEN', W / 2 + slide, 470, 290, WHITE, inn * (1 - out));
    this._type('WHERE ARE THEY NOW?', W / 2 - slide, 790, 130, AMBER, inn * (1 - out));
    ctx.restore();
  }

  // A slanted band behind big words, from y0 to y1.
  _band(inn, y0, y1) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(0,140,210,0.45)');
    g.addColorStop(1, 'rgba(0,80,150,0.2)');
    ctx.fillStyle = g;
    const x0 = -900 + 900 * inn;
    ctx.beginPath();
    ctx.moveTo(x0 - 60, y0 + 30); ctx.lineTo(x0 + W + 160, y0 - 30); ctx.lineTo(x0 + W + 60, y1 - 30); ctx.lineTo(x0 - 160, y1 + 30);
    ctx.closePath();
    ctx.fill();
  }

  // The picture behind the title: footprints, the marker, the smoke and the question. It says what the game is.
  _drawHero(t) {
    const ctx = this.ctx;
    const y = 535;
    const read = this.heroRead ||= { smoke: { x: 1240, y, a: 400, b: 105, rot: 0, seed: 11 } };
    ctx.save();
    ctx.globalAlpha = Math.min(1, t / 0.3 + (this.reduced ? 1 : 0.6)) * clamp01((HERO_TIME - t) / 0.3);
    const alpha = ctx.globalAlpha;
    for (let i = 0; i < 13; i++) this._footprint({ x: 130 + i * 45, y, angle: 0 }, i, alpha * (0.2 + i * 0.055), 1.7);
    this._drawCloud(read, null, null);
    this._lastSeen({ x: 775, y: y - 14, angle: 0 }, alpha, 2.3, 44);
    ctx.restore();
    const beat = t % 1.5;                 // the crosshair keeps guessing
    const spots = [[1080, 515], [1400, 530], [1240, 505]];
    const n = Math.floor(t / 1.5);
    const a = spots[n % 3], b = spots[(n + 1) % 3];
    const u = this.reduced ? 0 : easeOut(clamp01((beat - 0.9) / 0.5));
    const cx = a[0] + (b[0] - a[0]) * u, cy = a[1] + (b[1] - a[1]) * u;
    this._word('?', cx, cy, 210, AMBER, alpha * (0.75 + 0.25 * Math.cos(t * 5)));
    ctx.save();                           // a big crosshair around the question
    ctx.lineCap = 'butt';
    for (const [w, extra, color] of [[30, 6, 'rgba(3,7,20,0.85)'], [18, 0, WHITE]]) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(cx + dx * (104 - extra), cy + dy * (104 - extra)); ctx.lineTo(cx + dx * (150 + extra), cy + dy * (150 + extra)); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Between two waves: two words, nothing to read.
  _drawWave(d) {
    const t = WAVE_TIME - d.waveLeft;
    const inn = this.reduced ? 1 : easeOut(t / 0.22);
    const out = clamp01((t - (WAVE_TIME - 0.2)) / 0.2);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = 1 - out;
    this._band(inn, 420, 770);
    ctx.restore();
    this._word(`WAVE ${d.wave}`, W / 2 + (1 - inn) * 500, 595, 330, WHITE, inn * (1 - out));
  }

  // The ghost: a see-through hand that clicks, and the word WATCH.
  _drawGhost(demo) {
    const ctx = this.ctx;
    const press = clamp01(1 - (demo.t - demo.clickT) / 0.18);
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

  // Slanted bars sweep across the cut into the run and out of it: 0.15 s in, 0.15 s out.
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
    const { drill: d } = s;
    const playing = s.phase === 'drill' || s.phase === 'outro';
    this._type(`WAVE ${d.wave}`, 48, 45, 60, WHITE, 1, 'left');
    this.shownPoints += (s.points - this.shownPoints) * Math.min(1, dt * 14);
    if (Math.abs(s.points - this.shownPoints) < 1) this.shownPoints = s.points;
    this._type(Math.round(this.shownPoints).toLocaleString('en-US'), W - 48, 45, 68, AMBER, 1, 'right');
    if (d.streak >= 3) this._type(`x${d.streak} STREAK`, W - 330, 45, 46, ORANGE, 1, 'right');
    for (let i = 0; i < READS; i++) {     // nine reads in three groups; finished ones take the colour of their result
      const rec = d.records[i];
      const x = W / 2 - 262 + i * 54 + Math.floor(i / PER_WAVE) * 26;
      ctx.fillStyle = rec ? BAND_COLOR[rec.band] : playing && i === d.index ? SKY : 'rgba(155,228,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(x + 9, 32); ctx.lineTo(x + 50, 32); ctx.lineTo(x + 41, 56); ctx.lineTo(x, 56);
      ctx.closePath();
      ctx.fill();
    }
    const left = s.phase === 'drill' ? 1 - d.progress : s.phase === 'outro' ? 0 : 1;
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
        if (f.g) f.vy += f.g * dt; else { f.vx *= 1 - 4 * dt; f.vy *= 1 - 4 * dt; }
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
      } else if (f.type === 'shell') {    // the empty case
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot + f.spin * f.t);
        ctx.fillStyle = AMBER;
        ctx.fillRect(-11, -4, 22, 8);
        ctx.fillStyle = '#C9520B';
        ctx.fillRect(-11, -4, 5, 8);
      } else if (f.type === 'hitmark') {
        const r0 = 20 + 14 * easeOut(u), r1 = r0 + 26;
        ctx.lineCap = 'round';
        for (const [w, color] of [[15, 'rgba(3,7,20,0.8)'], [8, f.color]]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.beginPath();
          for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.moveTo(f.x + sx * r0, f.y + sy * r0); ctx.lineTo(f.x + sx * r1, f.y + sy * r1); }
          ctx.stroke();
        }
      } else if (f.type === 'ring') {
        ctx.strokeStyle = f.color;
        ctx.lineWidth = Math.max(1, f.w * (1 - u));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r0 + (f.r1 - f.r0) * easeOut(u), 0, TAU);
        ctx.stroke();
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
