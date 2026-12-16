import { clearStudioAddress, setStudioAddress, studioName, studioTarget } from '../src/components/studioAddress.js';
import { clearDraft } from './state/draft.js';

/**
 * StudioOverlay -- injects Globi Studio as a full-page overlay.
 * Reparents an existing <globi-viewer> into the overlay viewport,
 * injects the Studio CSS, and dynamically imports app.js to boot the UI.
 */
export class StudioOverlay {
  constructor(viewerEl, { studioBase = '/studio/' } = {}) {
    this._viewer = viewerEl;
    this._studioBase = studioBase;
    this._originalParent = null;
    this._originalNextSibling = null;
    this._overlayEl = null;
    this._styleLink = null;
    this._isDirty = false;
    this._originalView = null;

    // Set by the single-file bundle, which brings its own CSS and app
    this._cssInjected = false;
    this._appBundled = false;

    /** Names the globe in the page address and in the tab's storage. */
    this.name = null;
    this._previousHash = '';
    this._onHashChange = () => this._followAddress();

    /** Called after closing, so the app can drop its event listeners. */
    this.onClose = null;
  }

  get viewer() { return this._viewer; }

  get isDirty() { return this._isDirty; }
  set isDirty(v) { this._isDirty = !!v; }

  // Moving the viewer in the DOM recreates its controller with an empty scene,
  // so scene and camera have to be carried over by hand.
  _captureView() {
    return {
      scene: this._viewer.exportScene?.(),
      camera: this._viewer.getCameraState?.(),
    };
  }

  _restoreView({ scene, camera }) {
    if (scene) this._viewer.setScene?.(scene, { keepView: true });
    if (camera) {
      this._viewer.flyTo?.({ lat: camera.centerLat, lon: camera.centerLon }, { zoom: camera.zoom });
    }
  }

  async open() {
    // Also covers "Open Studio" chosen from the viewer inside Studio
    if (this._overlayEl || window.__studioOverlay) return;

    // Global ref for app.js: viewer lookup, unsaved state and closeStudio action.
    // Set before the address, which makes a viewer open Studio if none is open.
    window.__studioOverlay = this;

    // A fresh start, unless the address already asked for this globe: after a reload
    this.name = studioName(this._viewer);
    if (studioTarget() !== this.name) clearDraft(this.name);
    this._previousHash = setStudioAddress(this.name);
    window.addEventListener('hashchange', this._onHashChange);

    // Remember original DOM position
    this._originalParent = this._viewer.parentElement;
    this._originalNextSibling = this._viewer.nextSibling;
    this._originalView = this._captureView();

    // Inject Studio CSS if not already present
    if (!this._cssInjected && !document.querySelector('link[href*="studio/styles.css"], link[href*="styles.css"][data-studio]')) {
      this._styleLink = document.createElement('link');
      this._styleLink.rel = 'stylesheet';
      this._styleLink.href = this._studioBase + 'styles.css';
      this._styleLink.dataset.studio = '';
      document.head.appendChild(this._styleLink);
    }

    // Build overlay DOM using safe DOM methods
    this._overlayEl = document.createElement('div');
    this._overlayEl.className = 'studio-overlay';

    // ID + class match studio/index.html so app.js can bootstrap
    const studio = document.createElement('div');
    studio.id = 'studio';
    studio.className = 'studio';

    const menuBar = document.createElement('div');
    menuBar.id = 'menu-bar';
    menuBar.className = 'menu-bar';
    studio.appendChild(menuBar);

    const main = document.createElement('div');
    main.className = 'main';

    const toolStrip = document.createElement('div');
    toolStrip.id = 'tool-strip';
    toolStrip.className = 'tool-strip';
    main.appendChild(toolStrip);

    const sceneGraphDock = document.createElement('div');
    sceneGraphDock.id = 'scene-graph-dock';
    sceneGraphDock.className = 'scene-graph-dock';
    main.appendChild(sceneGraphDock);

    const viewport = document.createElement('div');
    viewport.id = 'viewport';
    viewport.className = 'viewport';
    main.appendChild(viewport);

    const properties = document.createElement('div');
    properties.id = 'properties';
    properties.className = 'properties';
    main.appendChild(properties);

    studio.appendChild(main);

    const timeline = document.createElement('div');
    timeline.id = 'timeline';
    timeline.className = 'timeline';
    studio.appendChild(timeline);

    this._overlayEl.appendChild(studio);

    // Reparent viewer into viewport
    viewport.appendChild(this._viewer);

    document.body.appendChild(this._overlayEl);
    this._restoreView(this._originalView);

    if (this._appBundled) return;

    // Boot Studio app. Called explicitly because the module is cached, so its
    // top-level code would not run again when Studio is reopened.
    try {
      const { boot } = await import(this._studioBase + 'app.js');
      await boot();
    } catch (err) {
      console.warn('Studio app boot failed:', err.message);
    }
  }

  /** Closes Studio when the address no longer names this globe, e.g. after the Back button. */
  _followAddress() {
    if (studioTarget() === this.name) return;
    this.close();
    if (this._overlayEl) setStudioAddress(this.name); // the user wants to stay
  }

  close() {
    if (!this._overlayEl) return;

    if (this._isDirty && typeof confirm === 'function' && !confirm('You have unsaved changes. Close Studio?')) {
      return;
    }

    // Keep the edited scene, unless the user just chose to discard it
    const view = this._isDirty ? this._originalView : this._captureView();

    this.onClose?.();
    this.onClose = null;
    window.removeEventListener('hashchange', this._onHashChange);
    if (studioTarget() === this.name) clearStudioAddress(this._previousHash);
    clearDraft(this.name);

    // Restore viewer to original DOM position
    if (this._originalParent) {
      if (this._originalNextSibling) {
        this._originalParent.insertBefore(this._viewer, this._originalNextSibling);
      } else {
        this._originalParent.appendChild(this._viewer);
      }
      this._restoreView(view);
    }

    // Remove injected CSS
    if (this._styleLink) {
      this._styleLink.remove();
      this._styleLink = null;
    }

    this._overlayEl.remove();
    this._overlayEl = null;
    this._isDirty = false;
    window.__studioOverlay = null;
  }
}
