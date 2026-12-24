// The art, all painted in code: soft sprites, the arena floor, the characters and the 3D words. Anything expensive is painted once into an offscreen canvas and then only copied.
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
// One colour per result, for the marks in the replay, the HUD and the big words.
export const BAND_COLOR = { head: AMBER, hit: '#7BE3B0', close: ICE, miss: '#8FA3C8', early: RED, bait: '#FF5FD2', late: '#8FA3C8' };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const pop = (t) => { const u = clamp01(t) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; }; // overshoots, settles at 1

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// The same colour, darker (k < 1).
export const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;

// All light comes from the top left. Seen from a figure that is turned by angle, it comes from here:
const LIGHT = { x: -0.64, y: -0.77 };
const lightAt = (angle) => ({ x: Math.cos(angle) * LIGHT.x + Math.sin(angle) * LIGHT.y, y: Math.cos(angle) * LIGHT.y - Math.sin(angle) * LIGHT.x });

// ---------- sprites ----------
const spriteMaker = (makeCanvas) => (size, paint) => {
  const c = makeCanvas();
  c.width = size;
  c.height = size;
  paint(c.getContext('2d'), size);
  return c;
};

export function makeSprites(makeCanvas) {
  const sprite = spriteMaker(makeCanvas);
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
    crest: puff(5, '#F1F7FF', '#BDD0EC', '#8AA2C8'),
    // CLOUD 9, the last cloud of a run: the same shapes in a strong sky blue
    puffs9: [puff(1, '#8FE6FF', '#14A9EA', '#075C9E'), puff(2, '#74DBFF', '#0B97DA', '#064F8C'), puff(3, '#A9EEFF', '#2AB6F0', '#0A6AAE')],
    base9: puff(4, '#1C9BDD', '#0A6FB4', '#053F75'),
    crest9: puff(5, '#FFFFFF', '#B4F0FF', '#4CC6F5'),
    core: radial([[0, 'rgba(9,18,46,0.9)'], [0.45, 'rgba(12,24,56,0.6)'], [1, 'rgba(14,28,62,0)']]), // the thick middle of a cloud lets no light through
    rim: radial([[0, 'rgba(226,240,255,0)'], [0.66, 'rgba(226,240,255,0)'], [0.96, 'rgba(226,240,255,0.8)'], [1, 'rgba(226,240,255,0.8)']]),
    ...floorSprites(makeCanvas),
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
const TILE = 192;
export const WELL = 152;                       // openings in the floor, with a lower deck under them
export const DECK = 240;                       // the picture of the lower deck repeats after this many pixels

function paintDeck(g, s) {
  g.fillStyle = '#030A1E';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i <= s; i += DECK / 4) {     // far-away floor lines, a big pipe, a few lamps
    g.fillStyle = i % DECK ? 'rgba(0,174,239,0.13)' : 'rgba(0,174,239,0.4)';
    g.fillRect(i, 0, 2, s);
    g.fillRect(0, i, s, 2);
  }
  for (const o of [0, DECK]) {
    const pipe = g.createLinearGradient(0, o + 84, 0, o + 116);
    pipe.addColorStop(0, '#17386B');
    pipe.addColorStop(0.3, '#2A5C9E');
    pipe.addColorStop(1, '#050F28');
    g.fillStyle = pipe;
    g.fillRect(0, o + 84, s, 32);
    for (const q of [0, DECK]) {
      const lamp = g.createRadialGradient(q + 180, o + 180, 0, q + 180, o + 180, 34);
      lamp.addColorStop(0, 'rgba(155,228,255,0.85)');
      lamp.addColorStop(0.2, 'rgba(0,174,239,0.45)');
      lamp.addColorStop(1, 'rgba(0,174,239,0)');
      g.fillStyle = lamp;
      g.fillRect(q + 146, o + 146, 68, 68);
    }
  }
}

// The bars over an opening, and the shadow its upper left edge throws into it.
function paintGrate(g, s) {
  for (const [x1, y1] of [[0, 46], [46, 0]]) {
    const lip = g.createLinearGradient(0, 0, x1, y1);
    lip.addColorStop(0, 'rgba(0,2,12,0.9)');
    lip.addColorStop(1, 'rgba(0,2,12,0)');
    g.fillStyle = lip;
    g.fillRect(0, 0, s, s);
  }
  for (let y = 24; y < s - 12; y += 36) {
    g.fillStyle = 'rgba(0,2,12,0.6)';          // shadow of the bar on the deck
    g.fillRect(0, y + 13, s, 7);
    g.fillStyle = '#0D2349';
    g.fillRect(0, y, s, 13);
    g.fillStyle = 'rgba(160,215,255,0.34)';
    g.fillRect(0, y, s, 2);
    g.fillStyle = 'rgba(0,2,12,0.6)';
    g.fillRect(0, y + 11, s, 2);
  }
  g.fillStyle = 'rgba(160,215,255,0.3)';       // the lower right edge catches the light
  g.fillRect(0, s - 3, s, 3);
  g.fillRect(s - 3, 0, 3, s);
}

