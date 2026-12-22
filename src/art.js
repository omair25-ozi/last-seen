// The art, all painted in code: soft sprites, the arena floor, the HOLD wall, the characters and the
// 3D words. Anything expensive is painted once into an offscreen canvas and then only copied.
import { W, H, TOP_BAR } from './config.js';
import { createRng } from './rng.js';

export const FONT = 'Bahnschrift, "DIN Alternate", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
export const SKY = '#00AEEF';
export const ICE = '#9BE4FF';
export const ORANGE = '#FF7A1A';
export const AMBER = '#FFC37A';
export const RED = '#FF4D5E';
export const WHITE = '#FFFFFF';
export const TAU = Math.PI * 2;
export const WALL_X = 1090;              // HOLD: the corner the enemy peeks from

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const pop = (t) => { const u = clamp01(t) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }; // overshoots, settles at 1

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------- sprites ----------
export function makeSprites(makeCanvas) {
  const sprite = (size, paint) => {
    const c = makeCanvas();
    c.width = size;
    c.height = size;
    paint(c.getContext('2d'), size);
    return c;
  };
  const radial = (stops) => sprite(256, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [at, color] of stops) r.addColorStop(at, color);
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  const glow = (hex) => radial([[0, rgba(hex, 0.85)], [0.25, rgba(hex, 0.4)], [0.6, rgba(hex, 0.1)], [1, rgba(hex, 0)]]);
  // One puff = many small soft blobs, bright towards the top left where the light comes from.
  const puff = (seed, light, mid, dark) => sprite(256, (g, s) => {
    const rng = createRng(`puff${seed}`);
    const blob = (x, y, r, hex, a) => {
      const p = g.createRadialGradient(x, y, 0, x, y, r);
      p.addColorStop(0, rgba(hex, a));
      p.addColorStop(0.55, rgba(hex, a * 0.55));
      p.addColorStop(1, rgba(hex, 0));
      g.fillStyle = p;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    blob(s / 2, s / 2, s * 0.47, dark, 0.95);
    for (let i = 0; i < 34; i++) {
      const a = rng.range(0, TAU);
      const d = Math.sqrt(rng.next());
      const lit = 0.5 - (Math.cos(a) * 0.6 + Math.sin(a) * 0.8) * d * 0.55 + rng.range(-0.15, 0.15);
      blob(s / 2 + Math.cos(a) * d * s * 0.28, s / 2 + Math.sin(a) * d * s * 0.28, rng.range(s * 0.07, s * 0.19),
        lit > 0.66 ? light : lit > 0.38 ? mid : dark, rng.range(0.25, 0.55));
    }
  });
  return {
    orange: glow(ORANGE), sky: glow(SKY), white: glow(WHITE), red: glow(RED),
    shadow: radial([[0, 'rgba(1,3,12,0.85)'], [0.5, 'rgba(1,3,12,0.5)'], [1, 'rgba(1,3,12,0)']]),
    beam: radial([[0, 'rgba(60,150,230,0.5)'], [0.5, 'rgba(40,110,200,0.16)'], [1, 'rgba(20,60,140,0)']]),
    puffs: [puff(1, '#B9CBE6', '#7F98BF', '#3D5379'), puff(2, '#A9BEDD', '#708BB4', '#34496E'), puff(3, '#C8D8EE', '#8AA2C8', '#475E86')],
    base: puff(4, '#6F8AB3', '#4C658F', '#283B5D'),
    code: ['{ }', '=>', '</>', '&&', '0x1F', 'null', '();', '!=', '//'].map((text) => sprite(128, (g, s) => { // DEBUG MODE smoke
      g.font = '700 44px Consolas, "Courier New", monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#DCEBFF';
      g.fillText(text, s / 2, s / 2);
    })),
  };
}

// ---------- arena floor (g is already in stage space) ----------
export function paintArena(g) {
  const rng = createRng('arena');
  const x0 = -960, y0 = -960, x1 = W + 960, y1 = H + 960; // past the stage, so odd-shaped screens have no hard edge
  const bg = g.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, '#071029');
  bg.addColorStop(0.55, '#0B1D40');
  bg.addColorStop(1, '#07112C');
  g.fillStyle = bg;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);

  const T = 192;
  for (let x = x0; x < x1; x += T) {
    for (let y = y0; y < y1; y += T) {
      const k = rng.next();
      g.fillStyle = k < 0.5 ? `rgba(0,8,30,${0.05 + k * 0.4})` : `rgba(80,150,230,${(k - 0.5) * 0.11})`;
      g.fillRect(x + 3, y + 3, T - 6, T - 6);
      g.fillStyle = 'rgba(160,215,255,0.075)'; // lit edges: top and left
      g.fillRect(x + 3, y + 3, T - 6, 2.5);
      g.fillRect(x + 3, y + 3, 2.5, T - 6);
      g.fillStyle = 'rgba(0,2,12,0.5)';        // shaded edges: bottom and right
      g.fillRect(x + 3, y + T - 6, T - 6, 3);
      g.fillRect(x + T - 6, y + 3, 3, T - 6);
      if (k > 0.86) {                          // vent grille
        for (let i = 0; i < 6; i++) {
          g.fillStyle = 'rgba(0,2,14,0.5)';
          g.fillRect(x + 40, y + 48 + i * 17, T - 80, 8);
          g.fillStyle = 'rgba(140,205,255,0.07)';
          g.fillRect(x + 40, y + 56 + i * 17, T - 80, 1.5);
        }
      } else if (k < 0.12) {                   // bolts
        for (const [bx, by] of [[20, 20], [T - 20, 20], [20, T - 20], [T - 20, T - 20]]) {
          g.fillStyle = 'rgba(0,2,14,0.6)';
          g.beginPath(); g.arc(x + bx + 1.5, y + by + 1.5, 5, 0, TAU); g.fill();
          g.fillStyle = 'rgba(140,200,255,0.16)';
          g.beginPath(); g.arc(x + bx, y + by, 4, 0, TAU); g.fill();
        }
      }
    }
  }
  g.lineCap = 'round';                         // scuff marks
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0, W), y = rng.range(TOP_BAR, H), a = rng.range(0, TAU), r = rng.range(40, 240);
    g.strokeStyle = rng.chance(0.6) ? `rgba(0,2,12,${rng.range(0.1, 0.3)})` : `rgba(170,215,255,${rng.range(0.02, 0.055)})`;
    g.lineWidth = rng.range(1.5, 6);
    g.beginPath();
    g.arc(x, y, r, a, a + rng.range(0.1, 0.5));
    g.stroke();
  }
  g.lineCap = 'butt';
  for (let i = -5; i <= 15; i++) {             // neon grid
    g.strokeStyle = i % 2 ? 'rgba(0,174,239,0.07)' : 'rgba(0,174,239,0.2)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(i * T, y0); g.lineTo(i * T, y1);
    g.moveTo(x0, i * T); g.lineTo(x1, i * T);
    g.stroke();
  }
  g.strokeStyle = 'rgba(155,228,255,0.4)';
  g.lineWidth = 3;
  for (let x = 0; x <= W; x += T * 2) {
    for (let y = 0; y <= H; y += T * 2) {
      g.beginPath();
      g.moveTo(x - 10, y); g.lineTo(x + 10, y);
      g.moveTo(x, y - 10); g.lineTo(x, y + 10);
      g.stroke();
    }
  }
  g.strokeStyle = 'rgba(0,174,239,0.13)';      // painted centre mark
  g.lineWidth = 7;
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.arc(W / 2, H * 0.55, 330, i * TAU / 4 + 0.14, (i + 1) * TAU / 4 - 0.14); g.stroke();
  }
  g.lineWidth = 3;
  g.beginPath(); g.arc(W / 2, H * 0.55, 210, 0, TAU); g.stroke();
  const v = g.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 1250);
  v.addColorStop(0, 'rgba(3,7,20,0)');
  v.addColorStop(1, 'rgba(3,7,20,0.86)');
  g.fillStyle = v;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
}

