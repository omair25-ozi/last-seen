// Builds the web release (itch.io, GitHub Pages) with no dependencies:
//   npm run package  ->  release/web/index.html  and  release/last-seen-web.zip (index.html at the zip root)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { build } from '../build.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// files: [{ name, data }]. The time stamp is fixed, so the same game always gives the same zip.
export function zip(files) {
  const DATE = ((2026 - 1980) << 9) | (12 << 5) | 22;
  const locals = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const n = Buffer.from(name, 'utf8');
    const body = deflateRawSync(data, { level: 9 });
    const h = Buffer.alloc(26);            // the fields both headers share, from "version needed" on
    h.writeUInt16LE(20, 0);
    h.writeUInt16LE(0x0800, 2);            // names are UTF-8
    h.writeUInt16LE(8, 4);                 // deflate
    h.writeUInt16LE(0, 6);
    h.writeUInt16LE(DATE, 8);
    h.writeUInt32LE(crc32(data), 10);
    h.writeUInt32LE(body.length, 14);
    h.writeUInt32LE(data.length, 18);
    h.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), h, n, body]);
    const rest = Buffer.alloc(14);         // no comment, disk 0, plain file
    rest.writeUInt32LE(offset, 10);
    central.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, rest, n]));
    locals.push(local);
    offset += local.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
}

export async function packageWeb({ outDir = join(root, 'release'), quiet = false } = {}) {
  const page = join(outDir, 'web', 'index.html');
  await mkdir(dirname(page), { recursive: true });
  await build({ out: page, quiet: true });
  const data = await readFile(page);
  const zipPath = join(outDir, 'last-seen-web.zip');
  const packed = zip([{ name: 'index.html', data }]);
  await writeFile(zipPath, packed);
  if (!quiet) for (const [p, n] of [[page, data.length], [zipPath, packed.length]]) console.log(`${relative(root, p)}: ${(n / 1024).toFixed(1)} KB`);
  return { page, zipPath };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await packageWeb();
