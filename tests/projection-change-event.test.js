// BUG39d – the real <globi-viewer> has to announce a projection switch, otherwise
// Studio keeps the old one in its own copy of the scene
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer } from './helpers/mountViewer.js';

test('BUG39d – the map button, the projection attribute and window.globi send projectionChange', () => {
  const viewer = mountViewer();
  const seen = [];
  viewer.addEventListener('projectionChange', (event) => seen.push(event.detail));

  const button = viewer.shadowRoot.querySelector('.projection-toggle');
  button.click();
  assert.equal(viewer.exportScene().projection, 'azimuthalEquidistant');
  button.click();
  viewer.setAttribute('projection', 'equirectangular');
  viewer.globi.setProjection('orthographic');
  assert.deepEqual(seen, ['azimuthalEquidistant', 'globe', 'equirectangular', 'orthographic']);

  // Undo in Studio goes through setScene; an event there would record it as a new edit
  viewer.setScene({ ...viewer.exportScene(), projection: 'globe' });
  assert.equal(seen.length, 4);
  viewer.remove();
});
