import { Vector3 } from 'three';
import { latLonToCartesian } from '../math/geo.js';

/**
 * World position of a geographic point. Goes through the globe group's full
 * transform, so the planet's tilt (a parent group) is included.
 *
 * @param {{ lat?: number, lon?: number, alt?: number }} point
 * @param {import('three').Object3D} globeGroup
 * @returns {Vector3}
 */
export function latLonToWorld({ lat = 0, lon = 0, alt = 0 }, globeGroup) {
  const { x, y, z } = latLonToCartesian(lat, lon, 1, alt);
  return globeGroup.localToWorld(new Vector3(x, y, z));
}

/**
 * Whether the planet hides a world position from the camera.
 *
 * @param {Vector3} position
 * @param {Vector3} camera
 * @returns {boolean}
 */
export function isBehindPlanet(position, camera) {
  const sight = position.clone().sub(camera);
  // The line of sight comes closest to the planet's centre at this share of its length
  const share = -camera.dot(sight) / sight.lengthSq();
  return share < 1 && sight.multiplyScalar(share).add(camera).length() < 1;
}
