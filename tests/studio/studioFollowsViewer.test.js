// BUG39f: changes made to the viewer while Studio is open ("Drop marker here",
// window.globi calls) reached only the viewer's scene. Studio's own copy did not
// follow, so they were missing from its list and the next edit removed them.
// Runs the real viewer inside the real Studio; only WebGL is replaced.
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer } from '../helpers/mountViewer.js';

const { window } = globalThis;
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.confirm = () => true;

const { StudioOverlay } = await import('../../studio/studioOverlay.js');
const STUDIO_BASE = new URL('../../studio/', import.meta.url).href;

const SCENE = {
  version: 1,
  locale: 'en',
  initialLat: 47,
  markers: [{ id: 'm1', name: { en: 'Berlin' }, lat: 52.5, lon: 13.4 }],
  arcs: [{ id: 'a1', name: { en: 'Route' }, start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 } }],
};

const ids = (list) => list.map((entry) => entry.id);

describe('Studio follows changes made in the viewer (BUG39f)', () => {
  let viewer, overlay;

  function press(key, init = {}) {
    document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  }
  const undo = () => press('z', { ctrlKey: true });
  const redo = () => press('z', { ctrlKey: true, shiftKey: true });
  const listText = () => document.querySelector('#scene-graph-dock').textContent;

  /** Any edit in Studio: it sends Studio's copy of the scene to the viewer. */
  function editInStudio() {
    press('Escape');
    const select = document.querySelector('#properties [data-field="theme"]');
    select.value = 'grayscale-flat';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(viewer.exportScene().theme, 'grayscale-flat');
  }

  beforeEach(async () => {
    viewer = mountViewer();
    viewer.setScene(SCENE);
    overlay = new StudioOverlay(viewer, { studioBase: STUDIO_BASE });
    await overlay.open();
    assert.equal(overlay.isDirty, false, 'opening Studio is not a change');
  });

  afterEach(() => {
    overlay.close();
    viewer.remove();
  });

  it('lists an added marker, keeps it on the next edit, and can undo it', () => {
    const id = window.globi.addMarker({ name: 'Dropped here', lat: 1, lon: 2 });
    assert.match(listText(), /Dropped here/);
    assert.equal(overlay.isDirty, true, 'it would be saved, so it counts as unsaved');

    editInStudio();
    assert.deepEqual(ids(viewer.exportScene().markers), ['m1', id]);

    undo();
    assert.deepEqual(ids(viewer.exportScene().markers), ['m1', id], 'first undo takes back the edit only');
    undo();
    assert.deepEqual(ids(viewer.exportScene().markers), ['m1'], 'second undo takes back the marker');
    assert.doesNotMatch(listText(), /Dropped here/);
    redo();
    assert.deepEqual(ids(viewer.exportScene().markers), ['m1', id]);
  });

  it('keeps changed and removed items', () => {
    window.globi.updateMarker('m1', { lat: 10 });
    window.globi.removeArc('a1');
    editInStudio();
    const scene = viewer.exportScene();
    assert.equal(scene.markers[0].lat, 10);
    assert.deepEqual(scene.arcs, []);
  });

  it('follows numeric ids and renamed ids', () => {
    window.globi.addMarker({ id: 5, name: 'Five', lat: 1, lon: 2 });
    window.globi.updateMarker('m1', { id: 'berlin' });
    editInStudio();
    assert.deepEqual(ids(viewer.exportScene().markers), ['berlin', '5']);
  });

  it('counts one theme or planet switch as one undo step', () => {
    viewer.setTheme('wireframe-flat');
    viewer.setPlanet('mars');
    undo();
    assert.equal(viewer.exportScene().planet.id, 'earth');
    assert.equal(viewer.exportScene().theme, 'wireframe-flat');
    undo();
    assert.equal(viewer.exportScene().theme, 'photo');
  });

  it('keeps a projection that came with a loaded scene', () => {
    window.globi.loadScene({ ...SCENE, projection: 'equirectangular' });
    editInStudio();
    assert.equal(viewer.exportScene().projection, 'equirectangular');
  });

  it('keeps settings only Studio knows, such as the start position', () => {
    press('Escape');
    const input = () => document.querySelector('#properties [data-field="initialLat"]');
    input().value = '33';
    input().dispatchEvent(new window.Event('change', { bubbles: true }));
    window.globi.addMarker({ name: 'Another', lat: 1, lon: 2 });
    assert.equal(input().value, '33');
  });

  // BUG100
  it('flies to the starting view when a map is opened, not on every edit', async () => {
    const camera = { lat: 47, lon: 8, zoom: 2 };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true, value: { clipboard: { readText: async () => JSON.stringify({ ...SCENE, camera }) } },
    });
    const saved = [];
    globalThis.Blob = class { constructor([text]) { saved.push(JSON.parse(text)); } };
    globalThis.URL.createObjectURL = () => 'blob:';
    const flights = [];
    viewer.flyTo = (target) => flights.push(target);

    document.querySelector('#menu-bar [data-action="newFromClipboard"]').click();
    await new Promise((resolve) => { setTimeout(resolve); });
    assert.deepEqual(flights, [camera]);

    editInStudio();
    undo();
    redo();
    assert.deepEqual(flights, [camera]);
    assert.equal(viewer.exportScene().theme, 'grayscale-flat');

    let drawn = 0;
    viewer.addEventListener('sceneChange', () => { drawn += 1; });
    press(' ');
    assert.ok(document.querySelector('.studio.preview'));
    press(' ');
    assert.equal(document.querySelector('.studio.preview'), null);
    assert.equal(drawn, 1, 'the map is drawn again after the preview');
    assert.deepEqual(flights, [camera]);

    window.HTMLAnchorElement.prototype.click = () => {};
    press('s', { ctrlKey: true });
    assert.deepEqual(saved.at(-1).camera, camera, 'it stays in the file');
  });

  it('does not add an undo step when nothing changed', () => {
    window.globi.updateMarker('missing', { lat: 1 });
    window.globi.removeArc('missing');
    assert.equal(overlay.isDirty, false);
  });

  // Pages with live data (the ISS demo on the homepage) set their own full scene
  // again and again. Following that would remove what the user made in Studio.
  it('keeps Studio work when the page refreshes its own scene', () => {
    const id = window.globi.addMarker({ name: 'Dropped here', lat: 1, lon: 2 });
    viewer.setScene({ ...SCENE, markers: [{ ...SCENE.markers[0], lat: 50 }] });
    assert.match(listText(), /Dropped here/);

    const second = window.globi.addMarker({ name: 'After the refresh', lat: 3, lon: 4 });
    assert.deepEqual(ids(viewer.exportScene().markers), ['m1', id, second], 'the globe shows all of Studio again');
  });
});
