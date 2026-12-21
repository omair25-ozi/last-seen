// Enemy movement: a path along the corridor graph plus a speed profile.
// Fully deterministic given the RNG, so every player sees the same enemy on the same day.
import { makePolyline, pointAt, dist, angleDiff } from './geom.js';

export const CONTACTS = [
  { shape: 'circle', name: 'ORANGE', glyph: '●' },
  { shape: 'sq', name: 'PINK', glyph: '■' },
];

// Walk the graph from a point on edge (from -> to) until at least minLen long.
// `choose(cur, prev, options)` picks the next node, or returns null to stop.
export function walkPath(map, { from, to, u, minLen, choose }) {
  const A = map.nodeById[from], B = map.nodeById[to];
  const start = { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u };
  const pts = [start, { x: B.x, y: B.y }];
  const ids = [null, to];
  let prev = from, cur = to;
  let len = dist(start, B);
  let guard = 0;
  while (len < minLen && guard++ < 64) {
    const options = map.adj[cur].filter((n) => n !== prev);
    if (!options.length) break;
    const next = choose(cur, prev, options);
    if (next == null) break;
    const N = map.nodeById[next];
    len += map.edgeLen(cur, next);
    pts.push({ x: N.x, y: N.y });
    ids.push(next);
    prev = cur;
    cur = next;
  }
  return { pts, ids, fromId: from };
}

// Per-node facts along a path: arc-length, whether it is a junction (a real choice) or a corner.
export function describePath(map, path, poly) {
  const info = [];
  const { pts, ids } = path;
  for (let i = 1; i < pts.length; i++) {
    const id = ids[i];
    const prevId = i === 1 ? path.fromId : ids[i - 1];
    const nextId = i + 1 < ids.length ? ids[i + 1] : null;
    let turn = 0;
    if (nextId) {
      const a1 = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
      const a2 = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
      turn = Math.abs(angleDiff(a2, a1));
    }
    const options = map.adj[id].filter((n) => n !== prevId);
    info.push({
      id, s: poly.cum[i], prevId, nextId, options,
      junction: options.length >= 2 && nextId !== null,
      corner: turn > 0.05,
      turn,
    });
  }
  return info;
}

export function straightChooser(map, rng) {
  return (cur, prev, options) => {
    const C = map.nodeById[cur], P = map.nodeById[prev];
    const aIn = Math.atan2(C.y - P.y, C.x - P.x);
    for (const m of options) {
      const M = map.nodeById[m];
      if (Math.abs(angleDiff(Math.atan2(M.y - C.y, M.x - C.x), aIn)) < 0.05) return m;
    }
    return rng.pick(options);
  };
}

export function objectiveChooser(map, objNode) {
  return (cur, prev, options) => {
    if (cur === objNode) return null;
    let best = null, bestCost = Infinity;
    for (const m of options) {
      const c = map.edgeLen(cur, m) + map.D[m][objNode];
      if (c < bestCost) { bestCost = c; best = m; }
    }
    return best;
  };
}

// Build one enemy for a round. tVis/tHid are shared by all enemies of the round.
export function makeEnemy(map, rng, { v, kind, tVis, tHid, mult = 1, objective = null, contact = 0 }) {
  const v0 = Math.round(rng.range(v[0], v[1]));
  const vh = v0 * mult;
  const sFog = v0 * tVis;
  const sTarget = sFog + vh * tHid;
  const e = rng.pick(map.edges);
  const u = rng.range(0.12, 0.88);
  let from = e.a, to = e.b, uu = u;
  let choose;
  if (kind === 'objective') {
    const obj = objective.node;
    const viaB = (1 - u) * e.len + map.D[e.b][obj];
    const viaA = u * e.len + map.D[e.a][obj];
    if (viaA < viaB) { from = e.b; to = e.a; uu = 1 - u; }
    choose = objectiveChooser(map, obj);
  } else {
    if (rng.chance(0.5)) { from = e.b; to = e.a; uu = 1 - u; }
    choose = kind === 'line' ? straightChooser(map, rng) : (cur, prev, options) => rng.pick(options);
  }
  const path = walkPath(map, { from, to, u: uu, minLen: sTarget + 240, choose });
  const poly = makePolyline(path.pts);
  const info = describePath(map, path, poly);
  const fog = pointAt(poly, sFog);
  const tgt = pointAt(poly, sTarget);
  return {
    contact,
    shape: CONTACTS[contact].shape,
    name: CONTACTS[contact].name,
    glyph: CONTACTS[contact].glyph,
    poly, ids: path.ids, fromId: from, info,
    v0, mult, vh, sFog, sTarget,
    fogPos: { x: fog.x, y: fog.y },
    fogAngle: fog.angle,
    targetPos: { x: tgt.x, y: tgt.y },
  };
}

// Arc-length travelled at round time t (t = 0 when the enemy appears).
export function enemyS(e, t, tVis) {
  if (t <= tVis) return e.v0 * Math.max(0, t);
  return e.sFog + e.vh * (t - tVis);
}

export function enemyPos(e, t, tVis) {
  return pointAt(e.poly, Math.min(enemyS(e, t, tVis), e.poly.length));
}
