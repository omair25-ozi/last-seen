// Simulated players. They only use what a human can see on screen (the "public view"):
// radar blips, the ring length, the speed tag, the marked relay and the footstep ping.
// Used by the tests (skill matters: ideal >> naive >> random) and by the attract-mode demo.
import { TICK, MAP_W, MAP_H } from './config.js';
import { pointAt, dist, angleDiff } from './geom.js';
import { locate } from './map.js';

export function publicView(round, enemyIndex = round.ask) {
  const e = round.enemies[enemyIndex];
  const samples = [];
  for (let k = 0; k <= round.visTicks; k++) {
    const p = pointAt(e.poly, e.v0 * k * TICK);
    samples.push({ t: k * TICK, x: p.x, y: p.y });
  }
  return {
    map: round.map,
    type: round.type,
    samples,
    tVis: round.tVis,
    tHid: round.tHid,
    mult: e.mult, // shown as the SPRINT / WALK tag
    objective: round.objective ? round.objective.node : null,
    ping: round.ping ? { x: round.ping.x, y: round.ping.y, t: round.ping.t } : null,
  };
}

function sameEdge(a, b) {
  return a.a === b.a && a.b === b.b;
}

function sharedNode(a, b) {
  for (const n of [a.a, a.b]) if (n === b.a || n === b.b) return n;
  return null;
}

// Where the enemy is on the graph at the last sample, which node it is heading to, and its speed.
export function readTrack(view) {
  const { map, samples } = view;
  const locs = samples.map((s) => locate(map, s));
  let travelled = 0;
  for (let i = 1; i < samples.length; i++) {
    const L0 = locs[i - 1], L1 = locs[i];
    if (sameEdge(L0, L1)) travelled += Math.abs(L1.u - L0.u) * L1.len;
    else {
      const sn = sharedNode(L0, L1);
      if (sn) {
        const N = map.nodeById[sn];
        travelled += dist(samples[i - 1], N) + dist(N, samples[i]);
      } else travelled += dist(samples[i - 1], samples[i]);
    }
  }
  const speed = travelled / (samples[samples.length - 1].t - samples[0].t);
  const n = samples.length - 1;
  const L0 = locs[n - 1], L1 = locs[n];
  let from, toward;
  if (sameEdge(L0, L1)) {
    if (L1.u >= L0.u) { from = L1.a; toward = L1.b; } else { from = L1.b; toward = L1.a; }
  } else {
    const sn = sharedNode(L0, L1);
    from = sn;
    toward = L1.a === sn ? L1.b : L1.a;
  }
  return { pos: { x: samples[n].x, y: samples[n].y }, from, toward, speed };
}

// Walk `distance` along corridors from the last-seen point, choosing at junctions with `decide`.
export function walkAhead(map, track, distance, decide) {
  let cur = track.pos;
  let prev = track.from;
  let next = track.toward;
  let rem = distance;
  for (let guard = 0; guard < 64; guard++) {
    const N = map.nodeById[next];
    const seg = dist(cur, N);
    if (rem <= seg) {
      const u = seg > 0 ? rem / seg : 0;
      return { x: cur.x + (N.x - cur.x) * u, y: cur.y + (N.y - cur.y) * u };
    }
    rem -= seg;
    cur = { x: N.x, y: N.y };
    const options = map.adj[next].filter((m) => m !== prev);
    if (!options.length) return cur;
    const chosen = options.length === 1 ? options[0] : decide(next, prev, options);
    if (chosen == null) return cur;
    prev = next;
    next = chosen;
  }
  return cur;
}

function straightest(map, at, prev, options) {
  const C = map.nodeById[at], P = map.nodeById[prev];
  const aIn = Math.atan2(C.y - P.y, C.x - P.x);
  let best = options[0], bestTurn = Infinity;
  for (const m of options) {
    const M = map.nodeById[m];
    const turn = Math.abs(angleDiff(Math.atan2(M.y - C.y, M.x - C.x), aIn));
    if (turn < bestTurn) { bestTurn = turn; best = m; }
  }
  return best;
}

// Ideal predictor: knows every rule and reads every tell.
// opts.distanceScale / opts.useTells let tests and the demo model imperfect humans.
export function predictIdeal(view, { distanceScale = 1, useTells = true } = {}) {
  const { map } = view;
  const track = readTrack(view);
  const mult = useTells ? view.mult : 1;
  const distance = track.speed * mult * view.tHid * distanceScale;
  const decide = (at, prev, options) => {
    if (useTells && view.objective) {
      if (at === view.objective) return null;
      let best = null, bestCost = Infinity;
      for (const m of options) {
        const c = map.edgeLen(at, m) + map.D[m][view.objective];
        if (c < bestCost) { bestCost = c; best = m; }
      }
      return best;
    }
    if (useTells && view.ping) {
      // the ping sits on the branch it took
      let best = null, bestD = Infinity;
      const A = map.nodeById[at];
      for (const m of options) {
        const M = map.nodeById[m];
        const ab = { x: M.x - A.x, y: M.y - A.y };
        const L2 = ab.x * ab.x + ab.y * ab.y;
        const u = Math.max(0, Math.min(1, ((view.ping.x - A.x) * ab.x + (view.ping.y - A.y) * ab.y) / L2));
        const d = Math.hypot(view.ping.x - (A.x + ab.x * u), view.ping.y - (A.y + ab.y * u));
        if (d < bestD) { bestD = d; best = m; }
      }
      return best;
    }
    return straightest(map, at, prev, options);
  };
  return walkAhead(map, track, distance, decide);
}

// Clicks exactly where it last saw the enemy.
export function predictNaive(view) {
  const s = view.samples[view.samples.length - 1];
  return { x: s.x, y: s.y };
}

// Knows the speed but ignores walls: extends the last heading in a straight line.
export function predictLinear(view) {
  const track = readTrack(view);
  const n = view.samples.length - 1;
  const a = view.samples[n - 1], b = view.samples[n];
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const d = track.speed * view.tHid;
  return { x: b.x + Math.cos(ang) * d, y: b.y + Math.sin(ang) * d };
}

export function predictRandom(rng) {
  return { x: rng.range(0, MAP_W), y: rng.range(0, MAP_H) };
}

// A believable human-ish expert: misjudges distance by a few percent and clicks with some jitter.
export function predictHuman(view, rng, { distanceSd = 0.08, jitter = 10, readTells = 1 } = {}) {
  const useTells = rng.next() < readTells;
  const p = predictIdeal(view, { distanceScale: Math.max(0.3, rng.gauss(1, distanceSd)), useTells });
  return { x: p.x + rng.gauss(0, jitter), y: p.y + rng.gauss(0, jitter) };
}
