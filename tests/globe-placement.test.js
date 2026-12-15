import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera } from 'three';
import { latLonToWorld } from '../src/renderer/globePlacement.js';

const RAD = Math.PI / 180;

/** Same nesting as ThreeGlobeRenderer: tilt group > rotating globe group. */
function createGlobe({ tilt, centerLat, centerLon }) {
  const tiltGroup = new Group();
  tiltGroup.rotation.x = tilt * RAD;
  const globeGroup = new Group();
  globeGroup.rotation.set((centerLat - tilt) * RAD, -(centerLon + 90) * RAD, 0, 'XYZ');
  tiltGroup.add(globeGroup);
  return globeGroup;
}

// BUG45: the planet's tilt was ignored, so points were placed far off on screen
describe('latLonToWorld', () => {
  for (const tilt of [0, 23.4, 97.8]) {
    it(`puts the centered location in the middle of the view at ${tilt}° tilt`, () => {
      const globe = createGlobe({ tilt, centerLat: 45, centerLon: 20 });
      const camera = new PerspectiveCamera(45, 1, 0.1, 100);
      camera.position.set(0, 0, 3);
      camera.updateMatrixWorld();

      const world = latLonToWorld({ lat: 45, lon: 20 }, globe);
      const screen = world.clone().project(camera);

      assert.ok(Math.abs(screen.x) < 1e-6, `x was ${screen.x}`);
      assert.ok(Math.abs(screen.y) < 1e-6, `y was ${screen.y}`);
      assert.ok(world.z > 0, 'must face the camera');
    });
  }

  it('lifts points by their altitude', () => {
    const globe = createGlobe({ tilt: 23.4, centerLat: 0, centerLon: 0 });
    const ground = latLonToWorld({ lat: 10, lon: 10 }, globe).length();
    const raised = latLonToWorld({ lat: 10, lon: 10, alt: 0.2 }, globe).length();
    assert.ok(raised > ground);
  });
});
