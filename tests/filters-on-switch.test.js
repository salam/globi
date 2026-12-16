// BUG103: the filters and the search of the reader stay when the map switches between globe and
// flat map. Real globe and flat map; what they are asked to show is read at their door.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';
import { FlatMapRenderer } from '../src/renderer/flatMapRenderer.js';
import { ThreeGlobeRenderer } from '../src/renderer/threeGlobeRenderer.js';

const { window } = globalThis;
const KINDS = ['filterMarkers', 'filterCallouts', 'filterArcs', 'filterPaths'];
const marker = (id, lon, category, month) => ({ id, name: { en: id }, lat: 0, lon, category, timestamp: `2026-${month}-01T00:00:00Z` });
const line = { start: { lat: 0, lon: 0 }, end: { lat: 5, lon: 5 } };
const points = [{ lat: 0, lon: 0 }, { lat: 5, lon: 5 }];
const MAP = {
  version: 1, planet: { id: 'earth', rotationSpeed: 0 },
  markers: [marker('Bern', -20, 'city', '02'), marker('Rome', 0, 'city', '08'), marker('Cargo', 20, 'ship', '08')],
  arcs: [{ id: 'flight', category: 'city', ...line }, { id: 'ferry', category: 'ship', ...line }],
  paths: [{ id: 'road', category: 'city', points }, { id: 'lane', category: 'ship', points }],
  timeRange: { min: '2026-01-01', max: '2026-12-31' },
  filters: [{ id: 'f', label: 'Show', options: [{ value: 'all', label: 'All', categories: [] }, { value: 'city', label: 'Cities', categories: ['city'] }, { value: 'ship', label: 'Ships', categories: ['ship'] }] }],
};
const NONE = { filterMarkers: null, filterCallouts: null, filterArcs: null, filterPaths: null };

function setUp(t, scene = MAP) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // What each of the two maps shows; a newly drawn globe starts without filters
  const shown = { globe: { ...NONE }, flat: { ...NONE } };
  for (const [name, { prototype }] of [['globe', ThreeGlobeRenderer], ['flat', FlatMapRenderer]]) {
    for (const kind of KINDS) {
      const original = prototype[kind];
      t.mock.method(prototype, kind, function filter(ids) {
        shown[name][kind] = ids;
        return original.call(this, ids);
      });
    }
  }
  const { renderScene } = ThreeGlobeRenderer.prototype;
  t.mock.method(ThreeGlobeRenderer.prototype, 'renderScene', function draw(...args) {
    Object.assign(shown.globe, NONE);
    return renderScene.apply(this, args);
  });
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  viewer.setScene(scene);
  runFrame();
  const $ = (selector) => viewer.shadowRoot.querySelector(selector);
  const choose = (selector, value) => {
    $(selector).value = value;
    $(selector).dispatchEvent(new window.Event('change'));
  };
  const search = (text) => {
    $('.search-input').value = text;
    $('.search-input').dispatchEvent(new window.Event('input'));
    t.mock.timers.tick(200);
  };
  const names = () => [...viewer.shadowRoot.querySelectorAll('.stage div')]
    .filter((div) => !div.children.length && div.style.transform === 'translate(-50%, -100%)').map((div) => div.textContent);
  return { viewer, shown, $, choose, search, names, toggle: () => $('.projection-toggle').click() };
}

const CITIES = { filterMarkers: ['Bern', 'Rome'], filterCallouts: ['Bern', 'Rome'], filterArcs: ['flight'], filterPaths: ['road'] };

test('a chosen category stays on both maps', (t) => {
  const { shown, choose, toggle, names, $ } = setUp(t);
  choose('.marker-filter', 'city');
  toggle();
  assert.equal($('.marker-filter').value, 'city');
  assert.deepEqual(shown.flat, CITIES);
  assert.deepEqual(names(), ['Bern', 'Rome']);
  toggle();
  assert.deepEqual(shown.globe, CITIES);
});

test('a choice taken back on one map is gone on the other', (t) => {
  const { shown, choose, toggle, names } = setUp(t);
  toggle();
  choose('.marker-filter', 'city');
  toggle();
  choose('.marker-filter', 'all');
  toggle();
  assert.deepEqual(shown.flat, NONE);
  assert.deepEqual(names(), ['Bern', 'Rome', 'Cargo']);
});

test('the filter used last wins on the other map as well', (t) => {
  const { shown, choose, search, toggle } = setUp(t);
  choose('.time-from', '2026-06-01');
  choose('.marker-filter', 'city');
  toggle();
  assert.deepEqual(shown.flat, CITIES);
  choose('.time-from', '2026-07-01');
  toggle();
  assert.deepEqual(shown.globe, { ...CITIES, filterMarkers: ['Rome', 'Cargo'], filterCallouts: ['Rome', 'Cargo'] });
  search('bern');
  toggle();
  assert.deepEqual(shown.flat, { ...CITIES, filterMarkers: ['Rome', 'Cargo'], filterCallouts: ['Bern'] });
});

