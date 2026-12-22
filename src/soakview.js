// The browser side of ?autobot=N: runs the bot many logic steps per drawn frame, measures, and shows a live chart.
import { Autobot, SoakMeter, CHECK_EVERY, AUTOBOT_DT } from './autobot.js';
import { download } from './recorder.js';
import { STORAGE_PREFIX } from './config.js';

const MAX_STEPS = 60;                    // logic steps per drawn frame: one game second
const GOOD_MS = 1000 / 57;               // speed up while frames stay under this ...
const SLOW_MS = 1000 / 50;               // ... and slow down above this
const WARM_UP = 2000;                    // ms after opening the page that are not measured
const HEAP = '#338ced', FPS = '#e76624';

// Real localStorage under its own prefix, so a soak run never touches the booth's scores.
export function soakStorage(store) {
  const P = `${STORAGE_PREFIX}soak.`;
  const keys = () => (typeof store.key === 'function' ? Array.from({ length: store.length }, (_, i) => store.key(i)).filter((k) => k.startsWith(P)) : []);
  const s = {
    getItem: (k) => store.getItem(P + k),
    setItem: (k, v) => store.setItem(P + k, v),
    removeItem: (k) => store.removeItem(P + k),
    clear: () => { for (const k of keys()) store.removeItem(k); },
    bytes: () => keys().reduce((n, k) => n + k.length + store.getItem(k).length, 0),
  };
  s.clear();
  return s;
}

export function startSoak({ doc, win, app, storage, sessions }) {
  const heapNow = () => (win.performance.memory ? win.performance.memory.usedJSHeapSize / 1e6 : null);
  const chrome = (win.navigator.userAgent.match(/Chrome\/[\d.]+/) || ['other browser'])[0];
  const meter = new SoakMeter({ kind: 'browser', sessions, info: { warmUpMs: WARM_UP, browser: chrome, window: `${win.innerWidth} x ${win.innerHeight} @${win.devicePixelRatio}` } });
  const { report } = meter;
  const box = doc.createElement('div');
  box.className = 'soak';
  box.innerHTML = '<b></b><span></span><canvas width="1080" height="460"></canvas><button type="button" hidden>Download soak-report.json</button>';
  doc.body.appendChild(box);
  const [title, line, canvas, button] = box.children;
  const g = canvas.getContext('2d');
  const onError = () => { report.errors++; };
  win.addEventListener('error', onError);
  win.addEventListener('unhandledrejection', onError);
  button.addEventListener('click', () => download(doc, new Blob([JSON.stringify(report, null, 1)], { type: 'application/json' }), 'soak-report.json'));

  const bot = new Autobot({
    app, sessions,
    onSession(n) {
      if (n % CHECK_EVERY && n !== sessions) return;
      const p = meter.point(n, bot.gameTime, {
        domNodes: doc.getElementsByTagName('*').length,
        storageKB: Math.round(storage.bytes() / 102.4) / 10,
        listeners: app.events.count() + app.demo.events.count(),
      });
      console.info(`soak ${n}/${sessions}: ${p.fpsAvg} fps (min ${p.fpsMin}), heap ${p.heapMB}-${p.heapMaxMB} MB, ${p.domNodes} DOM nodes, ${p.storageKB} KB stored, ${p.listeners} listeners`);
      chart();
      if (bot.done) finish();
    },
  });

  // Two small line charts under each other, one measure each.
  function chart() {
    const pts = report.points;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.font = '600 26px "Segoe UI", system-ui, sans-serif';
    for (const [i, key, name, color] of [[0, 'heapMB', 'Heap after clean-up, MB', HEAP], [1, 'fpsAvg', 'Frames per second', FPS]]) {
      const top = 46 + i * 230, h = 130;
      const vals = pts.map((p) => p[key]);
      const max = Math.max(1, ...vals) * 1.25;
      const xy = (p) => [10 + (p.session / sessions) * 920, top + h - ((p[key] || 0) / max) * h];
      g.fillStyle = '#9c9c9c';
      g.fillText(name, 10, top - 14);
      g.strokeStyle = '#383835';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(10, top + h); g.lineTo(930, top + h); g.stroke();
      if (!pts.length || vals.at(-1) === null) continue;
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = 4;
      g.beginPath();
      for (const p of pts) g.lineTo(...xy(p));
      g.stroke();
      const [x, y] = xy(pts.at(-1));
      g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#efefef';
      g.fillText(String(vals.at(-1)), x + 18, y + 9);
    }
  }

  function finish() {
    const lo = report.points[0], hi = report.points.at(-1);
    const slowest = Math.min(...report.points.map((p) => p.fpsMin ?? Infinity));
    title.textContent = `SOAK DONE: ${report.completed} SESSIONS`;
    line.textContent = `${report.gameHours} h of play in ${Math.round(report.realSeconds / 60)} min, ${report.errors} errors. Heap ${lo.heapMB} to ${hi.heapMB} MB. Slowest second ${slowest} fps.`;
    button.hidden = false;
  }

  chart();
  let steps = 6;
  let avg = 1000 / 60;
  let count = 0;
  let open = 0;
  return {
    bot, report,
    // Called once per drawn frame. Returns how much game time went by, or null once the run is over.
    frame(ms) {
      if (bot.done) return null;
      open += ms;
      if (ms > 0 && open > WARM_UP) {
        meter.frame(ms);
        avg += (ms - avg) * 0.05;
      }
      if (++count % 15 === 0) {
        if (avg < GOOD_MS) steps = Math.min(MAX_STEPS, steps + 3);
        else if (avg > SLOW_MS) steps = Math.max(1, Math.floor(steps * 0.8));
        const mb = heapNow();
        if (mb !== null) meter.heap(mb);
        title.textContent = `AUTOBOT ${bot.n} / ${sessions}`;
        line.textContent = `x${Math.round((steps * AUTOBOT_DT * 1000) / avg)} speed, ${Math.round(1000 / avg)} fps`;
      }
      for (let i = 0; i < steps && !bot.done; i++) bot.step();
      return steps * AUTOBOT_DT;
    },
  };
}