export const floorSprites = (makeCanvas) => {
  const sprite = spriteMaker(makeCanvas);
  return { deck: sprite(DECK * 2, paintDeck), grate: sprite(WELL, paintGrate) };
};

export const FLOOR_PAST = 960;             // the floor goes this far past the stage, so odd-shaped screens have no hard edge
const VIGNETTE = { r0: 420, r1: 1250, a: 0.86 };

// Paints the floor and returns its openings: { x, y, alpha }. sprites: for a still picture, with the deck already in place.
export function paintArena(g, sprites = null) {
  const rng = createRng('arena');
  const wells = [];
  const x0 = -FLOOR_PAST, y0 = -FLOOR_PAST, x1 = W + FLOOR_PAST, y1 = H + FLOOR_PAST;
  const bg = g.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, '#071029');
  bg.addColorStop(0.55, '#0B1D40');
  bg.addColorStop(1, '#07112C');
  g.fillStyle = bg;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);

  const T = TILE, B = 8;                       // B: width of the bevel
  for (let x = x0; x < x1; x += T) {
    for (let y = y0; y < y1; y += T) {
      const k = rng.next();
      g.fillStyle = 'rgba(0,2,12,0.75)';       // the gap around the tile
      g.fillRect(x - 3, y, 6, T);
      g.fillRect(x, y - 3, T, 6);
      const a = 3, b = T - 3;
      const top = g.createLinearGradient(x, y, x + T, y + T); // each tile is a little brighter towards the light
      top.addColorStop(0, `rgba(120,185,255,${0.045 + (k > 0.5 ? (k - 0.5) * 0.11 : 0)})`);
      top.addColorStop(1, `rgba(0,4,20,${0.2 + (k < 0.5 ? k * 0.3 : 0)})`);
      g.fillStyle = top;
      g.fillRect(x + a, y + a, b - a, b - a);
      for (const [color, ...p] of [            // four slanted edges: lit above and left, dark below and right
        ['rgba(165,218,255,0.17)', a, a, b, a, b - B, a + B, a + B, a + B],
        ['rgba(165,218,255,0.1)', a, a, a + B, a + B, a + B, b - B, a, b],
        ['rgba(0,2,12,0.42)', b, a, b, b, b - B, b - B, b - B, a + B],
        ['rgba(0,2,12,0.58)', a, b, a + B, b - B, b - B, b - B, b, b],
      ]) {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < 8; i += 2) g.lineTo(x + p[i], y + p[i + 1]);
        g.closePath();
        g.fill();
      }
      if (k > 0.86) {                          // an opening
        const w = { x: x + (T - WELL) / 2, y: y + (T - WELL) / 2 };
        g.fillStyle = '#030A1E';
        g.fillRect(w.x - 2, w.y - 2, WELL + 4, WELL + 4);
        if (sprites) { g.drawImage(sprites.deck, 0, 0, WELL, WELL, w.x, w.y, WELL, WELL); g.drawImage(sprites.grate, w.x, w.y); }
        const far = Math.hypot(w.x + WELL / 2 - W / 2, w.y + WELL / 2 - H / 2);
        wells.push({ ...w, alpha: 1 - VIGNETTE.a * clamp01((far - VIGNETTE.r0) / (VIGNETTE.r1 - VIGNETTE.r0)) });
      } else if (k < 0.12) {                   // bolts
        for (const [bx, by] of [[24, 24], [T - 24, 24], [24, T - 24], [T - 24, T - 24]]) {
          g.fillStyle = 'rgba(0,2,14,0.7)';
          g.beginPath(); g.arc(x + bx + 2.5, y + by + 3, 6, 0, TAU); g.fill();
          const bolt = g.createRadialGradient(x + bx - 2, y + by - 2, 0, x + bx, y + by, 6);
          bolt.addColorStop(0, 'rgba(190,228,255,0.5)');
          bolt.addColorStop(1, 'rgba(60,110,170,0.25)');
          g.fillStyle = bolt;
          g.beginPath(); g.arc(x + bx, y + by, 5, 0, TAU); g.fill();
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
  const v = g.createRadialGradient(W / 2, H / 2, VIGNETTE.r0, W / 2, H / 2, VIGNETTE.r1);
  v.addColorStop(0, 'rgba(3,7,20,0)');
  v.addColorStop(1, `rgba(3,7,20,${VIGNETTE.a})`);
  g.fillStyle = v;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  return wells;
}

// ---------- character seen from above, facing +x ----------
const TEAMS = {
  orange: { main: ORANGE, light: AMBER, mid: '#C9520B', dark: '#6E2803', deep: '#3A1402', visor: '#FFF3DC', glow: 'orange' },
  sky: { main: '#0A9BD8', light: ICE, mid: '#0A76A8', dark: '#063F60', deep: '#031F33', visor: '#FFFFFF', glow: 'sky' },
};

// What lies under a figure: a shadow thrown away from the light, a darker one where it stands, and its glow.
// Without a shadow (the shimmer through the smoke) the glow keeps its full size, so it is as easy to see as ever.
function under(ctx, sprites, glowName, x, y, scale, alpha, glow, shadow) {
  if (shadow) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.7;
    ctx.translate(x + 26 * scale, y + 31 * scale);
    ctx.rotate(Math.atan2(-LIGHT.y, -LIGHT.x));
    ctx.drawImage(sprites.shadow, -70 * scale, -43 * scale, 140 * scale, 86 * scale);
    ctx.restore();
    ctx.globalAlpha = alpha * 0.9;
    ctx.drawImage(sprites.shadow, x + (7 - 46) * scale, y + (9 - 46) * scale, 92 * scale, 92 * scale);
  }
  if (!glow) return;
  const r = (shadow ? 100 : 125) * scale;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = (shadow ? 0.55 : 0.7) * alpha * glow;
  ctx.drawImage(sprites[glowName], x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over';
}

// Makes an ellipse look round: a dark crescent on the far side of the light and a thin bright one towards it.
function roundEdge(ctx, x, y, rx, ry, l, dark, light) {
  for (const [k, w, span, color] of [[-1, 0.4, 0.95, dark], [-1, 0.2, 1.4, dark], [1, 0.14, 0.85, light]]) {
    const lw = rx * w;
    const t = Math.atan2(k * l.y * ry, k * l.x * rx);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.ellipse(x, y, rx - lw / 2, ry - lw / 2, 0, t - span, t + span);
    ctx.stroke();
  }
}

// walk: stride phase in radians, or null when standing still.
export function drawFigure(ctx, sprites, x, y, angle, scale, { team = 'orange', walk = null, alpha = 1, glow = 1, shadow = true } = {}) {
  const c = TEAMS[team];
  const step = walk === null ? 0 : Math.sin(walk);
  const l = lightAt(angle);
  const dark = rgba(c.deep, 0.5), bright = 'rgba(255,255,255,0.75)';
  ctx.save();
  under(ctx, sprites, c.glow, x, y, scale, alpha, glow, shadow);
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

  if (shadow) {                                // the side of the body: it has a height
    ctx.fillStyle = c.deep;
    ctx.beginPath(); ctx.ellipse(-1 - l.x * 5, -l.y * 5, 17, 32, 0, 0, TAU); ctx.fill();
  }
  const body = ctx.createLinearGradient(l.x * 26, l.y * 26, -l.x * 26, -l.y * 26);
  body.addColorStop(0, c.light);
  body.addColorStop(0.38, c.main);
  body.addColorStop(0.75, c.mid);
  body.addColorStop(1, c.dark);
  ctx.fillStyle = body;                        // torso
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(-1, 0, 16, 27, 0, 0, TAU); ctx.fill(); ctx.stroke();
  roundEdge(ctx, -1, 0, 15, 26, l, dark, bright);
  for (const side of [-1, 1]) {                // shoulder pads
    const pad = ctx.createRadialGradient(l.x * 5, side * 23 + l.y * 4, 0, 0, side * 23, 13);
    pad.addColorStop(0, c.light);
    pad.addColorStop(0.5, c.main);
    pad.addColorStop(1, c.dark);
    ctx.fillStyle = pad;
    ctx.strokeStyle = c.deep;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, side * 23, 12, 9.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.strokeStyle = c.light;                   // rim light along the front
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 32, 0, -1.25, 1.25); ctx.stroke();

  if (shadow) {                                // the head stands above the shoulders
    ctx.fillStyle = rgba(c.deep, 0.6);
    ctx.beginPath(); ctx.arc(3 - l.x * 5, -l.y * 5, 14.5, 0, TAU); ctx.fill();
  }
  const helm = ctx.createRadialGradient(3 + l.x * 6, l.y * 6, 1, 3, 0, 15);
  helm.addColorStop(0, WHITE);
  helm.addColorStop(0.28, c.light);
  helm.addColorStop(0.7, c.main);
  helm.addColorStop(1, c.dark);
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
  under(ctx, sprites, 'orange', x, y, scale, alpha, glow, shadow);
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
  const l = lightAt(angle);
  const shell = ctx.createRadialGradient(-5 + l.x * 11, l.y * 9, 1, -5, 0, 28);
  shell.addColorStop(0, WHITE);
  shell.addColorStop(0.2, c.light);
  shell.addColorStop(0.6, c.main);
  shell.addColorStop(1, c.dark);
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 3;
  ctx.fillStyle = c.dark;                      // head
  ctx.beginPath(); ctx.arc(22, 0, 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shell;
  ctx.beginPath(); ctx.ellipse(-5, 0, 26, 21, 0, 0, TAU); ctx.fill(); ctx.stroke();
  roundEdge(ctx, -5, 0, 25, 20, l, rgba(c.deep, 0.45), 'rgba(255,255,255,0.7)');
  ctx.strokeStyle = c.deep;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-31, 0); ctx.stroke(); // wing split
  ctx.fillStyle = c.deep;                      // spots
  ctx.beginPath();
  for (const [sx, sy, r] of [[4, 9, 4], [-13, 10, 5], [4, -9, 4], [-13, -10, 5]]) { ctx.moveTo(sx + r, sy); ctx.arc(sx, sy, r, 0, TAU); }
  ctx.fill();
  ctx.fillStyle = WHITE;                       // eyes
  ctx.beginPath(); ctx.arc(27, -6, 3.6, 0, TAU); ctx.arc(27, 6, 3.6, 0, TAU); ctx.fill();
  ctx.restore();
}

// A hollow runner without a weapon: the decoy, and the marker where an enemy was last seen.
export function drawOutline(ctx, x, y, angle, scale, { walk = null, color = ORANGE, alpha = 1, dash = null, fill = 'rgba(4,9,26,0.55)' } = {}) {
  const step = walk === null ? 0.5 : Math.sin(walk);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = fill;
  if (dash) ctx.setLineDash(dash);
  for (const side of [-1, 1]) {
    const f = step * side * 20;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(f + 5, side * 12, 13, 7, 0, 0, TAU); ctx.fill(); ctx.stroke();   // foot
    ctx.beginPath(); ctx.ellipse(-f * 0.8 + 6, side * 29, 11, 5.5, 0, 0, TAU); ctx.fill(); ctx.stroke(); // empty hand, swinging against it
  }
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(-1, 0, 16, 27, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(3, 0, 13, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ---------- 3D words: a soft shadow, extruded sides, a lit face with a bevel. Painted once per word ----------
export const WORD_PX = 360;
export function paintWord(makeCanvas, text, color, px = WORD_PX) {
  const k = px / WORD_PX;
  const font = `italic 700 ${px}px ${FONT}`;
  const canvas = (w, h) => {
    const c = makeCanvas();
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    return { c, g };
  };
  const w = Math.ceil(canvas(1, 1).g.measureText(text).width + px * 0.6), h = Math.ceil(px * 1.5);
  const { c, g } = canvas(w, h);
  const x = w / 2 - 8 * k, y = h / 2 - 8 * k;
  const base = color === WHITE || color === ICE ? '#1583C4' : color === AMBER ? ORANGE : color; // colour of the sides
  const D = Math.round(30 * k);                // depth
  g.lineWidth = 34 * k;
  g.strokeStyle = 'rgba(2,6,20,0.92)';
  g.shadowColor = 'rgba(0,2,12,0.85)';
  g.shadowBlur = 30 * k;
  g.shadowOffsetX = 24 * k;
  g.shadowOffsetY = 32 * k;
  g.strokeText(text, x + 10 * k, y + 14 * k);
  g.shadowColor = 'rgba(0,0,0,0)';
  for (let i = D; i > 0; i -= 2) {             // the sides, back to front: darker the deeper
    g.fillStyle = shade(base, 0.3 + 0.42 * (1 - i / D));
    g.fillText(text, x + i * 0.75, y + i);
  }
  const face = g.createLinearGradient(0, y - px * 0.38, 0, y + px * 0.38);
  face.addColorStop(0, color === WHITE ? '#F4FBFF' : '#FFF6EC');
  face.addColorStop(0.42, color === WHITE ? '#D9F0FF' : color);
  face.addColorStop(1, color === WHITE ? '#7DBFE8' : color === AMBER ? ORANGE : shade(color, 0.72));
  g.lineWidth = 5 * k;                         // rim first, face on top, so only the outside edge shows
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.strokeText(text, x, y);
  g.fillStyle = face;
  g.fillText(text, x, y);
  // The bevel: what is left of the letters after cutting out a shifted copy is their edge on one side.
  for (const [d, fill] of [[-9 * k, rgba(shade(base, 0.45), 0.6)], [8 * k, 'rgba(255,255,255,0.95)']]) {
    const e = canvas(w, h);
    e.g.fillStyle = fill;
    e.g.fillText(text, x, y);
    e.g.globalCompositeOperation = 'destination-out';
    e.g.fillStyle = WHITE;
    e.g.fillText(text, x + d * 0.8, y + d);
    g.drawImage(e.c, 0, 0);
  }
  return { canvas: c, px };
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
