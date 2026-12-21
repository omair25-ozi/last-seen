// The corridor graph. Enemies only ever move along these edges.
import { MAP_W, MAP_H } from './config.js';
import { createRng } from './rng.js';
import { closestOnSegment } from './geom.js';

// Grid lines (symmetric, so mirrored variants land on the same grid).
const XS = [110, 400, 650, 950, 1200, 1490];
const YS = [110, 370, 630, 890];

//      110   400   650        950   1200  1490
//  110  A───────────B────────────────────────C
//       │           │                        │
//  370  │     E─────F──────────G      H──────I
//       │     │                │      │      │
//  630  J─────K           L────M──────N      │
//       │                 │           │      │
//  890  O─────────────────P───────────Q──────R
const LAYOUT = {
  name: 'FOUNDRY',
  nodes: {
    A: [0, 0], B: [2, 0], C: [5, 0],
    E: [1, 1], F: [2, 1], G: [3, 1], H: [4, 1], I: [5, 1],
    J: [0, 2], K: [1, 2], L: [2, 2], M: [3, 2], N: [4, 2],
    O: [0, 3], P: [2, 3], Q: [4, 3], R: [5, 3],
  },
  edges: ['AB', 'BC', 'AJ', 'BF', 'CI', 'EF', 'FG', 'EK', 'GM', 'HI', 'HN', 'IR', 'JK', 'JO', 'LM', 'LP', 'MN', 'NQ', 'OP', 'PQ', 'QR'],
  relays: [
    { key: 'A', node: 'E' },
    { key: 'B', node: 'N' },
  ],
};

const cache = new Map();

export function buildMap({ flipX = false, flipY = false } = {}) {
  const key = `${flipX ? 1 : 0}${flipY ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key);

  const nodeById = {};
  const nodes = [];
  for (const [id, [cx, cy]] of Object.entries(LAYOUT.nodes)) {
    let x = XS[cx], y = YS[cy];
    if (flipX) x = MAP_W - x;
    if (flipY) y = MAP_H - y;
    const n = { id, x, y };
    nodes.push(n);
    nodeById[id] = n;
  }
  const adj = {};
  for (const n of nodes) adj[n.id] = [];
  const edges = LAYOUT.edges.map(([a, b]) => {
    adj[a].push(b);
    adj[b].push(a);
    const len = Math.hypot(nodeById[a].x - nodeById[b].x, nodeById[a].y - nodeById[b].y);
    return { a, b, len };
  });
  for (const id of Object.keys(adj)) adj[id].sort();

  // All-pairs shortest path lengths (Floyd-Warshall; 17 nodes).
  const ids = nodes.map((n) => n.id);
  const D = {};
  for (const a of ids) {
    D[a] = {};
    for (const b of ids) D[a][b] = a === b ? 0 : Infinity;
  }
  for (const e of edges) {
    D[e.a][e.b] = e.len;
    D[e.b][e.a] = e.len;
  }
  for (const k of ids) for (const i of ids) for (const j of ids) {
    const v = D[i][k] + D[k][j];
    if (v < D[i][j]) D[i][j] = v;
  }

  const relays = LAYOUT.relays.map((r) => ({ key: r.key, node: r.node, x: nodeById[r.node].x, y: nodeById[r.node].y, label: `RELAY ${r.key}` }));

  const map = {
    name: LAYOUT.name,
    variant: key,
    nodes, nodeById, edges, adj, D, relays,
    edgeLen(a, b) {
      return Math.hypot(nodeById[a].x - nodeById[b].x, nodeById[a].y - nodeById[b].y);
    },
  };
  cache.set(key, map);
  return map;
}

// Each daily seed also picks one of four mirrored versions of the map.
export function mapForSeed(seed) {
  const rng = createRng(`${seed}|map`);
  return buildMap({ flipX: rng.chance(0.5), flipY: rng.chance(0.5) });
}

// Nearest corridor edge to a point: { a, b, u (0 at a .. 1 at b), d, x, y }.
export function locate(map, p) {
  let best = null;
  for (const e of map.edges) {
    const A = map.nodeById[e.a], B = map.nodeById[e.b];
    const c = closestOnSegment(p, A, B);
    if (!best || c.d < best.d - 1e-9) best = { a: e.a, b: e.b, u: c.u, d: c.d, x: c.x, y: c.y, len: e.len };
  }
  return best;
}

// Distance from a point to the nearest corridor centreline.
export function distToCorridor(map, p) {
  return locate(map, p).d;
}
