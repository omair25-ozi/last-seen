// Builds ONE offline file: dist/last-seen.html (HTML + CSS + all JS inlined, no network, no server).
// Zero dependencies: a tiny bundler that wraps each ES module in a function scope.
//   node build.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { PLAY_URL } from './src/config.js';

const root = dirname(fileURLToPath(import.meta.url));
const IMPORT_RE = /^[ \t]*import\s+(?:\{([^}]*)}|\*\s+as\s+([\w$]+))\s+from\s+['"](\.[^'"]+)['"];?[ \t]*$/gm;
const EXPORT_DECL_RE = /^export\s+((?:async\s+)?function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm;
const EXPORT_LIST_RE = /^export\s*\{([^}]*)};?[ \t]*$/gm;

export async function bundle(entry) {
  const modules = new Map();
  const order = [];
  let counter = 0;

  async function visit(file, stack) {
    if (stack.includes(file)) throw new Error(`circular import: ${[...stack, file].map((f) => relative(root, f)).join(' -> ')}`);
    if (modules.has(file)) return modules.get(file);
    const src = await readFile(file, 'utf8');
    const mod = { file, id: `__mod${counter++}`, exports: [], code: '' };
    modules.set(file, mod);

    const imports = [];
    let code = src.replace(IMPORT_RE, (m, named, ns, spec) => {
      imports.push({ named, ns, spec });
      return `/*__IMPORT_${imports.length - 1}__*/`;
    });
    for (const imp of imports) await visit(resolve(dirname(file), imp.spec), [...stack, file]);
    code = code.replace(/\/\*__IMPORT_(\d+)__\*\//g, (m, i) => {
      const imp = imports[Number(i)];
      const dep = modules.get(resolve(dirname(file), imp.spec));
      if (imp.ns) return `const ${imp.ns} = ${dep.id};`;
      const parts = imp.named.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
        const [a, b] = s.split(/\s+as\s+/);
        return b ? `${a.trim()}: ${b.trim()}` : a.trim();
      });
      return `const { ${parts.join(', ')} } = ${dep.id};`;
    });
    code = code.replace(EXPORT_DECL_RE, (m, kind, name) => {
      mod.exports.push(name);
      return m.replace(/^export\s+/, '');
    });
    code = code.replace(EXPORT_LIST_RE, (m, list) => {
      for (const s of list.split(',')) {
        const [a, b] = s.trim().split(/\s+as\s+/);
        if (a) mod.exports.push(b ? `${b.trim()}: ${a.trim()}` : a.trim());
      }
      return '';
    });
    if (/^[ \t]*export\s/m.test(code)) throw new Error(`unsupported export syntax in ${relative(root, file)}`);
    if (/^[ \t]*import\s/m.test(code)) throw new Error(`unsupported import syntax in ${relative(root, file)}`);
    mod.code = code.replace(/^[ \t]*\/\/.*\r?\n/gm, ''); // whole-line comments stay in src/, not in the download
    order.push(mod); // post-order: dependencies first
    return mod;
  }

  await visit(resolve(root, entry), []);
  const body = order.map((m) => {
    const name = relative(root, m.file).replace(/\\/g, '/');
    return `// ---- ${name} ----\nconst ${m.id} = (() => {\n${m.code}\nreturn { ${m.exports.join(', ')} };\n})();`;
  }).join('\n\n');
  return { js: `(() => {\n'use strict';\n${body}\n})();\n`, files: order.map((m) => relative(root, m.file).replace(/\\/g, '/')) };
}

export async function build({ out = join(root, 'dist', 'last-seen.html'), quiet = false } = {}) {
  const t0 = performance.now();
  let html = await readFile(join(root, 'index.html'), 'utf8');
  const css = await readFile(join(root, 'styles.css'), 'utf8');
  const { js, files } = await bundle('src/main.js');

  new vm.Script(js, { filename: 'last-seen.bundle.js' }); // throws on any syntax error

  const cssTag = '<link rel="stylesheet" href="styles.css">';
  const jsTag = '<script type="module" src="src/main.js"></script>';
  if (!html.includes(cssTag) || !html.includes(jsTag)) throw new Error('index.html is missing the stylesheet or script tag the build replaces');
  const safeJs = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  html = html
    .replace(cssTag, () => `<style>\n${css}\n</style>`)
    .replace(jsTag, () => `<script>\n${safeJs}</script>`)
    .replace('<html lang="en">', '<html lang="en">\n<!-- LAST SEEN v3 · single-file offline build · MIT License · Copyright (c) 2026 Mohammed Omair -->');

  // Booth rule: nothing may be fetched. Only data: URIs are allowed in src/href.
  const external = [...html.matchAll(/\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]).filter((u) => !u.startsWith('data:') && !u.startsWith('#'));
  if (external.length) throw new Error(`build still references external files: ${external.join(', ')}`);
  const known = html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '').replaceAll(PLAY_URL, ''); // the second is text for the QR code, never opened
  if (/https?:\/\//i.test(known)) throw new Error('build contains an http(s) URL');
  const net = js.match(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts/);
  if (net) throw new Error(`build contains a network call: ${net[0]}`);

  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, html, 'utf8');
  const ms = performance.now() - t0;
  if (!quiet) console.log(`Built ${relative(root, out)}: ${(html.length / 1024).toFixed(1)} KB, ${files.length} modules, ${ms.toFixed(0)} ms`);
  return { out, bytes: html.length, files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