// The HOLD wall: a raised slab with a bevelled, lit edge and a shadow on the floor in front of it.
export function paintWall(g) {
  const right = W + 960;
  const cast = g.createLinearGradient(WALL_X - 90, 0, WALL_X, 0);
  cast.addColorStop(0, 'rgba(0,2,12,0)');
  cast.addColorStop(1, 'rgba(0,2,12,0.6)');
  g.fillStyle = cast;
  g.fillRect(WALL_X - 90, -960, 90, H + 1920);
  const wall = g.createLinearGradient(WALL_X, 0, W, H);
  wall.addColorStop(0, '#1C3D76');
  wall.addColorStop(0.3, '#122A57');
  wall.addColorStop(1, '#0A1838');
  g.fillStyle = wall;
  g.fillRect(WALL_X, -960, right - WALL_X, H + 1920);
  const bevel = g.createLinearGradient(WALL_X, 0, WALL_X + 34, 0);
  bevel.addColorStop(0, '#CFF2FF');
  bevel.addColorStop(0.16, '#58C6F2');
  bevel.addColorStop(0.3, '#2A6FB0');
  bevel.addColorStop(1, '#17386C');
  g.fillStyle = bevel;
  g.fillRect(WALL_X, -960, 34, H + 1920);
  g.fillStyle = 'rgba(0,2,14,0.55)';
  g.fillRect(WALL_X + 34, -960, 5, H + 1920);
  const px = WALL_X + 78, pw = W - 40 - px;
  for (let i = 0; i < 3; i++) {                // sunk panels
    const y = TOP_BAR + 36 + i * 316, h = 280;
    const p = g.createLinearGradient(px, y, px + pw, y + h);
    p.addColorStop(0, '#0B1A3B');
    p.addColorStop(1, '#102750');
    g.fillStyle = p;
    g.fillRect(px, y, pw, h);
    g.save();
    g.beginPath(); g.rect(px, y, pw, h); g.clip();
    g.strokeStyle = 'rgba(0,174,239,0.06)';
    g.lineWidth = 20;
    g.beginPath();
    for (let x = px - 200; x < px + pw + 300; x += 84) { g.moveTo(x + 150, y); g.lineTo(x, y + h); }
    g.stroke();
    g.restore();
    g.fillStyle = 'rgba(0,2,14,0.65)';
    g.fillRect(px, y, pw, 6); g.fillRect(px, y, 6, h);
    g.fillStyle = 'rgba(155,228,255,0.24)';
    g.fillRect(px, y + h - 4, pw, 4); g.fillRect(px + pw - 4, y, 4, h);
    g.fillStyle = 'rgba(0,174,239,0.85)';
    g.fillRect(px + 26, y + h - 34, 90, 7);
  }
}

