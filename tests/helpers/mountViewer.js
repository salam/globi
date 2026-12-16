// Mounts the real <globi-viewer> in jsdom. Only the WebGL globe renderer is
// replaced: it accepts every call and remembers the last scene and camera.
import { JSDOM } from 'jsdom';
import { ThreeGlobeRenderer } from '../../src/renderer/threeGlobeRenderer.js';

const noop = () => {};

const { window } = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true, url: 'http://localhost/' });
const ctx = new Proxy({}, { get: (target, key) => target[key] ?? noop, set: () => true });
window.HTMLCanvasElement.prototype.getContext = (type) => (type === '2d' ? ctx : null);
for (const [key, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
  CustomEvent: window.CustomEvent,
  AbortController: window.AbortController,
  Image: window.Image,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: noop,
  ResizeObserver: class { observe() {} disconnect() {} },
  fetch: () => new Promise(noop),
})) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

/** What the stubbed globe renderer was last asked to show. */
export const globe = { scene: null, camera: { centerLat: 0, centerLon: 0, zoom: 1 } };

for (const name of Object.getOwnPropertyNames(ThreeGlobeRenderer.prototype)) {
  if (name !== 'constructor') ThreeGlobeRenderer.prototype[name] = () => null;
}
Object.assign(ThreeGlobeRenderer.prototype, {
  renderScene(scene) { globe.scene = scene; },
  getCameraState: () => ({ ...globe.camera }),
  flyTo(target, options) {
    globe.camera = { centerLat: target.lat, centerLon: target.lon, zoom: target.zoom ?? options?.zoom ?? globe.camera.zoom };
  },
});

const { registerGlobiViewer } = await import('../../src/components/globi-viewer.js');
registerGlobiViewer();

export function mountViewer() {
  const viewer = window.document.createElement('globi-viewer');
  window.document.body.appendChild(viewer);
  return viewer;
}
