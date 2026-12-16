// Reloading the page brings Studio back: same globe, same changes, same view
import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { globe, mountViewer } from '../helpers/mountViewer.js';

const STUDIO_BASE = new URL('../../studio/', import.meta.url).href;
const scene = (...names) => ({
  version: 1, locale: 'en', theme: 'photo', planet: { id: 'earth' },
  markers: names.map((name) => ({ id: name, name: { en: name }, description: { en: '' }, lat: 1, lon: 2, alt: 0, visualType: 'dot', category: 'city' })),
  arcs: [], paths: [], regions: [], animations: [], filters: [], dataSources: [],
});
const names = (viewer) => viewer.exportScene().markers.map((m) => m.name.en);
const press = (key, init = {}) => document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 5)); };
const studio = () => window.__studioOverlay ?? null;
const go = (hash) => { window.location.hash = hash; return settle(); };

/** What a reload does: the page goes away, the address and the tab's storage stay. */
function leavePage() {
  window.dispatchEvent(new window.Event('pagehide'));
  const overlay = studio();
  overlay?.onClose?.();
  document.querySelectorAll('globi-viewer').forEach((viewer) => viewer.remove());
  overlay?._overlayEl?.remove();
  window.__studioOverlay = null;
}

async function loadPage(id, ...markers) {
  const viewer = mountViewer();
  if (id) viewer.id = id;
  viewer.setAttribute('studio-base', STUDIO_BASE);
  viewer.setScene(scene(...markers));
  await settle();
  return viewer;
}

before(() => {
  globalThis.sessionStorage = window.sessionStorage;
  globalThis.requestAnimationFrame = (fn) => { setTimeout(fn).unref(); return 0; };
  window.open = () => {};
});

beforeEach(() => {
  globalThis.confirm = () => true;
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  leavePage();
  window.sessionStorage.clear();
});

describe('Studio in the page address', () => {
  it('is there while Studio is open', async () => {
    const viewer = await loadPage('my-map', 'Berlin');
    assert.equal(studio(), null);
    await viewer.openStudio();
    assert.equal(window.location.hash, '#!studio=my-map');
    studio().close();
    assert.equal(window.location.hash, '');
    await settle();
    assert.equal(studio(), null, 'and stays closed');
  });

  it('opens Studio once the page has given the globe its scene', async () => {
    window.history.replaceState(null, '', '/#!studio=my-map');
    const other = mountViewer();
    other.id = 'other';
    other.setScene(scene('Rome'));
    await settle();
    assert.equal(studio(), null, 'another globe does not open');
    const viewer = await loadPage('my-map', 'Berlin');
    assert.equal(studio()?.viewer, viewer);
    assert.deepEqual(names(viewer), ['Berlin']);
  });

  it('opens and closes Studio when the address changes', async () => {
    const viewer = await loadPage('my-map', 'Berlin');
    await go('#!studio=my-map');
    assert.equal(studio()?.viewer, viewer);
    await go('');
    assert.equal(studio(), null);
  });

  it('stays when the user keeps unsaved changes', async () => {
    const viewer = await loadPage('my-map', 'Berlin');
    await viewer.openStudio();
    press('n', { ctrlKey: true });
    globalThis.confirm = () => false;
    await go('#faq');
    assert.ok(studio());
    assert.equal(window.location.hash, '#!studio=my-map');
  });
});

describe('Studio after a reload', () => {
  it('has the unsaved changes and the view', async () => {
    let viewer = await loadPage('my-map', 'Berlin');
    await viewer.openStudio();
    press('a', { ctrlKey: true });
    press('d', { ctrlKey: true });
    assert.equal(names(viewer).length, 2);
    viewer.flyTo({ lat: 10, lon: 20 }, { zoom: 3 });

    leavePage();
    viewer = await loadPage('my-map', 'Berlin');
    assert.equal(studio()?.viewer, viewer);
    assert.equal(names(viewer).length, 2);
    assert.deepEqual(globe.camera, { centerLat: 10, centerLon: 20, zoom: 3 });
    assert.equal(studio().isDirty, true, 'still counts as unsaved');

    studio().close(); // discard
    assert.deepEqual(names(viewer), ['Berlin']);
    assert.equal(window.sessionStorage.length, 0);
  });

  it('has the changes that were saved to a file, and still counts them as saved', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = () => {};
    await (await loadPage('my-map', 'Berlin')).openStudio();
    press('a', { ctrlKey: true });
    press('d', { ctrlKey: true });
    press('s', { ctrlKey: true });
    leavePage();
    const viewer = await loadPage('my-map', 'Berlin');
    assert.equal(names(viewer).length, 2);
    assert.equal(studio().isDirty, false);
  });

  it('shows the current map of the page if nothing was changed', async () => {
    await (await loadPage('my-map', 'Berlin')).openStudio();
    leavePage();
    const viewer = await loadPage('my-map', 'Paris');
    assert.ok(studio());
    assert.deepEqual(names(viewer), ['Paris']);
    assert.equal(studio().isDirty, false);
  });

  it('starts fresh when Studio is opened again without the address', async () => {
    await (await loadPage('my-map', 'Berlin')).openStudio();
    press('n', { ctrlKey: true });
    leavePage();
    window.history.replaceState(null, '', '/');
    const viewer = await loadPage('my-map', 'Berlin');
    assert.equal(studio(), null);
    await viewer.openStudio();
    assert.deepEqual(names(viewer), ['Berlin']);
    assert.equal(studio().isDirty, false);
  });
});
