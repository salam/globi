/**
 * What is open in Studio, kept in the browser tab so that a reload brings it back.
 * Closing the tab or Studio removes it.
 */
const keyFor = (name) => `globi-studio-draft:${window.location.pathname}:${name}`;

/** @param {{ scene: object, camera: object | null, isDirty: boolean, isEdited: boolean }} draft */
export function writeDraft(name, draft) {
  try {
    sessionStorage.setItem(keyFor(name), JSON.stringify(draft));
  } catch (err) {
    // Too big, or storage is blocked. An older draft would bring back old changes.
    clearDraft(name);
    console.warn('Studio could not keep the map for a reload:', err.message);
  }
}

export function readDraft(name) {
  try {
    return JSON.parse(sessionStorage.getItem(keyFor(name)));
  } catch {
    return null;
  }
}

export function clearDraft(name) {
  try {
    sessionStorage.removeItem(keyFor(name));
  } catch { /* storage is blocked */ }
}
