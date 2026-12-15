/**
 * Self-contained Studio bundle entry point.
 *
 * Bundles the overlay, app, and CSS into a single file.
 * CSS is imported as text via esbuild's text loader and injected
 * via <style> element, eliminating external file fetches.
 *
 * Unlike static `import './app.js'`, the boot function is called
 * explicitly after the overlay DOM is created — otherwise app.js
 * would run before the viewer element exists in the DOM.
 */

// CSS imported as text string (esbuild text loader)
import cssText from './styles.css';

// Import boot function (does NOT auto-execute in bundle context)
import { boot as bootApp } from './app.js';

// Import the base overlay class
import { StudioOverlay as _StudioOverlay } from './studioOverlay.js';

/**
 * StudioOverlay subclass that injects bundled CSS and boots the
 * app after the overlay DOM is ready.
 */
export class StudioOverlay extends _StudioOverlay {
  constructor(viewerEl, opts) {
    super(viewerEl, opts);
    // Tell parent to skip external CSS link and app.js import
    this._cssInjected = true;
    this._appBundled = true;
  }

  async open() {
    if (this._overlayEl || window.__studioOverlay) return;
    // Inject bundled CSS via <style> (unless already present)
    if (!document.querySelector('style[data-globi-studio]')) {
      const style = document.createElement('style');
      style.dataset.globiStudio = '';
      style.textContent = cssText;
      document.head.appendChild(style);
      this._bundledStyle = style;
    }
    // Create overlay DOM and reparent viewer
    await super.open();
    // Now boot the Studio app — the overlay DOM exists and holds the viewer
    try {
      await bootApp();
    } catch (err) {
      // Leave nothing behind, so the viewer can fall back to another path
      this.close();
      throw err;
    }
  }

  close() {
    super.close();
    if (this._overlayEl) return; // user cancelled
    if (this._bundledStyle) {
      this._bundledStyle.remove();
      this._bundledStyle = null;
    }
  }
}