test('a switch does not scroll the page', (t) => {
  const { shown, choose, toggle } = setUp(t);
  toggle();
  assert.deepEqual(shown.flat, NONE);
  let scrolled = 0;
  t.mock.method(window.HTMLElement.prototype, 'scrollIntoView', () => { scrolled += 1; });
  choose('.marker-filter', 'ship');
  assert.equal(scrolled, 1, 'only for the reader');
  toggle();
  assert.equal(scrolled, 1);
});

test('another map on the flat map starts without the filters of the map before', (t) => {
  const { viewer, shown, choose, search, toggle, names, $ } = setUp(t);
  choose('.marker-filter', 'city');
  toggle();
  viewer.setScene({ ...MAP, projection: 'equirectangular', markers: [marker('Oslo', 10, 'city', '03')] });
  assert.equal($('.marker-filter').value, 'all');
  assert.deepEqual(shown.flat, NONE);
  assert.deepEqual(names(), ['Oslo']);

  search('os');
  viewer.setScene({ ...MAP, projection: 'equirectangular', markers: [marker('Ostend', 10, 'city', '03'), marker('Faro', 20, 'city', '03')] });
  assert.equal($('.search-input').value, 'os');
  assert.deepEqual(names(), ['Ostend'], 'a search looks for the names of the new map');
});

// BUG103b
test('a search stays on the globe when another map is set', (t) => {
  const { viewer, shown, search } = setUp(t);
  search('os');
  viewer.setScene({ ...MAP, markers: [marker('Ostend', 10, 'city', '03'), marker('Faro', 20, 'city', '03')] });
  assert.deepEqual(shown.globe, { ...NONE, filterCallouts: ['Ostend'] });
});

// BUG103c: the globe builds its names again when the zoom changes
function zooming(t, scene) {
  const map = setUp(t, scene);
  const opacities = () => Object.fromEntries([...map.viewer.shadowRoot.querySelectorAll('.globe-callout-label')]
    .filter((div) => div.isConnected && div.style.display !== 'none').map((div) => [div.textContent, div.style.opacity]));
  const zoom = (value) => {
    map.viewer.flyTo({ lat: 0, lon: 0 }, { zoom: value });
    runFrame();
    runFrame();
  };
  zoom(1);
  return { ...map, opacities, zoom };
}

test('names faded by a search or a filter stay faded when the zoom changes', (t) => {
  const { search, choose, opacities, zoom } = zooming(t);
  search('bern');
  zoom(2);
  assert.deepEqual(opacities(), { Bern: '1', Rome: '0.2', Cargo: '0.2' });
  choose('.marker-filter', 'ship');
  zoom(1.5);
  assert.deepEqual(opacities(), { Bern: '0.2', Rome: '0.2', Cargo: '1' });
});

test('names stay at full strength after a search is cleared, also when the zoom changes', (t) => {
  const { search, opacities, zoom } = zooming(t);
  search('bern');
  zoom(2);
  search('');
  zoom(1.5);
  assert.ok(Object.values(opacities()).every((opacity) => opacity !== '0.2'), JSON.stringify(opacities()));
});

test('a filter does not return on the next map when the zoom changes', (t) => {
  const { viewer, choose, opacities, zoom } = zooming(t);
  choose('.marker-filter', 'city');
  viewer.setScene(MAP);
  zoom(2);
  assert.ok(Object.values(opacities()).every((opacity) => opacity !== '0.2'), JSON.stringify(opacities()));
});

test('a search stays on a map that flies to its starting zoom', (t) => {
  const { viewer, search, opacities } = zooming(t);
  search('bern');
  viewer.setScene({ ...MAP, camera: { lat: 0, lon: 0, zoom: 2 } });
  for (let i = 1; i <= 30; i++) runFrame(performance.now() + i * 100);
  assert.equal(viewer.getCameraState().zoom, 2);
  assert.deepEqual(opacities(), { Bern: '1', Rome: '0.2', Cargo: '0.2' });
});

test('waiting labels stay closed, and open ones open, when the zoom changes with a filter', (t) => {
  const waiting = { ...MAP, markers: MAP.markers.map((m) => ({ ...m, calloutMode: 'click' })) };
  const { choose, opacities, zoom, viewer, $ } = zooming(t, waiting);
  choose('.marker-filter', 'city');
  const { clientX, clientY } = viewer.projectPointToClient({ lat: 0, lon: 0 });
  for (const type of ['pointerdown', 'pointerup']) {
    $('.stage').dispatchEvent(Object.assign(new window.MouseEvent(type, { clientX, clientY }), { pointerId: 1, pointerType: 'mouse' }));
  }
  zoom(2);
  assert.deepEqual(Object.keys(opacities()), ['Rome']);
});
