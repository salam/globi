// Where a map opens: the scene's "camera" field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';

const PLANET = { id: 'earth', rotationSpeed: 0 };

/** Opens a map and waits until the flight to its starting view is over. */
function open(t, scene, zoomBefore) {
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  if (zoomBefore) viewer.flyTo({ lat: 0, lon: 0 }, { zoom: zoomBefore });
  viewer.setScene({ version: 1, planet: PLANET, markers: [], ...scene });
  runFrame(performance.now() + 5000);
  const { centerLat, centerLon, zoom } = viewer.getCameraState();
  return [centerLat, centerLon, zoom].map((value) => Number(value.toFixed(6)));
}

// BUG102: the starting zoom was ignored
for (const projection of ['globe', 'equirectangular']) {
  test(`a map opens at its starting zoom (${projection})`, (t) => {
    assert.deepEqual(open(t, { projection, camera: { lat: 47, lon: 8, zoom: 2.2 } }), [47, 8, 2.2]);
  });
}

test('the usual zoom limits apply to the starting zoom', (t) => {
  assert.deepEqual(open(t, { camera: { lat: 47, lon: 8, zoom: 50 } }), [47, 8, 2.7]);
});

test('without a usable starting zoom the zoom stays as it was', (t) => {
  for (const zoom of [undefined, null, '2', Number.NaN]) {
    assert.deepEqual(open(t, { camera: { lat: 47, lon: 8, zoom } }, 1.4), [47, 8, 1.4], String(zoom));
  }
});

test('a zoom without a place zooms where the map is', (t) => {
  assert.deepEqual(open(t, { camera: { zoom: 2.2 } }, 1.4), [0, 0, 2.2]);
  assert.deepEqual(open(t, { projection: 'equirectangular', camera: { zoom: 2.2 } }, 1.4), [0, 0, 2.2]);
  assert.deepEqual(open(t, { camera: {} }, 1.4), [0, 0, 1.4]);
});

// The Example Playground flies to a new pin this way
test('a zoom in the options of a flight is for the globe, as without a duration', (t) => {
  for (const [projection, expected] of [['globe', 1.1], ['equirectangular', 1.9]]) {
    for (const durationMs of [0, 900]) {
      const viewer = mountViewer();
      t.after(() => viewer.remove());
      viewer.setScene({ version: 1, planet: PLANET, projection, markers: [] });
      viewer.flyTo({ lat: 0, lon: 0, zoom: 1.9 }, { zoom: 1.9 });
      viewer.flyTo({ lat: 47, lon: 8 }, { durationMs, zoom: 1.1 });
      runFrame(performance.now() + 5000);
      assert.equal(viewer.getCameraState().zoom, expected, `${projection}, ${durationMs} ms`);
    }
  }
});
