/**
 * Opens Studio with the given globe when the button is clicked.
 *
 * @param {HTMLButtonElement} button
 * @param {HTMLElement} viewer - the <globi-viewer> to edit
 * @param {(viewer: HTMLElement) => void} prepare - makes sure the globe shows its scene
 */
export function connectStudioButton(button, viewer, prepare) {
  button.addEventListener('click', async () => {
    button.disabled = true; // Studio takes a moment to load
    try {
      prepare(viewer);
      await viewer.openStudio();
    } finally {
      button.disabled = false;
    }
  });
}
