// Where 3-2-1 and SHOOT NOW! stand: never on the smoke or on the LAST SEEN marker. First choice is the top of the
// screen; when the cloud reaches up there, the free place below it; if the cloud fills both, the best free place
// beside it. The answer depends only on the cloud and on what the player has already seen, so it gives nothing away.
import { W, H, TOP_BAR } from './config.js';
import { enemyAt } from './smoke.js';

const EDGE = 105;                         // drawn smoke reaches this far past the outermost puff centres
const SHAPES = [{ lines: 1, w: 5.95, h: 0.86, cost: 0 }, { lines: 2, w: 3.35, h: 1.76, cost: 150 }]; // box of the words, x their size
const STEP = 40;
export const PLAY_AREA = { x0: 24, x1: W - 24, y0: TOP_BAR + 14, y1: H - 24, sizes: [205, 185, 165, 145, 125, 105] };
export const DEMO_AREA = { ...PLAY_AREA, y1: 920 };                                      // WATCH stands below
export const TITLE_AREA = { x0: 24, x1: W - 24, y0: 372, y1: 690, sizes: [125, 110, 95, 80] }; // between title and button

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

// { x, y, size, lines, w, h } or null when nothing fits (only possible in the small area of the title screen).
export function calloutSpot(read, tm, area = PLAY_AREA) {
  const cloud = cloudShape(read.smoke);
  const p = enemyAt(read, tm.watch - 0.12);
  const mark = { x: Math.max(120, Math.min(W - 120, p.x)), y: p.y + 25 };
  const free = (x, y, w, h) => (Math.abs(x - mark.x) >= w / 2 + 110 || Math.abs(y - mark.y) >= h / 2 + 80) && boxClear(cloud, x, y, w, h);
  for (const size of area.sizes) {
    let best = null;
    for (const { lines, w: kw, h: kh, cost } of SHAPES) {
      const w = kw * size, h = kh * size;
      if (area === PLAY_AREA && lines === 1 && free(W / 2, 260, w, h)) return { x: W / 2, y: 260, size, lines, w, h };
      const x0 = area.x0 + w / 2, x1 = area.x1 - w / 2, y0 = area.y0 + h / 2, y1 = area.y1 - h / 2;
      const nx = Math.ceil((x1 - x0) / STEP), ny = Math.ceil((y1 - y0) / STEP);
      for (let i = 0; i <= nx; i++) {
        for (let j = 0; j <= ny; j++) {
          const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / (ny || 1);
          const far = Math.hypot(x - W / 2, y - H / 2) + cost + (y < cloud.y ? 400 : 0); // near the middle, rather below than above
          if ((!best || far < best.far) && free(x, y, w, h)) best = { x, y, size, lines, w, h, far };
        }
      }
    }
    if (best) return best;
  }
  return null;
}
