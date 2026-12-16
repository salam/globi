// Mounts <globi-viewer> in jsdom with the real globe renderer on a stand-in WebGL
// context. Frames run when a test says so.
import { JSDOM } from 'jsdom';

const noop = () => {};
const { window } = new JSDOM('<!DOCTYPE html><body></body>', { pretendToBeVisual: true });
const ctx2d = new Proxy({ measureText: () => ({ width: 10 }) }, { get: (target, key) => target[key] ?? noop, set: () => true });
// Constants are their own names; calls give an answer that three.js accepts
const answers = {
  getContextAttributes: () => ({}),
  getExtension: () => null,
  getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
  getParameter: (name) => ({ VERSION: 'WebGL 2.0', SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00', SCISSOR_BOX: [0, 0, 1, 1], VIEWPORT: [0, 0, 1, 1] }[name] ?? 16),
  getProgramParameter: (_program, name) => (name === 'LINK_STATUS' ? true : 0),
  getShaderParameter: () => true,
  getProgramInfoLog: () => '',
  getShaderInfoLog: () => '',
  checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE',
  isContextLost: () => false,
};
const gl = new Proxy({}, {
  get: (_, key) => answers[key] ?? (/^[A-Z0-9_]+$/.test(String(key)) ? key : () => ({})),
});
window.HTMLCanvasElement.prototype.getContext = (type) => (type === '2d' ? ctx2d : gl);

// jsdom knows no layout
Object.defineProperties(window.HTMLElement.prototype, { clientWidth: { get: () => 800 }, clientHeight: { get: () => 600 } });
window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 });
window.HTMLElement.prototype.scrollIntoView = noop;

const frames = new Map();
let frameId = 0;
for (const [key, value] of Object.entries({
  window,
  self: globalThis, // where three.js looks for the frames
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
  AbortController: window.AbortController,
  getComputedStyle: window.getComputedStyle.bind(window),
  ResizeObserver: class { observe() {} disconnect() {} },
  CustomEvent: window.CustomEvent,
  Image: window.Image,
  requestAnimationFrame: (fn) => { frames.set(++frameId, fn); return frameId; },
  cancelAnimationFrame: (id) => frames.delete(id),
  fetch: () => new Promise(noop),
})) {
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

const { registerGlobiViewer } = await import('../../src/components/globi-viewer.js');
registerGlobiViewer();

/** Runs the frames that are due; those they ask for wait for the next call. */
export function runFrame(now = performance.now()) {
  const due = [...frames.values()];
  frames.clear();
  due.forEach((fn) => fn(now));
}

export function mountViewer() {
  const viewer = window.document.createElement('globi-viewer');
  window.document.body.appendChild(viewer);
  return viewer;
}
