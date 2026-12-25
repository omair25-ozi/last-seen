// A small QR code encoder: text in, black and white squares out. Offline, no library, no image file.
// Byte mode, error correction level M (15% of the code may be covered or dirty), versions 1-10: up to 213 bytes.
const VERSIONS = [                        // [codewords in total, error correction codewords per block, blocks]
  [26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2],
  [172, 16, 4], [196, 18, 4], [242, 22, 4], [292, 22, 5], [346, 26, 5],
];
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const QUIET = 4;                   // white squares around the code; readers need them

// ---------- Reed-Solomon over GF(256) ----------
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x << 1 ^ (x & 128 ? 0x11d : 0);
}
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function errorWords(data, count) {
  let gen = [1];
  for (let i = 0; i < count; i++) {
    const next = [...gen, 0];
    gen.forEach((g, j) => { next[j + 1] ^= mul(g, EXP[i]); });
    gen = next;
  }
  const rest = new Array(count).fill(0);
  for (const d of data) {
    const f = d ^ rest.shift();
    rest.push(0);
    for (let i = 0; i < count; i++) rest[i] ^= mul(gen[i + 1], f);
  }
  return rest;
}

// ---------- data ----------
function codewords(bytes, version) {
  const [total, ecc, blocks] = VERSIONS[version - 1];
  const size = total - ecc * blocks;
  const bits = [];
  const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push(value >> i & 1); };
  put(4, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, size * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < size; pad ^= 0xec ^ 0x11) data.push(pad);

  const short = Math.floor(size / blocks), longer = size % blocks; // the last blocks are one word longer
  const parts = [];
  for (let b = 0, at = 0; b < blocks; b++) {
    const n = short + (b >= blocks - longer ? 1 : 0);
    parts.push(data.slice(at, at + n));
    at += n;
  }
  const checks = parts.map((p) => errorWords(p, ecc));
  const out = [];
  for (let i = 0; i <= short; i++) for (const p of parts) if (i < p.length) out.push(p[i]);
  for (let i = 0; i < ecc; i++) for (const c of checks) out.push(c[i]);
  return out;
}

const fits = (n, version) => {
  const [total, ecc, blocks] = VERSIONS[version - 1];
  return n * 8 + 4 + (version < 10 ? 8 : 16) <= (total - ecc * blocks) * 8;
};

// Remainder of a polynomial division, for the format and version numbers.
function withCheck(value, n, poly) {
  let rest = value << n;
  for (let i = 31; i >= n; i--) if (rest >>> i & 1) rest ^= poly << i - n;
  return value << n | rest;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

// How hard a pattern is to read: long runs, 2 x 2 blocks, shapes like a corner mark, too dark or too light.
function penalty(m) {
  const n = m.length;
  let sum = 0, dark = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 0, last = -1, line = '';
      for (let b = 0; b < n; b++) {
        const v = get(a, b);
        line += v;
        run = v === last ? run + 1 : 1;
        last = v;
        if (run === 5) sum += 3; else if (run > 5) sum++;
      }
      for (const shape of ['10111010000', '00001011101']) for (let i = line.indexOf(shape); i >= 0; i = line.indexOf(shape, i + 1)) sum += 40;
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      dark += m[y][x];
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) sum += 3;
    }
  }
  return sum + 10 * Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n));
}

// The code as rows of 0 and 1 (1 = black), without the white border. null: the text is too long.
export function encodeQR(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  const version = VERSIONS.findIndex((_, i) => fits(bytes.length, i + 1)) + 1;
  if (!version) return null;
  const n = 17 + 4 * version;
  const m = Array.from({ length: n }, () => new Array(n).fill(0));
  const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, v) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    m[y][x] = v ? 1 : 0;
    fixed[y][x] = true;
  };
  for (let i = 0; i < n; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  }
  const at = ALIGN[version - 1], end = at.at(-1);
  for (const cy of at) {
    for (const cx of at) {
      if ((cx === 6 && cy === 6) || (cx === 6 && cy === end) || (cx === end && cy === 6)) continue; // the corner marks are there
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
  }
  const format = (mask) => {
    const f = withCheck(mask, 10, 0x537) ^ 0x5412; // level M is 00
    for (let i = 0; i < 15; i++) {
      const v = f >> i & 1;
      if (i < 6) set(8, i, v); else if (i < 8) set(8, i + 1, v); else if (i === 8) set(7, 8, v); else set(14 - i, 8, v);
      if (i < 8) set(n - 1 - i, 8, v); else set(8, n - 15 + i, v);
    }
    set(8, n - 8, 1);
  };
  format(0);                              // keeps the place free; the real one follows with the mask
  if (version >= 7) {
    const v = withCheck(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, v >> i & 1); set(b, a, v >> i & 1); }
  }
  const words = codewords(bytes, version);
  let bit = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;           // the timing column
    const up = (right + 1 & 2) === 0;
    for (let i = 0; i < n; i++) {
      const y = up ? n - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (fixed[y][x]) continue;
        m[y][x] = bit < words.length * 8 ? words[bit >> 3] >> 7 - (bit & 7) & 1 : 0;
        bit++;
      }
    }
  }
  const flip = (mask) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) m[y][x] ^= 1; };
  let best = 0, least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    flip(mask);
    format(mask);
    const p = penalty(m);
    if (p < least) { least = p; best = mask; }
    flip(mask);
  }
  flip(best);
  format(best);
  return m;
}

// The code as an SVG picture with its white border. label: for people who cannot see it.
export function qrSVG(text, label = 'QR code') {
  const m = encodeQR(text);
  if (!m) return '';
  let path = '';
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      path += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`;
      x += w;
    }
  });
  const n = m.length + 2 * QUIET;
  return `<svg class="qr" role="img" aria-label="${label}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${path}" fill="#050B1E"/></svg>`;
}
