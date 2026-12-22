// Where the big words stand: 3-2-1, SHOOT NOW! and every result word (HEADSHOT ... TOO LATE).
// Before the smoke is gone: never on the smoke or on the LAST SEEN marker. First choice is the top of the screen; when
// the cloud reaches up there, the free place below it; if the cloud fills both, the best free place beside it. The
// answer depends only on the cloud and on what the player has already seen, so it gives nothing away.
// Once the truth is out: beside the enemy, never on it, on its hidden path or on the shot.
import { W, H, TOP_BAR } from './config.js';
import { enemyAt, decoyAt, hiddenPath } from './smoke.js';

const EDGE = 105;                         // drawn smoke reaches this far past the outermost puff centres
const SHAPES = [{ lines: 1, w: 5.95, h: 0.86, cost: 0 }, { lines: 2, w: 3.35, h: 1.76, cost: 150 }]; // box of the words, x their size
const STEP = 40;
export const PLAY_AREA = { x0: 24, x1: W - 24, y0: TOP_BAR + 14, y1: H - 24, sizes: [205, 185, 165, 145, 125, 105] };
export const DEMO_AREA = { ...PLAY_AREA, y1: 920 };                                      // WATCH stands below
export const RISE = 46;                   // result words float up this far while they fade
const GROW = 1.04;                        // and are this much bigger for a moment when they pop up
const HIGH = 0.92;                        // height of a line of capitals with its 3D sides, x its size
const WIDE = { HEADSHOT: 5.5, HIT: 2, CLOSE: 3.4, MISS: 2.65, 'TOO EARLY': 5.5, 'TOO LATE': 4.75, BAITED: 3.65 }; // drawn width, x size
const SIZE = { head: 150, bait: 190, early: 150, late: 150 };                            // the others: 120
export const POINTS_PX = 72, STREAK_PX = 104;
const LINE = 0.72;                        // from the middle of the word to the middle of the points under it: 0.5 of each, less air

// The ellipse the drawn cloud stays inside.
export const cloudShape = ({ x, y, a, b, rot }) => ({ x, y, rot, a: a * 0.88 + EDGE, b: b * 0.84 + EDGE });

// Does a box around cx, cy stay clear of the ellipse? Exact: in the ellipse's own axes it is a unit circle.
export function boxClear(e, cx, cy, w, h) {
  const c = Math.cos(e.rot), s = Math.sin(e.rot);
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const dx = cx + (i * w) / 2 - e.x, dy = cy + (j * h) / 2 - e.y;
    return [(dx * c + dy * s) / e.a, (dy * c - dx * s) / e.b];
  });
  let inside = true;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = p[i], [bx, by] = p[(i + 1) % 4];
    const ex = bx - ax, ey = by - ay;
    const u = Math.max(0, Math.min(1, -(ax * ex + ay * ey) / (ex * ex + ey * ey)));
    if (Math.hypot(ax + ex * u, ay + ey * u) < 1) return false;
    if (ax * by - ay * bx < 0) inside = false;
  }
  return !inside;
}

// Does a box stay clear of these spots? Each is { x, y, rx, ry }: a small box of its own.
const boxOff = (spots, cx, cy, w, h) => spots.every((p) => Math.abs(p.x - cx) >= w / 2 + p.rx || Math.abs(p.y - cy) >= h / 2 + p.ry);
const spot = (p, rx, ry = rx) => ({ x: p.x, y: p.y, rx, ry });

// The LAST SEEN marker with its name under it.
function markOf(read, tm) {
  const p = enemyAt(read, tm.watch - 0.12);
  return { x: Math.max(120, Math.min(W - 120, p.x)), y: p.y + 25, rx: 110, ry: 80 };
}

// The free place with the lowest cost for a box of w x h, or null.
function cheapest(area, w, h, free, cost) {
  const x0 = area.x0 + w / 2, x1 = area.x1 - w / 2, y0 = area.y0 + h / 2, y1 = area.y1 - h / 2;
  const nx = Math.ceil((x1 - x0) / STEP), ny = Math.ceil((y1 - y0) / STEP);
  let best = null;
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / (ny || 1);
      const c = cost(x, y);
      if ((!best || c < best.cost) && free(x, y, w, h)) best = { x, y, cost: c };
    }
  }
  return best;
}

