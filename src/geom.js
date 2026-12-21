// Small geometry helpers for polylines (enemy paths) and points.

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerpPt(a, b, u) {
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function makePolyline(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  return { pts, cum, length: cum[cum.length - 1] };
}

function segIndex(poly, s) {
  const { cum } = poly;
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Point at arc-length s (clamped to the polyline), with heading angle.
export function pointAt(poly, s) {
  const { pts, cum } = poly;
  const n = pts.length;
  if (s <= 0) {
    const a = pts[0], b = pts[1];
    return { x: a.x, y: a.y, angle: Math.atan2(b.y - a.y, b.x - a.x), seg: 0 };
  }
  if (s >= poly.length) {
    const a = pts[n - 2], b = pts[n - 1];
    return { x: b.x, y: b.y, angle: Math.atan2(b.y - a.y, b.x - a.x), seg: n - 2 };
  }
  const i = segIndex(poly, s);
  const a = pts[i], b = pts[i + 1];
  const len = cum[i + 1] - cum[i];
  const u = len > 0 ? (s - cum[i]) / len : 0;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle: Math.atan2(b.y - a.y, b.x - a.x), seg: i };
}

export function closestOnSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  let u = L2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
  u = Math.max(0, Math.min(1, u));
  const x = a.x + dx * u, y = a.y + dy * u;
  return { x, y, u, d: Math.hypot(p.x - x, p.y - y) };
}

// Closest point on the polyline restricted to arc-length window [sMin, sMax].
export function closestOnPolyline(poly, p, sMin = 0, sMax = poly.length) {
  const { pts, cum } = poly;
  sMin = Math.max(0, sMin);
  sMax = Math.min(poly.length, sMax);
  let best = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const s0 = cum[i], s1 = cum[i + 1];
    if (s1 < sMin || s0 > sMax || s1 === s0) continue;
    const a = s0 < sMin ? pointAt(poly, sMin) : pts[i];
    const b = s1 > sMax ? pointAt(poly, sMax) : pts[i + 1];
    const c = closestOnSegment(p, a, b);
    const sa = Math.max(s0, sMin);
    const sb = Math.min(s1, sMax);
    const s = sa + (sb - sa) * c.u;
    if (!best || c.d < best.d) best = { s, d: c.d, x: c.x, y: c.y };
  }
  if (!best) {
    const q = pointAt(poly, sMin);
    best = { s: sMin, d: Math.hypot(p.x - q.x, p.y - q.y), x: q.x, y: q.y };
  }
  return best;
}

// Points of the polyline between arc-lengths s0 and s1 (for drawing a partial path).
export function subPolyline(poly, s0, s1, out = []) {
  out.length = 0;
  if (s1 <= s0) return out;
  const a = pointAt(poly, s0);
  out.push({ x: a.x, y: a.y });
  const { pts, cum } = poly;
  for (let i = 1; i < pts.length - 1; i++) {
    if (cum[i] > s0 && cum[i] < s1) out.push(pts[i]);
  }
  const b = pointAt(poly, s1);
  out.push({ x: b.x, y: b.y });
  return out;
}
