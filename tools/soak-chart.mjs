// Draws docs/soak-chart.svg from a soak report, without dependencies.
//   node tools/soak-chart.mjs [report.json]
// Without a path it takes the browser report (docs/soak-report.json) or else the Node one.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const W = 960, LEFT = 64, RIGHT = 890, PANEL = 170;
const INK = '#efefef', SOFT = '#9c9c9c', GRID = '#333333', BG = '#191919', HEAP = '#338ced', FPS = '#e76624';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 3 to 6 round steps from 0 to at least max.
function ticks(max) {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => max / s <= 5) || Math.ceil(max / 5);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function soakChart(report) {
  const pts = report.points;
  const has = (key) => pts.some((p) => Number.isFinite(p[key]));
  const panels = [
    { key: 'heapMB', color: HEAP, name: report.kind === 'browser' ? 'JavaScript heap, MB (lowest reading in every 50 sessions: what is left after clean-up)' : 'JavaScript heap after clean-up, MB (Node)' },
    { key: 'fpsAvg', color: FPS, name: 'Frames per second (average over every 50 sessions)' },
  ].filter((p) => has(p.key));
  const last = pts.at(-1).session;
  const x = (s) => LEFT + (s / last) * (RIGHT - LEFT);
  const H = 110 + panels.length * (PANEL + 66) + 14;
  // The first stretch holds the pauses while the browser itself starts up, so it is named separately.
  const low = (list) => Math.min(...list.map((p) => p.fpsMin ?? Infinity));
  const slowest = low(pts.length > 1 ? pts.slice(1) : pts);
  const startUp = pts.length > 1 && low(pts) < slowest ? ` (${low(pts)} in the first ${pts[0].session} sessions, at start-up)` : '';
  const sub = [`${report.gameHours} hours of play in ${Math.max(1, Math.round(report.realSeconds / 60))} min`, `${report.errors} errors`,
    Number.isFinite(slowest) ? `slowest second ${slowest} fps${startUp}` : null, report.browser || (report.node && `Node ${report.node}`), report.startedAt.slice(0, 10)].filter(Boolean).join('  ·  ');
  const text = (tx, ty, s, { size = 14, fill = SOFT, anchor = 'start', weight = 400 } = {}) => `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
  const out = [text(24, 40, `${report.completed.toLocaleString('en-US')} sessions in a row`, { size: 24, fill: INK, weight: 600 }), text(24, 66, sub)];
  panels.forEach(({ key, color, name }, i) => {
    const top = 122 + i * (PANEL + 66);
    const good = pts.filter((p) => Number.isFinite(p[key]));
    const scale = ticks(Math.max(...good.map((p) => p[key])) * 1.1);
    const y = (v) => top + PANEL - (v / scale.at(-1)) * PANEL;
    out.push(text(24, top - 16, name, { fill: INK }));
    for (const v of scale) {
      out.push(`<line x1="${LEFT}" x2="${RIGHT}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${GRID}"/>`, text(LEFT - 10, y(v) + 5, v, { anchor: 'end', size: 13 }));
    }
    const line = good.map((p) => `${x(p.session).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
    const end = good.at(-1);
    out.push(`<polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    out.push(`<circle cx="${x(end.session).toFixed(1)}" cy="${y(end[key]).toFixed(1)}" r="4" fill="${color}"/>`, text(x(end.session) + 12, y(end[key]) + 5, end[key], { fill: INK, weight: 600 }));
    for (let k = 0; k <= 5; k++) out.push(text(x((last * k) / 5), top + PANEL + 20, Math.round((last * k) / 5) + (i === panels.length - 1 && k === 5 ? ' sessions' : ''), { anchor: 'middle', size: 13 }));
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Segoe UI, system-ui, sans-serif" role="img" aria-label="Soak test: heap size and frame rate over ${report.completed} sessions">\n<rect width="${W}" height="${H}" rx="8" fill="${BG}"/>\n${out.join('\n')}\n</svg>\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const docs = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'docs');
  const from = process.argv[2] || ['soak-report.json', 'soak-report-node.json'].map((n) => join(docs, n)).find(existsSync);
  if (!from) { console.error('No report in docs/. Run "npm run soak", or open the game with ?autobot=1000 and save its report there.'); process.exit(1); }
  await writeFile(join(docs, 'soak-chart.svg'), soakChart(JSON.parse(await readFile(from, 'utf8'))));
  console.log(`docs/soak-chart.svg from ${from}`);
}
