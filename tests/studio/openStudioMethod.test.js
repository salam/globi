// The viewer opens its own scene in Studio when a page calls openStudio(), e.g. from a button
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { globe, mountViewer } from '../helpers/mountViewer.js';

const SCENE = {
  version: 1, locale: 'en', theme: 'photo', planet: { id: 'earth' },
  markers: [{ id: 'm1', name: { en: 'Berlin' }, description: { en: '' }, lat: 52.5, lon: 13.4, alt: 0, visualType: 'dot', category: 'city' }],
  arcs: [], paths: [], regions: [], animations: [], filters: [], dataSources: [],
};

describe('viewer.openStudio()', () => {
  it('opens Studio with the scene and camera of this viewer', async () => {
    globalThis.sessionStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = v; }, removeItem(k) { delete this.store[k]; } };
    globalThis.requestAnimationFrame = (fn) => { fn(0); return 0; };
    const viewer = mountViewer();
    viewer.setAttribute('studio-base', new URL('../../studio/', import.meta.url).href);
    viewer.setScene(SCENE);
    viewer.flyTo({ lat: 26.5, lon: 56.2 }, { zoom: 2.7 });
    globalThis.requestAnimationFrame = () => 0;

    await viewer.openStudio();

    assert.ok(document.querySelector('.studio-overlay #viewport globi-viewer') === viewer);
    assert.deepEqual(viewer.exportScene().markers.map((m) => m.id), ['m1']);
    assert.match(document.querySelector('#scene-graph-dock').textContent, /Berlin/);
    assert.deepEqual(globe.camera, { centerLat: 26.5, centerLon: 56.2, zoom: 2.7 });
    window.__studioOverlay.close();
  });
});