// 3-2-1 and SHOOT NOW!: { x, y, size, lines, w, h }.
export function calloutSpot(read, tm, area = PLAY_AREA) {
  const cloud = cloudShape(read.smoke);
  const mark = [markOf(read, tm)];
  const free = (x, y, w, h) => boxOff(mark, x, y, w, h) && boxClear(cloud, x, y, w, h);
  for (const size of area.sizes) {
    let best = null;
    for (const { lines, w: kw, h: kh, cost } of SHAPES) {
      const w = kw * size, h = kh * size;
      if (lines === 1 && free(W / 2, 260, w, h)) return { x: W / 2, y: 260, size, lines, w, h };
      const at = cheapest(area, w, h, free, (x, y) => Math.hypot(x - W / 2, y - H / 2) + cost + (y < cloud.y ? 400 : 0)); // near the middle, rather below than above
      if (at && (!best || at.cost < best.cost)) best = { ...at, size, lines, w, h };
    }
    if (best) return best;
  }
  return null;
}

// Everything the truth shows after the smoke is gone: the marker, the hidden path, the enemy, the shot and the line to it.
function truthSpots(o, read, tm, truthAt) {
  const enemy = { x: o.tx, y: o.ty };
  const all = [markOf(read, tm), spot(enemy, 85), ...hiddenPath(read, tm.watch, truthAt, 40).map((p) => spot(p, 22))];
  if (o.error !== null) {
    all.push(spot(o, 40));
    for (let i = 1; i < 12; i++) all.push(spot({ x: o.x + ((o.tx - o.x) * i) / 12, y: o.y + ((o.ty - o.y) * i) / 12 }, 14));
  }
  return all;
}

// The result word of a shot or a reveal (o: the event), rt: read time of the shot, truthAt: read time it is scored against.
// { x, y, size, box } plus points: { x, y } and streak: { x, y } when they are shown too. box is all the space the words
// use while they are on the screen, their way up included.
export function resultSpot(o, read, tm, { rt = 0, truthAt = 0, area = PLAY_AREA, points = false } = {}) {
  const big = SIZE[o.band] || 120;
  const kw = WIDE[o.label] * GROW;
  const smoky = o.band === 'early' || o.band === 'bait' || o.band === 'late'; // the cloud is still there, or was the last thing to look at
  const around = smoky ? [markOf(read, tm)] : truthSpots(o, read, tm, truthAt);
  let free, near;
  if (smoky) {
    const cloud = cloudShape(read.smoke);
    for (let t = rt; o.band === 'early' && t < tm.watch; t += 0.05) around.push(spot(enemyAt(read, t), 85)); // it is still running in the open
    for (let t = rt; o.band === 'bait' && t <= read.decoy.end; t += 0.05) around.push(spot(decoyAt(read, t), 85));
    free = (x, y, w, h) => boxOff(around, x, y, w, h) && boxClear(cloud, x, y, w, h);
    near = calloutSpot(read, tm, area) || { x: W / 2, y: 260 };              // where 3-2-1 and SHOOT NOW! stand
  } else {
    free = (x, y, w, h) => boxOff(around, x, y, w, h);
    near = { x: o.tx, y: o.ty };
  }
  for (let size = big; size >= 60; size -= 10) {
    const under = points ? size * LINE + POINTS_PX * 0.5 : 0;                // the points stand under the word
    const w = kw * size, top = size * HIGH * GROW * 0.5, bottom = points ? under + POINTS_PX * 0.5 : top;
    const h = RISE + top + bottom, mid = (bottom - top - RISE) / 2;         // from the word's own middle to the middle of the box
    const at = cheapest(area, w, h, free, (x, y) => Math.hypot(x - near.x, y - mid - near.y));
    if (!at) continue;
    const out = { x: at.x, y: at.y - mid, size, box: { x: at.x, y: at.y, w, h } };
    if (points) out.points = { x: at.x, y: out.y + under };
    if (points && o.streak >= 3) {
      const sw = 5.4 * STREAK_PX * GROW, sh = STREAK_PX * HIGH * GROW + RISE;
      const taken = [...around, { x: at.x, y: at.y, rx: w / 2, ry: h / 2 }];
      const s = cheapest(area, sw, sh, (x, y) => boxOff(taken, x, y, sw, sh), (x, y) => Math.hypot(x - W / 2, y - (o.ty > 560 ? 230 : 960)));
      if (s) out.streak = { x: s.x, y: s.y + RISE / 2, box: { x: s.x, y: s.y, w: sw, h: sh } };
    }
    return out;
  }
  return null;
}
