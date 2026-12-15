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
