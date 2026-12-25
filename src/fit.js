// Where the wide 1920 x 1080 stage goes on the screen. A phone that is held upright gets everything turned by a quarter, so the
// game fills the screen also where a page cannot turn it (an iPhone, or a locked rotation): the player turns the phone in the hand.
import { W, H } from './config.js';

// at: a point on the screen -> the same point on the canvas, in CSS pixels.
export function fitStage(width, height, turned = false) {
  const [w, h] = turned ? [height, width] : [width, height];
  const k = Math.min(w / W, h / H);
  const quarter = turned ? `translate(${width}px, 0px) rotate(90deg)` : '';
  return {
    w, h, canvas: quarter,
    stage: `${quarter} translate(${(w - W * k) / 2}px, ${(h - H * k) / 2}px) scale(${k})`.trim(),
    at: (x, y) => (turned ? [y, width - x] : [x, y]),
  };
}
