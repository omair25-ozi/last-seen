import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { build } from '../build.mjs';

test('build makes one self-contained offline HTML file', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'scouted-'));
  try {
    const out = join(dir, 'scouted.html');
    const { bytes, files } = await build({ out, quiet: true });
    const html = await readFile(out, 'utf8');
    t.diagnostic(`${(bytes / 1024).toFixed(1)} KB, ${files.length} modules inlined`);
    assert.ok(files.includes('src/main.js') && files.includes('src/session.js'));
    assert.ok(!/<script[^>]+src=/i.test(html), 'no external scripts');
    assert.ok(!/<link[^>]+stylesheet/i.test(html), 'no external stylesheets');
    assert.ok(!/\bimport\s*\{/.test(html) && !/^\s*export\s/m.test(html), 'no ES module syntax left');
    const refs = [...html.matchAll(/\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]);
    assert.ok(refs.every((u) => u.startsWith('data:')), `external reference: ${refs}`);
    assert.ok(!/@import|\burl\(/.test(html.slice(0, html.indexOf('</style>'))), 'no external CSS or fonts');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(html), 'no network calls');
    assert.match(html, /<title>SCOUTED<\/title>/);
    const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
    assert.doesNotThrow(() => new vm.Script(js), 'bundle parses');
    assert.match(html, /<style>[\s\S]*--sky[\s\S]*<\/style>/);
    assert.ok(bytes < 400 * 1024, 'small enough for any booth laptop');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
