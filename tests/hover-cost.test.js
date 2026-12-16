// Looking for the marker under the mouse costs time with every move, so only maps with
// labels that wait for the mouse do it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';
import { GlobeController } from '../src/controller/globeController.js';

const { window } = globalThis;
const marker = (id, lon, calloutMode) => ({ id, name: { en: id }, lat: 0, lon, calloutMode });

test('moving the mouse looks for a marker only if one has a label for that', (t) => {
  const markerAt = t.mock.method(GlobeController.prototype, 'markerAt');
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  const stage = viewer.shadowRoot.querySelector('.stage');
  const move = (clientX) => stage.dispatchEvent(new window.MouseEvent('mousemove', { clientX, clientY: 300 }));
  const show = (modes) => {
    viewer.setScene({ version: 1, planet: { id: 'earth', rotationSpeed: 0 }, markers: modes.map((mode, i) => marker(`m${i}`, i * 30, mode)) });
    viewer.flyTo({ lat: 0, lon: 0 }, { zoom: 1 });
    runFrame();
    markerAt.mock.resetCalls();
  };

  move(400); // before any map is set
  show(['always', 'click', 'none']);
  move(400);
  move(401);
  assert.equal(markerAt.mock.callCount(), 0);

  show(['hover', 'always']);
  move(400);
  assert.equal(markerAt.mock.callCount(), 1);
  assert.equal(stage.style.cursor, 'pointer');

  // The open label closes on a map that has none of these
  show(['always']);
  move(10);
  assert.equal(markerAt.mock.callCount(), 0);
  assert.equal(stage.style.cursor, '');
});
