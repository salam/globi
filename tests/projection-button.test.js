// BUG104: the map button leads back to the flat map that was on show, e.g. the rectangular one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer } from './helpers/mountViewer.js';

const { window } = globalThis;
globalThis.sessionStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.confirm = () => true;

const MAP = { version: 1, projection: 'equirectangular', markers: [{ id: 'a', name: { en: 'A' }, lat: 1, lon: 2 }] };

function setUp(t, scene) {
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  if (scene) viewer.setScene(scene);
  /** Presses the button and says which map is on show. */
  const press = () => {
    viewer.shadowRoot.querySelector('.projection-toggle').click();
    return viewer.exportScene().projection;
  };
  return { viewer, press };
}

test('a map that opens flat comes back as it was', (t) => {
  for (const projection of ['equirectangular', 'orthographic', 'azimuthalEquidistant']) {
    const { press } = setUp(t, { ...MAP, projection });
    assert.deepEqual([press(), press(), press(), press()], ['globe', projection, 'globe', projection]);
  }
});

test('a map that opens on the globe has the round flat map, also after another map', (t) => {
  const { viewer, press } = setUp(t, { ...MAP, projection: 'globe' });
  assert.deepEqual([press(), press()], ['azimuthalEquidistant', 'globe']);
  viewer.setScene(MAP);
  assert.equal(press(), 'globe');
  viewer.setScene({ ...MAP, projection: 'globe' });
  assert.equal(press(), 'azimuthalEquidistant');
});

test('a flat map chosen by the attribute or by a script comes back too', (t) => {
  const { viewer, press } = setUp(t);
  viewer.setAttribute('projection', 'equirectangular');
  assert.deepEqual([press(), press()], ['globe', 'equirectangular']);
  viewer.globi.setProjection('orthographic');
  assert.deepEqual([press(), press()], ['globe', 'orthographic']);
});

test('changes made on the globe keep the flat map', (t) => {
  const { viewer, press } = setUp(t, MAP);
  press();
  viewer.setTheme('grayscale-flat');
  viewer.setPlanet('mars');
  viewer.setAttribute('language', 'de');
  viewer.globi.updateMarker('a', { lat: 5 });
  assert.equal(press(), 'equirectangular');
});

test('a map that can not be shown changes nothing', (t) => {
  const { viewer, press } = setUp(t, MAP);
  press();
  assert.throws(() => viewer.setScene({ version: 1, markers: [{ id: 'not allowed' }] }));
  assert.equal(press(), 'equirectangular');
});

test('opening Studio, editing there and closing it keep the flat map', async (t) => {
  const { StudioOverlay } = await import('../studio/studioOverlay.js');
  const { viewer, press } = setUp(t, MAP);
  press();
  const overlay = new StudioOverlay(viewer, { studioBase: new URL('../studio/', import.meta.url).href });
  await overlay.open();
  document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const theme = document.querySelector('#properties [data-field="theme"]');
  theme.value = 'grayscale-flat';
  theme.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.equal(viewer.exportScene().theme, 'grayscale-flat');
  assert.deepEqual([press(), press()], ['equirectangular', 'globe']);
  overlay.close();
  assert.equal(press(), 'equirectangular');
});
