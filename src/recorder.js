// Clip recorder: a 1920 x 1080 webm of the stage plus the game's own sound, for making videos.
// It paints its own canvas (game canvas + a picture of the HTML on top) at 60 fps while it records and only
// reads the game. main.js asks due(now) before drawing a frame and calls frame(now) after it. Without MediaRecorder (Node, old browsers) every call does nothing.
import { W, H } from './config.js';

const FPS = 60;
// VP8 first: on the test laptop VP9 took so much processor time that the game fell to 50 fps in the smoke.
const TYPES = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
const VIDEO_BITS = 12e6;
const HTML_GAP = 80;                     // ms between pictures of the HTML while it keeps changing

export function clipName(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `last-seen-clip-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.webm`;
}

export function download(doc, blob, name) {
  const a = doc.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Turns part of the page into a canvas: the browser draws it from an SVG that holds a copy of the HTML.
// Nothing is loaded, so the canvas stays readable. CSS animations are frozen at their end state.
function createHtmlPicture({ doc, win }) {
  const canvas = doc.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  let css = null, cssSkin = null, last = '', shown = null, busy = false, next = 0;
  const xml = (node, background) => {
    if (css === null || cssSkin !== doc.body.dataset.skin) {
      cssSkin = doc.body.dataset.skin;
      css = [...doc.styleSheets].flatMap((s) => [...s.cssRules]).map((r) => r.cssText).join('\n');
    }
    const body = doc.createElement('body');
    Object.assign(body.dataset, doc.body.dataset);
    body.style.cssText = `width:${W}px;height:${H}px;position:relative;${background ? '' : 'background:none'}`;
    const style = doc.createElement('style');
    style.textContent = `${css}\n*,*::before,*::after{animation:none!important;transition:none!important}.card::before{display:none}`;
    body.append(style, node.cloneNode(true));
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    const box = doc.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
    box.setAttribute('width', W);
    box.setAttribute('height', H);
    box.append(body);
    svg.append(box);
    return new win.XMLSerializer().serializeToString(svg);
  };
  return {
    // The latest picture of node, or null before the first one is ready.
    get(node, background, now) {
      if (!busy && now >= next) {
        const s = xml(node, background);
        next = now + HTML_GAP;
        if (s !== last || shown !== node) {
          busy = true;
          const img = new win.Image();
          img.onload = () => {
            g.clearRect(0, 0, W, H);
            g.drawImage(img, 0, 0);
            last = s;
            shown = node;
            busy = false;
          };
          img.onerror = () => { busy = false; next = now + 1000; };
          img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
        }
      }
      return shown === node ? canvas : null;
    },
  };
}

// audioTrack: () => a MediaStreamTrack or null. onChange(recording) drives the red dot.
export function createRecorder({ win = globalThis, doc = null, renderer = null, audioTrack = () => null, onChange = () => {} } = {}) {
  const MR = win.MediaRecorder;
  let rec = null;
  let raf = 0;
  let nextFrame = 0;
  let canvas = null;
  let g = null;
  let html = null;

  function paint(now) {
    const $ = (id) => doc.getElementById(id);
    if (renderer) {                      // the stage part of the game canvas, without black bars
      const k = renderer.scale * renderer.dpr;
      g.drawImage(renderer.canvas, renderer.ox * renderer.dpr, renderer.oy * renderer.dpr, W * k, H * k, 0, 0, W, H);
    }
    const node = ['attract', 'card', 'board'].map($).find((n) => n && !n.hidden);
    if (!node) return;
    const picture = html.get(node, node.id === 'board', now);
    if (picture) g.drawImage(picture, 0, 0);
    if (node.id !== 'card') return;
    const replay = $('replay');            // a copied canvas is empty, so the two on the card are painted by hand
    if (replay) {
      const s = $('stage').getBoundingClientRect(), r = replay.getBoundingClientRect(), k = s.width / W;
      g.drawImage(replay, (r.left - s.left) / k, (r.top - s.top) / k, r.width / k, r.height / k);
    }
    const cardfx = $('cardfx');
    if (cardfx && !cardfx.hidden) g.drawImage(cardfx, 0, 0, W, H);
  }

  // While recording, a fast screen draws 60 frames a second instead of 144: the clip cannot use more, and the
  // encoder gets the time that is saved. Game speed does not change, only how often a frame is drawn.
  function due(now) {
    if (!rec) return true;
    if (now < nextFrame - 2) return false;
    nextFrame = now - nextFrame > 100 ? now + 1000 / FPS : nextFrame + 1000 / FPS;
    return true;
  }

  function loop(now) {                   // the second screen has no frame loop of its own
    raf = win.requestAnimationFrame(loop);
    if (due(now)) paint(now);
  }

  function start() {
    if (rec) return true;
    if (typeof MR !== 'function' || !doc) return false;
    try {
      if (!canvas) {
        canvas = doc.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        g = canvas.getContext('2d', { alpha: false });
        html = createHtmlPicture({ doc, win });
      }
      const video = canvas.captureStream(FPS).getVideoTracks();
      video[0].contentHint = 'motion';
      const sound = audioTrack();
      const mimeType = TYPES.find((t) => MR.isTypeSupported(t));
      const chunks = [];
      const r = new MR(new win.MediaStream(sound ? [...video, sound] : video), { mimeType, videoBitsPerSecond: VIDEO_BITS, audioBitsPerSecond: 160000 });
      r.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
      r.onstop = () => {
        for (const t of video) t.stop(); // the sound track belongs to the game and lives on
        if (chunks.length) download(doc, new Blob(chunks, { type: 'video/webm' }), clipName());
      };
      r.start(1000);
      rec = r;
    } catch (err) {
      console.error('Recorder:', err);
      return false;
    }
    nextFrame = 0;
    if (!renderer) raf = win.requestAnimationFrame(loop);
    onChange(true);
    return true;
  }

  function stop() {
    if (!rec) return true;
    win.cancelAnimationFrame(raf);
    if (rec.state !== 'inactive') rec.stop();
    rec = null;
    onChange(false);
    return true;
  }

  return { start, stop, due, frame: (now) => { if (rec) paint(now); }, get recording() { return !!rec; } };
}