// ---------- character seen from above, facing +x ----------
const TEAMS = {
  orange: { main: ORANGE, light: AMBER, mid: '#C9520B', dark: '#6E2803', deep: '#3A1402', visor: '#FFF3DC', glow: 'orange' },
  sky: { main: '#0A9BD8', light: ICE, mid: '#0A76A8', dark: '#063F60', deep: '#031F33', visor: '#FFFFFF', glow: 'sky' },
};

// walk: stride phase in radians, or null when standing still.
export function drawFigure(ctx, sprites, x, y, angle, scale, { team = 'orange', walk = null, alpha = 1, glow = 1, shadow = true } = {}) {
  const c = TEAMS[team];
  const step = walk === null ? 0 : Math.sin(walk);
  ctx.save();
  if (shadow) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(sprites.shadow, x + 13 * scale - 52 * scale, y + 17 * scale - 52 * scale, 104 * scale, 104 * scale);
  }
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.7 * alpha * glow;
    ctx.drawImage(sprites[c.glow], x - 125 * scale, y - 125 * scale, 250 * scale, 250 * scale);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const side of [-1, 1]) {                // legs swing under the body
    const f = step * side * 20;
    ctx.strokeStyle = c.deep;
    ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(-3, side * 11); ctx.lineTo(f, side * 12); ctx.stroke();
    ctx.fillStyle = c.dark;
    ctx.beginPath(); ctx.ellipse(f + 5, side * 12, 13, 7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.rotate(step * 0.13);                     // shoulders counter-swing
  ctx.fillStyle = c.deep;                      // backpack
  ctx.beginPath(); ctx.rect(-26, -13, 16, 26); ctx.fill();
  ctx.strokeStyle = c.mid;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#0A0F22';                   // launcher: stock, body, barrel
  ctx.fillRect(12, 1, 16, 7);
  ctx.fillRect(24, -1, 24, 10);
  ctx.fillRect(46, 1.5, 20, 5);
  ctx.fillRect(34, 8, 6, 9);
  ctx.fillStyle = 'rgba(200,225,255,0.55)';
  ctx.fillRect(24, -1, 24, 2);
  ctx.fillRect(46, 1.5, 20, 1.2);
  ctx.fillStyle = c.light;
  ctx.fillRect(62, 1, 4, 6);

  for (const [w, color] of [[13, c.deep], [9.5, c.mid]]) { // arms holding it
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(3, -23); ctx.lineTo(24, -20); ctx.lineTo(41, -1);
    ctx.moveTo(3, 23); ctx.lineTo(20, 22); ctx.lineTo(29, 8);
    ctx.stroke();
  }
  ctx.fillStyle = c.light;                     // gloves
  ctx.beginPath(); ctx.arc(41, 1, 5.5, 0, TAU); ctx.arc(29, 8, 5.5, 0, TAU); ctx.fill();

  const body = ctx.createLinearGradient(-16, -28, 14, 28);
  body.addColorStop(0, c.light);
  body.addColorStop(0.35, c.main);
  body.addColorStop(1, c.mid);
  ctx.fillStyle = body;                        // torso
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(-1, 0, 16, 27, 0, 0, TAU); ctx.fill(); ctx.stroke();
  for (const side of [-1, 1]) {                // shoulder pads
    ctx.fillStyle = side < 0 ? c.light : c.main;
    ctx.beginPath(); ctx.ellipse(0, side * 23, 12, 9.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = c.light;                   // rim light along the front
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 32, 0, -1.25, 1.25); ctx.stroke();

  const helm = ctx.createRadialGradient(-1, -5, 1, 3, 0, 15);
  helm.addColorStop(0, WHITE);
  helm.addColorStop(0.3, c.light);
  helm.addColorStop(1, c.mid);
  ctx.fillStyle = helm;
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(3, 0, 13.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c.deep;                      // visor shows where it looks
  ctx.beginPath(); ctx.arc(3, 0, 13.5, -0.95, 0.95); ctx.arc(-1, 0, 11, 0.8, -0.8, true); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = c.visor;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(2, 0, 12, -0.62, 0.62); ctx.stroke();
  ctx.restore();
}

// DEBUG MODE enemy: a scuttling bug with the same size, facing and options as drawFigure.
export function drawBug(ctx, sprites, x, y, angle, scale, { walk = null, alpha = 1, glow = 1, shadow = true } = {}) {
  const c = TEAMS.orange;
  ctx.save();
  if (shadow) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(sprites.shadow, x + 13 * scale - 52 * scale, y + 17 * scale - 52 * scale, 104 * scale, 104 * scale);
  }
  if (glow) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.7 * alpha * glow;
    ctx.drawImage(sprites.orange, x - 125 * scale, y - 125 * scale, 250 * scale, 250 * scale);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [w, color] of [[8, c.deep], [4, c.light]]) { // six legs, moving three and three
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        const swing = walk === null ? 0 : Math.sin(walk * 1.6 + (i + side) * Math.PI) * 7;
        ctx.moveTo(i * 10, side * 12);
        ctx.lineTo(i * 15 + swing * 0.5, side * 27);
        ctx.lineTo(i * 23 + swing, side * 38);
      }
    }
    for (const side of [-1, 1]) {        // feelers
      ctx.moveTo(26, side * 5);
      ctx.quadraticCurveTo(40, side * 8, 50, side * 18);
    }
    ctx.stroke();
  }
  const shell = ctx.createLinearGradient(-20, -24, 14, 24);
  shell.addColorStop(0, c.light);
  shell.addColorStop(0.4, c.main);
  shell.addColorStop(1, c.mid);
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 3;
  ctx.fillStyle = c.dark;                      // head
  ctx.beginPath(); ctx.arc(22, 0, 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shell;
  ctx.beginPath(); ctx.ellipse(-5, 0, 26, 21, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-31, 0); ctx.stroke(); // wing split
  ctx.fillStyle = c.deep;                      // spots
  ctx.beginPath();
  for (const [sx, sy, r] of [[4, 9, 4], [-13, 10, 5], [4, -9, 4], [-13, -10, 5]]) { ctx.moveTo(sx + r, sy); ctx.arc(sx, sy, r, 0, TAU); }
  ctx.fill();
  ctx.fillStyle = WHITE;                       // eyes
  ctx.beginPath(); ctx.arc(27, -6, 3.6, 0, TAU); ctx.arc(27, 6, 3.6, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------- 3D words: extruded letters with a lit face, painted once per word ----------
const WORD_PX = 360;
export function paintWord(makeCanvas, text, color) {
  const c = makeCanvas();
  const g = c.getContext('2d');
  const font = `italic 700 ${WORD_PX}px ${FONT}`;
  g.font = font;
  c.width = Math.ceil(g.measureText(text).width + WORD_PX * 0.5);
  c.height = Math.ceil(WORD_PX * 1.4);
  g.font = font;                               // resizing a canvas resets its state
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const x = c.width / 2 - 8, y = c.height / 2 - 8;
  g.lineWidth = 34;
  g.strokeStyle = 'rgba(2,6,20,0.9)';
  g.strokeText(text, x + 9, y + 11);
  const side = color === WHITE ? ['#0A4C86', '#0E77B8'] : ['#7A2A02', '#B94B08'];
  for (let i = 22; i > 0; i--) {               // the sides, back to front
    g.fillStyle = i > 11 ? side[0] : side[1];
    g.fillText(text, x + i * 0.8, y + i);
  }
  const face = g.createLinearGradient(0, y - WORD_PX * 0.38, 0, y + WORD_PX * 0.38);
  face.addColorStop(0, WHITE);
  face.addColorStop(0.45, color === WHITE ? '#E6F6FF' : color);
  face.addColorStop(1, color === WHITE ? '#8FCBEE' : ORANGE);
  g.lineWidth = 7;                             // rim first, face on top, so only the outside edge shows
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.strokeText(text, x, y);
  g.fillStyle = face;
  g.fillText(text, x, y);
  return { canvas: c, px: WORD_PX };
}

// A pointing hand for the ghost demo; the fingertip is at 0, 0.
export function drawHand(ctx, x, y, press) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  const k = 1.9 - 0.3 * press;
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, 6);
  ctx.quadraticCurveTo(0, -5, 6, 6);           // index finger
  ctx.lineTo(7, 32);
  ctx.quadraticCurveTo(13, 25, 18, 33);        // knuckles
  ctx.quadraticCurveTo(24, 28, 28, 37);
  ctx.quadraticCurveTo(35, 34, 37, 44);
  ctx.lineTo(35, 64);
  ctx.quadraticCurveTo(32, 76, 28, 84);
  ctx.lineTo(1, 84);
  ctx.quadraticCurveTo(-8, 70, -20, 56);       // palm and thumb
  ctx.quadraticCurveTo(-24, 45, -14, 47);
  ctx.lineTo(-6, 54);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.strokeStyle = 'rgba(4,12,36,0.9)';
  ctx.lineWidth = 4;
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(7, 32); ctx.lineTo(8, 48);
  ctx.moveTo(18, 33); ctx.lineTo(18, 48);
  ctx.moveTo(28, 37); ctx.lineTo(27, 50);
  ctx.stroke();
  ctx.restore();
}
