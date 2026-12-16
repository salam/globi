// The night side of the Earth, drawn by the real globe renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Object3D } from 'three';
import { mountViewer } from './helpers/mountRealGlobe.js';

/** Whether the Earth's surface is drawn with a night side. */
function hasNightSide(earth) {
  return /texture2D\(nightTexture/.test(earth.material.fragmentShader);
}

function open(t) {
  const { add } = Object3D.prototype;
  let earth = null;
  Object3D.prototype.add = function (...objects) {
    earth = objects.find((object) => object.material?.uniforms?.dayTexture) ?? earth;
    return add.apply(this, objects);
  };
  const viewer = mountViewer();
  t.after(() => {
    Object3D.prototype.add = add;
    viewer.remove();
  });
  const show = (planet, theme = 'photo') => {
    viewer.setScene({ version: 1, theme, planet: { id: 'earth', ...planet }, markers: [] });
    return hasNightSide(earth);
  };
  return { show };
}

// BUG98
test('the Earth has a night side in sunlight, and only then', (t) => {
  const { show } = open(t);
  assert.equal(show({ lightingMode: 'sun' }), true);
  assert.equal(show({ lightingMode: 'fixed' }), false, 'the fixed light keeps its look');
  assert.equal(show({ lightingMode: 'sun' }), true);
  assert.equal(show({ lightingMode: 'sun' }, 'grayscale-shaded'), true, 'after a change of theme');
  assert.equal(show({ id: 'mars', lightingMode: 'sun' }), false);
  assert.equal(show({ lightingMode: 'sun' }), true, 'after a visit to another planet');
});

test('a map with its own picture of the Earth has no night side, as there is no picture for it', (t) => {
  const { show } = open(t);
  assert.equal(show({ lightingMode: 'sun', textureUri: '/day.jpg' }), false);
});
