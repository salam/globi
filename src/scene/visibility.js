import { ISS_MARKER_ID } from '../live/iss.js';

/**
 * Items are shown unless an author hid them with `visible: false`. A space station that
 * still waits for its first position has none to show; without one, a marker is at 0/0.
 * Paths, arcs and regions have no such place of their own.
 */
export function isShown(entity) {
  if (entity?.id === ISS_MARKER_ID && entity.lat === 0 && entity.lon === 0) return false;
  return entity?.visible !== false;
}

/**
 * The items of a list that should be drawn or listed.
 *
 * @param {Array} [entities]
 * @param {boolean} [includeHidden] - Studio's "Show Hidden Objects"
 * @returns {Array}
 */
export function shownEntities(entities, includeHidden = false) {
  const list = entities ?? [];
  return includeHidden ? list : list.filter(isShown);
}
