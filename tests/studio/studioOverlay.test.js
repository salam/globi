import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

let StudioOverlay, dom;
beforeEach(async () => {
  dom = new JSDOM('<!DOCTYPE html><html><head></head><body><div id="host"><div id="viewer"></div></div></body></html>');
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.confirm = () => true;
  ({ StudioOverlay } = await import('../../studio/studioOverlay.js'));
});

describe('StudioOverlay', () => {
  it('creates overlay on document.body', async () => {
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    const overlayEl = document.querySelector('.studio-overlay');
    assert.ok(overlayEl, 'overlay element should exist');
    overlay.close();
  });

  it('reparents viewer into overlay viewport', async () => {
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    const viewport = document.querySelector('.studio-overlay .viewport');
    assert.ok(viewport, 'viewport slot should exist');
    assert.equal(viewer.parentElement, viewport, 'viewer should be inside viewport');
    overlay.close();
  });

  it('restores viewer to original position on close', async () => {
    const viewer = document.getElementById('viewer');
    const host = document.getElementById('host');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    overlay.close();
    assert.equal(viewer.parentElement, host, 'viewer should be back in host');
    assert.ok(!document.querySelector('.studio-overlay'), 'overlay should be removed');
  });

  it('blocks close when isDirty and user cancels', async () => {
    globalThis.confirm = () => false;
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    overlay.isDirty = true;
    overlay.close();
    assert.ok(document.querySelector('.studio-overlay'), 'overlay should still exist');
    // Cleanup
    globalThis.confirm = () => true;
    overlay.close();
  });

  it('uses .studio class and #studio id on inner container', async () => {
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer);
    await overlay.open();
    const studioDiv = document.querySelector('.studio-overlay .studio');
    assert.ok(studioDiv, 'should use .studio class to match styles.css');
    assert.equal(studioDiv.id, 'studio', 'should use #studio id for app.js');
    overlay.close();
  });

  it('injects Studio CSS link into head', async () => {
    const viewer = document.getElementById('viewer');
    const overlay = new StudioOverlay(viewer, { studioBase: '/studio/' });
    await overlay.open();
    const link = document.querySelector('link[data-studio]');
    assert.ok(link, 'CSS link should be injected');
    assert.ok(link.href.includes('styles.css'), 'should point to styles.css');
    overlay.close();
    assert.ok(!document.querySelector('link[data-studio]'), 'CSS link should be removed on close');
  });

  // BUG36b: SceneGraph boots on #scene-graph-dock, which index.html places
  // between the tool strip and the viewport.
  it('creates the scene graph dock between tool strip and viewport (BUG36b)', async () => {
    const overlay = new StudioOverlay(document.getElementById('viewer'));
    await overlay.open();
    const dock = document.querySelector('.studio-overlay #scene-graph-dock');
    assert.ok(dock, 'scene graph dock should exist');
    assert.equal(dock.className, 'scene-graph-dock');
    assert.equal(dock.previousElementSibling.id, 'tool-strip');
    assert.equal(dock.nextElementSibling.id, 'viewport');
    overlay.close();
  });

  // BUG36c: the single-file bundle brings its own CSS and app.
  it('skips the CSS link when _cssInjected is set (BUG36c)', async () => {
    const overlay = new StudioOverlay(document.getElementById('viewer'));
    overlay._cssInjected = true;
    await overlay.open();
    assert.ok(!document.querySelector('link[data-studio]'));
    overlay.close();
  });

  // BUG36c
  it('skips importing app.js when _appBundled is set (BUG36c)', async () => {
    const warn = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args.join(' '));
    try {
      // A studioBase without app.js: attempting the import logs a warning
      const overlay = new StudioOverlay(document.getElementById('viewer'), { studioBase: '/missing/' });
      overlay._appBundled = true;
      await overlay.open();
      overlay.close();
    } finally {
      console.warn = warn;
    }
    assert.deepEqual(warnings, []);
  });

  // BUG36c: "Open Studio" is also in the context menu of the viewer inside Studio
  it('does not stack a second overlay while one is open (BUG36c)', async () => {
    const viewer = document.getElementById('viewer');
    const first = new StudioOverlay(viewer);
    await first.open();
    await new StudioOverlay(viewer).open();
    assert.equal(document.querySelectorAll('.studio-overlay').length, 1);
    assert.equal(window.__studioOverlay, first);
    first.close();
  });

  // BUG36d: a discarded session must not leave the overlay dirty
  it('resets isDirty after a confirmed close (BUG36d)', async () => {
    const overlay = new StudioOverlay(document.getElementById('viewer'));
    await overlay.open();
    overlay.isDirty = true;
    overlay.close();
    assert.equal(overlay.isDirty, false);
  });
});
