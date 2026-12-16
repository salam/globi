/**
 * The page address says which globe is open in Studio: #!studio=<id of the globe>
 *
 * Reloading the page, or opening a link to it, then opens Studio again.
 * Other addresses that start with #!studio are left alone.
 */
const PREFIX = '#!studio=';

/** The id of a globe, or its place on the page (1, 2, …) if it has no id. */
export function studioName(viewer) {
  return viewer.id || String([...document.querySelectorAll('globi-viewer')].indexOf(viewer) + 1);
}

/** The globe named in the page address, or null. */
export function studioTarget() {
  const hash = window.location?.hash ?? '';
  if (!hash.startsWith(PREFIX)) return null;
  try {
    return decodeURIComponent(hash.slice(PREFIX.length)) || null;
  } catch {
    return null; // broken % code
  }
}

function replaceHash(hash) {
  try {
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, '', pathname + search + hash);
  } catch { /* not allowed in some embeds, e.g. <iframe srcdoc> */ }
}

/**
 * Names a globe in the page address. Returns the hash to bring back with clearStudioAddress().
 * A website that keeps its own route in the hash (#/maps/5) needs it for a reload, so it stays.
 */
export function setStudioAddress(name) {
  const previous = studioTarget() === null ? window.location?.hash ?? '' : '';
  if (/^#!?\//.test(previous)) return previous;
  replaceHash(PREFIX + encodeURIComponent(name));
  return previous;
}

export function clearStudioAddress(previousHash = '') {
  if (studioTarget() !== null) replaceHash(previousHash);
}
