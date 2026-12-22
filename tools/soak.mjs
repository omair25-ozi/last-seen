// The soak run in Node: the same bot and flow as ?autobot=N, with the real renderer drawing into a fake canvas.
//   npm run soak            1000 sessions, writes docs/soak-report-node.json
//   npm run soak -- 200     fewer
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import v8 from 'node:v8';
import vm from 'node:vm';
import { App } from '../src/app.js';
import { Autobot, SoakMeter, CHECK_EVERY, AUTOBOT_DT } from '../src/autobot.js';
import { createMemoryStorage } from '../src/leaderboard.js';
import { Renderer } from '../src/render.js';
import { fakeCanvas } from '../tests/helpers.js';

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');
const sessions = Math.max(1, Math.floor(Number(process.argv[2])) || 1000);
const storage = createMemoryStorage();
let clock = Date.now();
const app = new App({ storage, now: () => clock });
const canvas = fakeCanvas();
const renderer = new Renderer({ canvas, ctx: canvas.getContext('2d'), makeCanvas: fakeCanvas });
renderer.resize(1920, 1080, 1);
app.events.on('session', ({ session }) => renderer.attach(session));
app.boot();

const meter = new SoakMeter({ kind: 'node', sessions, info: { node: process.version } });
const bot = new Autobot({
  app, sessions,
  onSession(n) {
    if (n % CHECK_EVERY && n !== sessions) return;
    gc();
    meter.heap(process.memoryUsage().heapUsed / 1e6);
    const p = meter.point(n, bot.gameTime, { domNodes: null, storageKB: Math.round(storage.bytes() / 102.4) / 10, listeners: app.events.count() + app.demo.events.count() });
    console.log(`${String(n).padStart(5)} sessions: heap ${p.heapMB} MB, ${p.storageKB} KB stored, ${p.listeners} listeners`);
  },
});
const t0 = performance.now();
for (let i = 0; !bot.done; i++) {
  bot.step();
  clock += AUTOBOT_DT * 1000;
  if (i % 4 === 0) renderer.draw(app, AUTOBOT_DT * 4);
}
meter.report.realSeconds = Math.round((performance.now() - t0) / 1000);
const out = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'docs', 'soak-report-node.json');
await writeFile(out, `${JSON.stringify(meter.report, null, 1)}\n`);
console.log(`${sessions} sessions, ${meter.report.gameHours} h of play in ${meter.report.realSeconds} s, ${bot.saved} scores saved. Report: docs/soak-report-node.json`);
