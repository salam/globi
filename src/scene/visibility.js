/**
 * Items are shown unless an author hid them with `visible: false`.
 */
export function isShown(entity) {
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
