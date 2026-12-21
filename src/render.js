// Canvas renderer. Reads game state, never changes it. Everything is drawn in map units
// (1600 x 1000) through one transform, so the game scales to any screen.
import { MAP_W, MAP_H, CORRIDOR, BODY, TICK, TAG_LEAD } from './config.js';
import { pointAt, subPolyline } from './geom.js';
import { enemyPos } from './enemy.js';

export const COLORS = {
  bg: '#060a11',
  wallLine: 'rgba(110,140,185,0.06)',
  frame: '#1c283a',
  corridorEdge: '#2b3c57',
  corridor: '#101a29',
  rail: 'rgba(150,180,225,0.13)',
  text: '#e9eff8',
  dim: '#8d9db6',
  enemy: ['#ff9e3d', '#f26ec2'], // orange circle, pink square (shape differs too, for colour-blind players)
  player: '#5cc8ff',
  perfect: '#f5e663',
  ping: '#9bffd9',
  relay: '#6f83a3',
  danger: '#ff6b6b',
};

const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif';
const IMPACT_T = 0.55;
const MAX_FX = 180;

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export class Renderer {
  constructor({ canvas, ctx, makeCanvas = null }) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.makeCanvas = makeCanvas;
    this.layer = null;
    this.layerMap = null;
    this.dirty = true;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.fx = [];
    this.flash = 0;
    this.shake = 0;
    this.sx = 0;
    this.sy = 0;
    this.reduced = false;
    this.pointer = null;
    this.lastImpact = null;
    this.tmpPts = [];
  }

  resize(w, h, dpr, viewport) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = dpr || 1;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const vp = viewport || { x: 0, y: 0, w: this.w, h: this.h };
    this.scale = Math.max(0.05, Math.min(vp.w / MAP_W, vp.h / MAP_H));
    this.ox = vp.x + (vp.w - MAP_W * this.scale) / 2;
    this.oy = vp.y + (vp.h - MAP_H * this.scale) / 2;
    this.dirty = true;
  }

  toMap(sx, sy) {
    return { x: (sx - this.ox) / this.scale, y: (sy - this.oy) / this.scale };
  }

  toScreen(x, y) {
    return { x: this.ox + x * this.scale, y: this.oy + y * this.scale };
  }

  reset() {
    this.fx.length = 0;
    this.flash = 0;
    this.shake = 0;
    this.lastImpact = null;
  }

  // ---------- transforms ----------
  screenSpace() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  mapSpace(ctx = this.ctx, withShake = true) {
    const k = this.dpr * this.scale;
    const sx = withShake ? this.sx : 0;
    const sy = withShake ? this.sy : 0;
    ctx.setTransform(k, 0, 0, k, this.dpr * (this.ox + sx), this.dpr * (this.oy + sy));
  }

  fontPx(size) {
    return Math.max(size, 13 / this.scale);
  }

  text(str, x, y, { size = 20, weight = 700, color = COLORS.text, align = 'center', baseline = 'middle', alpha = 1, ctx = this.ctx, outline = true } = {}) {
    ctx.globalAlpha = alpha;
    ctx.font = `${weight} ${this.fontPx(size)}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (outline) {
      ctx.lineWidth = this.fontPx(size) * 0.22;
      ctx.strokeStyle = 'rgba(4,8,14,0.9)';
      ctx.lineJoin = 'round';
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.globalAlpha = 1;
  }

  // ---------- static map layer ----------
  buildStatic(map) {
    this.layerMap = map;
    this.dirty = false;
    if (!this.makeCanvas) {
      this.layer = null;
      return;
    }
    if (!this.layer) this.layer = this.makeCanvas();
    this.layer.width = this.canvas.width;
    this.layer.height = this.canvas.height;
    const c = this.layer.getContext('2d');
    this.paintStatic(c, map);
  }

  paintStatic(c, map) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.mapSpace(c, false);

    // walls: hatched solid area inside the map frame
    c.save();
    c.beginPath();
    c.rect(20, 20, MAP_W - 40, MAP_H - 40);
    c.clip();
    c.strokeStyle = COLORS.wallLine;
    c.lineWidth = 2;
    c.beginPath();
    for (let x = -MAP_H; x < MAP_W; x += 26) {
      c.moveTo(x, MAP_H);
      c.lineTo(x + MAP_H, 0);
    }
    c.stroke();
    c.restore();
    c.strokeStyle = COLORS.frame;
    c.lineWidth = 3;
    c.strokeRect(20, 20, MAP_W - 40, MAP_H - 40);

    // relay pads + corridors: outline pass, then floor pass (square caps merge the joints)
    const pad = 108;
    const passes = [
      { color: COLORS.corridorEdge, width: CORRIDOR + 8, grow: 4 },
      { color: COLORS.corridor, width: CORRIDOR, grow: 0 },
    ];
    for (const p of passes) {
      c.strokeStyle = p.color;
      c.fillStyle = p.color;
      c.lineWidth = p.width;
      c.lineCap = 'square';
      c.beginPath();
      for (const e of map.edges) {
        const A = map.nodeById[e.a], B = map.nodeById[e.b];
        c.moveTo(A.x, A.y);
        c.lineTo(B.x, B.y);
      }
      c.stroke();
      for (const r of map.relays) c.fillRect(r.x - pad / 2 - p.grow, r.y - pad / 2 - p.grow, pad + p.grow * 2, pad + p.grow * 2);
    }
    // centre rails: the line enemies travel on
    c.strokeStyle = COLORS.rail;
    c.lineWidth = 2;
    c.setLineDash([6, 10]);
    c.lineCap = 'butt';
    c.beginPath();
    for (const e of map.edges) {
      const A = map.nodeById[e.a], B = map.nodeById[e.b];
      c.moveTo(A.x, A.y);
      c.lineTo(B.x, B.y);
    }
    c.stroke();
    c.setLineDash([]);
    // relays (inactive look)
    for (const r of map.relays) this.drawRelay(c, r, false, 0);
  }

  drawRelay(c, r, active, time) {
    const s = 22;
    c.save();
    c.translate(r.x, r.y);
    if (active) {
      const pulse = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 6);
      c.fillStyle = rgba(COLORS.enemy[0], 0.12 + 0.1 * pulse);
      c.beginPath();
      c.arc(0, 0, 58 + 8 * pulse, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(COLORS.enemy[0], 0.9);
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, 50 + 8 * pulse, 0, Math.PI * 2);
      c.stroke();
    }
    c.rotate(Math.PI / 4);
    c.fillStyle = active ? COLORS.enemy[0] : '#18243a';
    c.strokeStyle = active ? '#ffd2a6' : COLORS.relay;
    c.lineWidth = 3;
    c.fillRect(-s, -s, s * 2, s * 2);
    c.strokeRect(-s, -s, s * 2, s * 2);
    c.restore();
    this.text(r.key, r.x, r.y + 1, { size: 24, weight: 800, color: active ? '#1a0f04' : COLORS.relay, ctx: c, outline: false });
    if (active) this.text('ENEMY TARGET', r.x, r.y - 80, { size: 26, weight: 800, color: COLORS.enemy[0], ctx: c });
    else this.text(r.label, r.x, r.y + 46, { size: 17, weight: 700, color: COLORS.relay, ctx: c, alpha: 0.9 });
  }

  // ---------- frame ----------
  draw(app, dt, time) {
    const ctx = this.ctx;
    const g = app.mode === 'attract' ? app.demo : app.game;
    const map = g && g.rounds.length ? g.rounds[0].map : null;
    if (map && (this.dirty || map !== this.layerMap)) this.buildStatic(map);

    this.updateFx(dt);
    this.screenSpace();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (this.layer) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.layer, Math.round(this.sx * this.dpr), Math.round(this.sy * this.dpr));
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = COLORS.bg;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (map) this.paintStatic(ctx, map);
    }

    if (g && g.round) this.drawGame(g, time, app.mode);
    if (app.mode === 'attract' && !this.reduced) this.drawSweep(time);
    this.drawFx();

    if (this.flash > 0.01) {
      this.screenSpace();
      ctx.fillStyle = rgba(COLORS.perfect, this.flash * (this.reduced ? 0.12 : 0.28));
      ctx.fillRect(0, 0, this.w, this.h);
    }
    ctx.globalAlpha = 1;
  }

  updateFx(dt) {
    dt = Math.min(dt, 0.05);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.shake = Math.max(0, this.shake - dt * 40);
    if (this.shake > 0 && !this.reduced) {
      this.sx = (Math.random() * 2 - 1) * this.shake;
      this.sy = (Math.random() * 2 - 1) * this.shake;
    } else {
      this.sx = 0;
      this.sy = 0;
    }
    const fx = this.fx;
    let w = 0;
    for (let i = 0; i < fx.length; i++) {
      const p = fx[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 3;
      p.vy *= 1 - dt * 3;
      fx[w++] = p;
    }
    fx.length = w;
  }

  burst(x, y, color, n) {
    const count = this.reduced ? Math.min(6, n) : n;
    for (let i = 0; i < count && this.fx.length < MAX_FX; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 380;
      const life = 0.4 + Math.random() * 0.5;
      this.fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, color, r: 2 + Math.random() * 4 });
    }
  }

  drawFx() {
    if (!this.fx.length) return;
    const ctx = this.ctx;
    this.mapSpace();
    for (const p of this.fx) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSweep(time) {
    const ctx = this.ctx;
    this.mapSpace();
    const cx = MAP_W / 2, cy = MAP_H / 2;
    const a = (time * 0.9) % (Math.PI * 2);
    const R = 1000;
    ctx.save();
    ctx.beginPath();
    ctx.rect(20, 20, MAP_W - 40, MAP_H - 40);
    ctx.clip();
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = `rgba(92,200,255,${0.035 * (1 - i / 10)})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a - (i + 1) * 0.05, a - i * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(92,200,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.stroke();
    ctx.restore();
  }

  // ---------- game ----------
  drawGame(g, time, mode) {
    const ctx = this.ctx;
    const r = g.round;
    const phase = g.phase;
    const reveal = phase === 'reveal' || phase === 'over';
    const revealT = phase === 'over' ? 99 : g.phaseT;

    if (phase === 'fog') {
      this.screenSpace();
      ctx.fillStyle = 'rgba(8,16,32,0.28)';
      ctx.fillRect(0, 0, this.w, this.h);
    }
    this.mapSpace();

    if (r.objective && phase !== 'intro') this.drawRelay(ctx, r.objective, true, time);

    if (phase === 'intro') {
      if (mode === 'attract') this.text(`ROUND ${g.roundIndex + 1} · ${r.title}`, MAP_W / 2, MAP_H / 2, { size: 40, weight: 800, alpha: Math.min(1, g.phaseT * 3) });
      return;
    }

    for (let i = 0; i < r.enemies.length; i++) {
      const e = r.enemies[i];
      const color = COLORS.enemy[e.contact];
      const asked = i === r.ask;
      if (phase === 'visible') {
        this.drawTrail(e, g.roundT, color, true);
        const p = enemyPos(e, g.roundT, r.tVis);
        if (g.roundT < 0.35 && !this.reduced) {
          const k = g.roundT / 0.35;
          ctx.strokeStyle = rgba(color, 1 - k);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 16 + 50 * k, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (r.tag && g.roundT >= r.tVis - TAG_LEAD) this.drawSpeedLines(p, color, r.tag, time);
        this.drawMarker(p.x, p.y, p.angle, e, 1);
        if (r.tag && g.roundT >= r.tVis - TAG_LEAD) this.drawTag(p, r, color, time);
      } else if (phase === 'fog') {
        this.drawTrail(e, r.tVis, color, false);
        const hidT = g.roundT - r.tVis;
        const a = Math.max(0, 1 - hidT / 0.35);
        if (a > 0) this.drawMarker(e.fogPos.x, e.fogPos.y, e.fogAngle, e, a);
        if (r.enemies.length > 1 && asked) this.drawAsk(e, hidT, time);
      } else if (reveal) {
        this.drawTrail(e, r.tVis, color, false);
        this.drawHiddenPath(e, r, revealT, asked);
      }
    }

    if (phase === 'fog') this.drawRing(r, g.roundT - r.tVis, time);
    if (r.ping && g.pinged && (phase === 'fog' || phase === 'reveal')) {
      const age = g.roundT - r.ping.t + (phase === 'reveal' ? g.phaseT : 0);
      this.drawPing(r.ping, age);
    }
    if (reveal && g.current) this.drawResult(g, r, g.current, revealT, time);
    if (phase === 'fog' && this.pointer && mode === 'play') this.drawCrosshair(this.pointer.x, this.pointer.y, COLORS.player, 0.85);
  }

  drawTrail(e, t, color, live) {
    const ctx = this.ctx;
    const s = e.v0 * Math.min(t, 99);
    const pts = subPolyline(e.poly, 0, Math.min(s, e.sFog), this.tmpPts);
    if (pts.length > 1) {
      ctx.strokeStyle = rgba(color, live ? 0.22 : 0.16);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    const K = Math.floor(Math.min(s, e.sFog) / (e.v0 * TICK) + 1e-6);
    for (let k = 0; k <= K; k++) {
      const p = pointAt(e.poly, e.v0 * k * TICK);
      const a = live ? 0.3 + 0.65 * (K ? k / K : 1) : 0.55;
      ctx.fillStyle = rgba(color, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawMarker(x, y, angle, e, alpha, scale = 1) {
    const ctx = this.ctx;
    const color = COLORS.enemy[e.contact];
    const R = (BODY / 2) * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.fillStyle = rgba(color, 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, R * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0a0d12';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (e.shape === 'sq') ctx.rect(-R * 0.95, -R * 0.95, R * 1.9, R * 1.9);
    else ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // heading chevron
    ctx.fillStyle = '#1a1006';
    ctx.beginPath();
    ctx.moveTo(R * 0.75, 0);
    ctx.lineTo(-R * 0.45, -R * 0.55);
    ctx.lineTo(-R * 0.15, 0);
    ctx.lineTo(-R * 0.45, R * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(p, color, tag, time) {
    if (tag !== 'SPRINT' || this.reduced) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeStyle = rgba(color, 0.7);
    ctx.lineWidth = 3;
    const off = (time * 200) % 20;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-24 - off, i * 9);
      ctx.lineTo(-46 - off, i * 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawTag(p, r, color, time) {
    const ctx = this.ctx;
    const label = r.tag === 'SPRINT' ? `▲ SPRINT ×${r.mult}` : `▼ WALK ×${r.mult}`;
    const size = 30;
    ctx.font = `800 ${this.fontPx(size)}px ${FONT}`;
    const w = ctx.measureText(label).width + 24;
    const h = this.fontPx(size) + 14;
    let x = p.x, y = p.y - 58;
    if (y - h / 2 < 30) y = p.y + 58;
    x = Math.max(w / 2 + 24, Math.min(MAP_W - w / 2 - 24, x));
    const pulse = this.reduced ? 1 : 0.8 + 0.2 * Math.sin(time * 14);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = r.tag === 'SPRINT' ? color : '#7fb2ff';
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 1;
    this.text(label, x, y + 1, { size, weight: 800, color: '#0b0f16', outline: false });
  }

  drawAsk(e, hidT, time) {
    const ctx = this.ctx;
    const color = COLORS.enemy[e.contact];
    const pulse = this.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(time * 8);
    ctx.strokeStyle = rgba(color, 0.4 + 0.5 * pulse);
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(e.fogPos.x, e.fogPos.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawRing(r, hidT, time) {
    const ctx = this.ctx;
    const e = r.enemies[r.ask];
    const { x, y } = e.fogPos;
    const N = r.hidTicks;
    const R = Math.max(56, 36 / this.scale);
    const seg = (Math.PI * 2) / N;
    const gap = Math.min(0.12, seg * 0.25);
    const done = hidT / TICK;
    const closed = hidT >= r.tHid;
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(10, 7 / this.scale);
    for (let j = 0; j < N; j++) {
      const a0 = -Math.PI / 2 + j * seg + gap / 2;
      const a1 = -Math.PI / 2 + (j + 1) * seg - gap / 2;
      ctx.strokeStyle = 'rgba(233,239,248,0.13)';
      ctx.beginPath();
      ctx.arc(x, y, R, a0, a1);
      ctx.stroke();
      if (closed || done >= j + 1) continue;
      const f = Math.max(0, done - j);
      const left = N - j;
      ctx.strokeStyle = left <= 2 ? COLORS.perfect : COLORS.text;
      ctx.beginPath();
      ctx.arc(x, y, R, a0 + (a1 - a0) * f, a1);
      ctx.stroke();
    }
    if (closed) {
      const pulse = this.reduced ? 1 : 0.6 + 0.4 * Math.sin(time * 16);
      this.text('NOW!', x, y, { size: 32, weight: 900, color: COLORS.danger, alpha: pulse });
    } else {
      this.text(String(Math.max(1, N - Math.floor(done + 1e-6))), x, y + 1, { size: 42, weight: 900 });
    }
    this.text('LAST SEEN', x, y + R + 24, { size: 18, weight: 800, color: COLORS.dim });
  }

  drawPing(ping, age) {
    if (age < 0 || age > 1.6) return;
    const ctx = this.ctx;
    const k = age / 1.6;
    const steps = this.reduced ? 1 : 3;
    for (let i = 0; i < steps; i++) {
      const kk = Math.min(1, k * 1.4 + i * 0.12);
      ctx.strokeStyle = rgba(COLORS.ping, (1 - kk) * 0.95);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, 18 + kk * 70, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.text('STEP', ping.x, ping.y - 30 - k * 20, { size: 24, weight: 900, color: COLORS.ping, alpha: Math.max(0, 1 - k) });
  }

  drawHiddenPath(e, r, t, asked) {
    const ctx = this.ctx;
    const color = COLORS.enemy[e.contact];
    const p = easeOut(t / IMPACT_T);
    const sNow = e.sFog + (e.sTarget - e.sFog) * p;
    const pts = subPolyline(e.poly, e.sFog, sNow, this.tmpPts);
    const alpha = asked ? 1 : 0.5;
    if (pts.length > 1) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    // hidden ticks: one hollow dot per ring segment, so players see the rule
    for (let k = 1; k <= r.hidTicks; k++) {
      const s = e.sFog + e.vh * k * TICK;
      if (s > sNow + 0.5) break;
      const q = pointAt(e.poly, s);
      ctx.strokeStyle = rgba(color, 0.85 * alpha);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    const q = pointAt(e.poly, sNow);
    this.drawMarker(q.x, q.y, q.angle, e, asked ? 1 : 0.55);
  }

  drawCrosshair(x, y, color, alpha = 1) {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.moveTo(x - 26, y); ctx.lineTo(x - 8, y);
    ctx.moveTo(x + 8, y); ctx.lineTo(x + 26, y);
    ctx.moveTo(x, y - 26); ctx.lineTo(x, y - 8);
    ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 26);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawResult(g, r, res, t, time) {
    const ctx = this.ctx;
    const e = r.enemies[r.ask];
    const tgt = res.target;
    const hit = t >= IMPACT_T;
    if (hit && this.lastImpact !== res) {
      this.lastImpact = res;
      const color = res.perfect ? COLORS.perfect : COLORS.enemy[e.contact];
      const n = res.perfect ? 70 : res.grade === 'GREAT' ? 40 : res.grade === 'GOOD' ? 24 : 10;
      this.burst(tgt.x, tgt.y, color, n);
      if (res.perfect) {
        this.flash = 1;
        if (!this.reduced) this.shake = 12;
      } else if (res.grade === 'GREAT' && !this.reduced) this.shake = 4;
    }
    if (res.click) this.drawCrosshair(res.click.x, res.click.y, COLORS.player, 1);
    if (!hit) return;
    const k = t - IMPACT_T;
    // impact ring at the true position
    if (k < 0.6) {
      ctx.strokeStyle = rgba(res.perfect ? COLORS.perfect : COLORS.enemy[e.contact], 1 - k / 0.6);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y, 18 + k * 180, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (res.click) {
      // miss line
      const dl = Math.min(1, k / 0.25);
      const mx = res.click.x + (tgt.x - res.click.x) * dl;
      const my = res.click.y + (tgt.y - res.click.y) * dl;
      ctx.strokeStyle = 'rgba(233,239,248,0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(res.click.x, res.click.y);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
      if (res.dist > 40) {
        const midx = (res.click.x + tgt.x) / 2, midy = (res.click.y + tgt.y) / 2;
        this.text(`${res.bodies.toFixed(1)} bodies`, midx, midy - 20, { size: 22, weight: 800, color: COLORS.text, alpha: Math.min(1, k * 4) });
      }
      this.text('YOU', res.click.x, res.click.y + 42, { size: 20, weight: 900, color: COLORS.player });
    }
    // grade + points float up from the true position
    const rise = Math.min(1, k / 0.9);
    const dir = tgt.y < 230 ? 1 : -1; // stack labels upward, or downward near the top edge
    const x = Math.max(110, Math.min(MAP_W - 110, tgt.x));
    const py = tgt.y + dir * (60 + rise * 18);
    const gy = py + dir * 46;
    const sy = gy + dir * 40;
    const gradeColor = res.perfect ? COLORS.perfect : res.grade === 'MISS' || res.late ? COLORS.danger : COLORS.text;
    const label = res.late ? 'TOO LATE' : res.grade;
    const pop = this.reduced ? 1 : 1 + 0.35 * Math.max(0, 1 - k / 0.18);
    this.text(`+${res.gained}`, x, py, { size: 34, weight: 900, color: COLORS.perfect, alpha: Math.min(1, k * 3) });
    this.text(label, x, gy, { size: 44 * pop, weight: 900, color: gradeColor });
    if (res.bonus > 0) this.text(`STREAK ×${res.streak}  +${res.bonus}`, x, sy, { size: 22, weight: 800, color: COLORS.ping, alpha: Math.min(1, k * 2) });
    else if (res.late) this.text('click before the ring closes', x, sy, { size: 22, weight: 700, color: COLORS.dim });
    ctx.globalAlpha = 1;
  }

  // ---------- second screen: crowd heatmap ----------
  drawCrowd(round, clicks, opts = {}) {
    const ctx = this.ctx;
    const { time = 0, highlight = null, heat = null } = opts;
    const map = round.map;
    if (this.dirty || map !== this.layerMap) this.buildStatic(map);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.layer) ctx.drawImage(this.layer, 0, 0);
    else if (map) this.paintStatic(ctx, map);
    this.mapSpace(ctx, false);
    if (round.objective) this.drawRelay(ctx, round.objective, true, time);
    const e = round.enemies[round.ask];
    for (let i = 0; i < round.enemies.length; i++) {
      const en = round.enemies[i];
      this.drawTrail(en, round.tVis, COLORS.enemy[en.contact], false);
      this.drawHiddenPath(en, round, 99, i === round.ask);
    }
    if (heat) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(heat, 0, 0);
      this.mapSpace(ctx, false);
    } else this.paintHeat(ctx, clicks);
    if (round.ping) this.drawPing(round.ping, 0.3);
    if (highlight) {
      const k = (time * 1.5) % 1;
      ctx.strokeStyle = rgba(COLORS.perfect, 1 - k);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(highlight.x, highlight.y, 12 + k * 46, 0, Math.PI * 2);
      ctx.stroke();
      this.drawCrosshair(highlight.x, highlight.y, COLORS.perfect, 1);
    }
    const tp = e.targetPos;
    this.text('TRUE POSITION', tp.x, tp.y + (tp.y > 850 ? -46 : 46), { size: 18, weight: 900, color: COLORS.enemy[e.contact] });
  }

  paintHeat(ctx, clicks) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const c of clicks) {
      ctx.fillStyle = 'rgba(92,200,255,0.10)';
      ctx.beginPath();
      ctx.arc(c[0], c[1], 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = COLORS.player;
    for (const c of clicks) {
      ctx.beginPath();
      ctx.arc(c[0], c[1], 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
