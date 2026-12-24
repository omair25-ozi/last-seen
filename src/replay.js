// The TRUTH REPLAY on the result card. The reads land one after another: the first eight as marks where the enemy
// was, the last one (CLOUD 9) in full with its hidden path and the shot, so the finished picture has one thing to look at.
// It only reads the report. t = seconds since the replay started; anything past the end draws the finished picture.
import { W, H, TOP_BAR, REPLAY_TIME } from './config.js';
import { hiddenPath } from './smoke.js';
import { SKY, WHITE, TAU, BAND_COLOR, clamp01, easeOut, pop, rgba, paintArena, floorSprites } from './art.js';
import { skinCanvases, skinContext, skinName } from './skin.js';

const TOP = TOP_BAR;                      // the arena without the space for the HUD
export const REPLAY_W = 1068, REPLAY_H = Math.round((REPLAY_W * (H - TOP)) / W);
const LEGEND = [['head', 'HEADSHOT'], ['hit', 'HIT'], ['close', 'CLOSE'], ['miss', 'MISS'], ['late', 'LATE'], ['early', 'EARLY'], ['bait', 'BAITED']];

const MARKS = {
  head(g, x, y, r) {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const d = i % 2 ? r * 0.42 : r;
      if (!i) g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      else g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath();
  },
  hit(g, x, y, r) { g.arc(x, y, r, 0, TAU); },
  close(g, x, y, r) { g.moveTo(x, y - r); g.lineTo(x + r, y + r); g.lineTo(x - r, y + r); g.closePath(); },
  miss(g, x, y, r) { g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); },
  late(g, x, y, r) { g.moveTo(x - r, y); g.lineTo(x + r, y); },
  early(g, x, y, r) { g.moveTo(x, y - r); g.lineTo(x, y + r); },
  bait(g, x, y, r) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); },
};

// Every result has its own mark, even when two result colours are hard to tell apart.
export function replayMark(g, x, y, band, k) {
  const r = 17 * k;
  g.lineCap = 'round';
  for (const [w, color] of [[17, 'rgba(3,7,20,0.85)'], [8, BAND_COLOR[band]]]) {
    g.strokeStyle = color;
    g.lineWidth = w * k;
    g.beginPath();
    MARKS[band](g, x, y, r);
    g.stroke();
  }
}

export class Replay {
  constructor(canvas, makeCanvas) {
    this.canvas = canvas;
    canvas.width = REPLAY_W;
    canvas.height = REPLAY_H;
    this.g = skinContext(canvas.getContext('2d'));
    this.makeCanvas = skinCanvases(makeCanvas);
    this.floor = this.makeCanvas();
    this.skin = null;
    this.items = [];
    this.bands = [];
    this.last = -1;
  }

  load(reads) {
    this.items = reads.map((r) => ({ r, path: hiddenPath(r.read, r.enterAt, r.truthAt) }));
    this.bands = LEGEND.filter(([band]) => reads.some((r) => r.band === band)); // only what is in the picture
    this.last = -1;
  }

  _space(g) { g.setTransform(REPLAY_W / W, 0, 0, REPLAY_W / W, 0, (-TOP * REPLAY_W) / W); }

  _floor() {
    if (this.skin === skinName()) return;
    this.skin = skinName();
    this.floor.width = REPLAY_W;
    this.floor.height = REPLAY_H;
    const f = this.floor.getContext('2d');
    this._space(f);
    paintArena(f, floorSprites(this.makeCanvas));
    f.fillStyle = 'rgba(4,9,26,0.4)';    // pushed back, so the marks read first
    f.fillRect(0, 0, W, H);
  }

  draw(t) {
    const n = this.items.length;
    const end = REPLAY_TIME + 0.5;
    t = Math.max(0, Math.min(t, end));
    if (t === this.last && this.skin === skinName()) return; // finished: nothing moves
    this.last = t;
    this._floor();
    const { g } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.floor, 0, 0);
    this._space(g);
    this.items.forEach(({ r, path }, i) => {
      const age = t - (i * REPLAY_TIME) / n;
      if (age <= 0) return;
      if (i < n - 1) this._dot(r, age); else this._item(r, path, age);
    });
    this._legend();
  }

  _dot(r, age) {
    const { g } = this;
    const k = pop(age / 0.2);
    g.globalAlpha = age < 0.3 ? 1 : 0.7;   // bright while it lands
    g.fillStyle = rgba(BAND_COLOR[r.band], 0.28);
    g.beginPath(); g.arc(r.tx, r.ty, Math.max(0, 34 * k), 0, TAU); g.fill();
    replayMark(g, r.tx, r.ty, r.band, 1.15 * k);
    g.globalAlpha = 1;
  }

  _item(r, path, age) {
    const { g } = this;
    const color = BAND_COLOR[r.band];
    const k = easeOut(age / 0.2);
    const upTo = Math.max(1, Math.round((path.length - 1) * k));
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const [w, c, a] of [[20, 'rgba(3,7,20,0.8)', 1], [11, color, 1]]) {
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      for (let j = 0; j <= upTo; j++) g.lineTo(path[j].x, path[j].y);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (k >= 1 || age > 0.2) {
      const u = clamp01((age - 0.2) / 0.12);
      if (r.error !== null) {              // how far off
        g.strokeStyle = 'rgba(255,255,255,0.75)';
        g.lineWidth = 5;
        g.setLineDash([14, 12]);
        g.beginPath(); g.moveTo(r.tx, r.ty); g.lineTo(r.tx + (r.x - r.tx) * u, r.ty + (r.y - r.ty) * u); g.stroke();
        g.setLineDash([]);
      }
      g.fillStyle = 'rgba(3,7,20,0.85)';   // the enemy at NOW
      g.beginPath(); g.arc(r.tx, r.ty, 27, 0, TAU); g.fill();
      g.fillStyle = WHITE;
      g.beginPath(); g.arc(r.tx, r.ty, 19, 0, TAU); g.fill();
      if (r.x !== null) replayMark(g, r.x, r.y, r.band, 0.6 + 0.9 * pop(age / 0.32));
      const low = r.ty > (TOP + H) / 2;     // its name, on the side with more room
      g.globalAlpha = u;
      g.font = '700 62px Bahnschrift, "DIN Alternate", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 12;
      g.strokeStyle = 'rgba(3,7,20,0.85)';
      const at = [this.items.length === 9 ? 'CLOUD 9' : 'LAST CLOUD', Math.max(190, Math.min(W - 190, r.tx)), r.ty + (low ? -84 : 92)];
      g.strokeText(...at);
      g.fillStyle = SKY;
      g.fillText(...at);
    }
    g.restore();
  }

  _legend() {
    const { g } = this;
    g.fillStyle = 'rgba(4,9,26,0.8)';
    g.fillRect(0, H - 66, W, 66);
    g.font = '700 44px Bahnschrift, "DIN Alternate", "Avenir Next Condensed", "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = WHITE;
    g.fillText(`YOUR ${this.items.length || 9} READS`, 40, TOP + 52);
    let x = 46;
    g.beginPath(); g.arc(x, H - 33, 13, 0, TAU); g.fill();
    g.fillStyle = SKY;
    g.fillText('ENEMY AT NOW', x + 32, H - 30);
    x += 400;
    for (const [band, name] of this.bands) {
      replayMark(g, x, H - 33, band, 0.75);
      g.fillStyle = BAND_COLOR[band];
      g.fillText(name, x + 32, H - 30);
      x += 76 + name.length * 27;
    }
  }
}
