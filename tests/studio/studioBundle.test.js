// tests/studio/studioBundle.test.js — BUG36c: single-file Studio bundle
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

let StudioOverlay;

before(async () => {
  // Bundle the real entry point, with a stub app that only counts its boots
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../../studio/studioBundle.js', import.meta.url))],
    bundle: true,
    format: 'esm',
    write: false,
    loader: { '.css': 'text' },
    plugins: [{
      name: 'stub-app',
      setup(b) {
        b.onLoad({ filter: /studio\/app\.js$/ }, () => ({
          contents: 'export async function boot() { globalThis.__boots++; if (globalThis.__bootFails) throw new Error("boot failed"); }',
        }));
      },
    }],
  });
  const source = Buffer.from(result.outputFiles[0].contents).toString('base64');
  ({ StudioOverlay } = await import(`data:text/javascript;base64,${source}`));
});

beforeEach(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body><div id="host"><div id="viewer"></div></div></body></html>');
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.confirm = () => true;
  globalThis.__boots = 0;
  globalThis.__bootFails = false;
});

describe('Studio bundle (BUG36c)', () => {
  it('is built as dist/globi-studio.js', () => {
    const script = readFileSync(new URL('../../tools/build.mjs', import.meta.url), 'utf8');
    assert.match(script, /name: 'globi-studio',\s*entryPoints: \[resolve\(ROOT, 'studio\/studioBundle\.js'\)\]/);
  });

  it('uses its own CSS and boots once per open', async () => {
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    await overlay.open(); // already open: no second boot
    assert.equal(globalThis.__boots, 1);
    assert.equal(document.querySelectorAll('style[data-globi-studio]').length, 1);
    assert.ok(!document.querySelector('link[data-studio]'));
    overlay.close();
    assert.ok(!document.querySelector('style[data-globi-studio]'));

    await new StudioOverlay(viewer).open();
    assert.equal(globalThis.__boots, 2);
  });

  it('keeps its CSS when the user cancels closing', async () => {
    const overlay = new StudioOverlay(document.getElementById('viewer'));
    await overlay.open();
    overlay.isDirty = true;
    globalThis.confirm = () => false;
    overlay.close();
    assert.ok(document.querySelector('.studio-overlay'));
    assert.ok(document.querySelector('style[data-globi-studio]'));
  });

  it('removes its overlay and rejects when boot fails, so the viewer can fall back', async () => {
    globalThis.__bootFails = true;
    const viewer = document.getElementById('viewer');
    await assert.rejects(new StudioOverlay(viewer).open(), /boot failed/);
    assert.ok(!document.querySelector('.studio-overlay'));
    assert.ok(!document.querySelector('style[data-globi-studio]'));
    assert.equal(viewer.parentElement.id, 'host');
  });
});
