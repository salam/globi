// BUG46: items hidden with Studio's eye icon stayed on the globe, because the
// `visible` flag was dropped while loading the scene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { GlobeController } from '../src/controller/globeController.js';
import { FlatMapRenderer } from '../src/renderer/flatMapRenderer.js';
import { AttributionManager } from '../src/renderer/attributionManager.js';
import { ViewStateQuery } from '../src/accessibility/viewStateQuery.js';
import { clusterMarkers, normalizeScene } from '../src/scene/schema.js';
import { exportSceneToJSON, importSceneFromJSON } from '../src/io/json.js';

const SQUARE = { type: 'Polygon', coordinates: [[[0, 0], [5, 0], [5, 5], [0, 5], [0, 0]]] };
const KINDS = ['markers', 'arcs', 'paths', 'regions'];

/** One shown and one hidden item of each kind. */
function makeScene(overrides = {}) {
  const pair = (kind, fields) => [
    { id: `${kind}-shown`, name: { en: `${kind} shown` }, ...fields },
    { id: `${kind}-hidden`, name: { en: `${kind} hidden` }, ...fields, visible: false },
  ];
  return {
    version: 1,
    locale: 'en',
    markers: pair('marker', { lat: 1, lon: 1, color: '#ff0000' }),
    arcs: pair('arc', { start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 } }),
    paths: pair('path', { points: [{ lat: 0, lon: 0 }, { lat: 5, lon: 5 }] }),
    regions: pair('region', { geojson: SQUARE }),
    ...overrides,
  };
}

function makeController() {
  const received = { scene: null };
  const renderer = {
    init() {}, resize() {}, flyTo() {}, destroy() {},
    getCameraState: () => ({ centerLat: 0, centerLon: 0, zoom: 1 }),
    renderScene(scene) { received.scene = scene; },
  };
  return { controller: new GlobeController({ renderer }), received };
}

test('BUG46 – the hidden flag reaches the renderer for every kind of item', () => {
  const { controller, received } = makeController();
  controller.setScene(makeScene());
  for (const kind of KINDS) {
    const [shown, hidden] = received.scene[kind];
    assert.equal(hidden.visible, false, `${kind}: hidden item must stay hidden`);
    assert.notEqual(shown.visible, false, `${kind}: shown item must stay shown`);
  }
});

test('BUG46 – an item shown again loses the flag', () => {
  const { controller, received } = makeController();
  controller.setScene(makeScene());
  const scene = controller.getScene();
  delete scene.markers[1].visible;
  controller.setScene(scene);
  assert.notEqual(received.scene.markers[1].visible, false);
});

test('BUG46 – hidden items stay hidden after saving and reopening', () => {
  const reopened = importSceneFromJSON(exportSceneToJSON(makeScene()));
  for (const kind of KINDS) {
    assert.equal(reopened[kind][1].visible, false, kind);
  }
});

test('BUG46 – scenes without hidden items do not gain a visible field', () => {
  const scene = normalizeScene(makeScene());
  for (const kind of KINDS) assert.equal('visible' in scene[kind][0], false, kind);
});

test('BUG46 – hidden markers are not counted in label groups', () => {
  const scene = normalizeScene(makeScene());
  assert.equal(scene.markers[0]._clusterSize, 1);
  clusterMarkers(scene.markers, { enabled: true, thresholdDeg: 2 });
  assert.equal(scene.markers[0]._clusterSize, 1);
});

test('BUG46 – hidden items are left out of descriptions and source credits', () => {
  const scene = {
    ...makeScene({ dataSources: [{ id: 'src', name: 'Source', shortName: 'S' }] }),
    regions: [],
  };
  scene.markers[1].sourceId = 'src';

  const query = new ViewStateQuery();
  query.setRenderer({
    getCameraState: () => ({ centerLat: 0, centerLon: 0, zoom: 1 }),
    projectPointToClient: (point) => ({ clientX: 50 + point.lon, clientY: 50 + point.lat, visible: true }),
    getCanvasRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
  });
  const visible = query.getVisibleEntities(scene);
  for (const kind of ['markers', 'arcs', 'paths']) {
    assert.deepEqual(visible[kind].map((e) => e.id), [`${kind.slice(0, -1)}-shown`], kind);
  }

  const sources = new AttributionManager().categorizeSources(
    scene,
    () => ({ clientX: 50, clientY: 50, visible: true }),
    { left: 0, top: 0, right: 100, bottom: 100 },
  );
  assert.deepEqual(sources.visible, []);
});

// ── Flat map ──

function withFlatMap(run) {
  const { window } = new JSDOM('<!DOCTYPE html><body></body>');
  const noop = () => {};
  const strokes = [];
  const ctx = new Proxy({ stroke() { strokes.push(this.strokeStyle); } }, {
    get: (target, key) => target[key] ?? noop,
    set: (target, key, value) => { target[key] = value; return true; },
  });
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  window.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200 });
  const container = window.document.createElement('div');
  window.document.body.appendChild(container);

  const replacements = {
    window,
    document: window.document,
    getComputedStyle: window.getComputedStyle.bind(window),
    fetch: () => new Promise(noop),
    Image: class {},
    requestAnimationFrame: () => 0,
  };
  const saved = Object.keys(replacements).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(replacements)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  try {
    const renderer = new FlatMapRenderer();
    renderer.init(container);
    renderer.setProjection('equirectangular');
    renderer.resize(400, 200);
    run({ renderer, container, strokes });
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

/** Only hidden items, so anything drawn or clickable is a mistake. */
function hiddenOnlyScene() {
  return normalizeScene({
    version: 1,
    locale: 'en',
    projection: 'equirectangular',
    markers: [{ id: 'm', name: { en: 'Secret' }, lat: 0, lon: 0, visible: false }],
    arcs: [{ id: 'a', start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 }, color: '#aa0001', visible: false }],
    paths: [{ id: 'p', points: [{ lat: 0, lon: 0 }, { lat: 5, lon: 5 }], color: '#aa0002', visible: false }],
    regions: [],
  });
}

test('BUG46 – the flat map neither draws nor selects hidden items', () => {
  withFlatMap(({ renderer, container, strokes }) => {
    strokes.length = 0;
    renderer.renderScene(hiddenOnlyScene());
    assert.equal(strokes.includes('#aa0001'), false, 'arc');
    assert.equal(strokes.includes('#aa0002'), false, 'path');
    assert.equal(container.textContent.includes('Secret'), false, 'label');
    assert.equal(renderer.hitTest(200, 100), null, 'click');
  });
});

test('BUG46 – "Show Hidden Objects" also works on the flat map', () => {
  withFlatMap(({ renderer, container, strokes }) => {
    renderer.renderScene(hiddenOnlyScene());
    strokes.length = 0;
    renderer.setStudioOptions({ showHiddenObjects: true });
    assert.ok(strokes.includes('#aa0001'), 'arc');
    assert.ok(strokes.includes('#aa0002'), 'path');
    assert.ok(container.textContent.includes('Secret'), 'label');
    assert.equal(renderer.hitTest(200, 100)?.id, 'm', 'click');
  });
});
