// tests/flat-map-body-switch.test.js
// BUG39 / BUG39c – switching celestial body while in map view (GitHub issue #1)
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { FlatMapRenderer } from '../src/renderer/flatMapRenderer.js';
import { FlatMapTextureProjector } from '../src/renderer/flatMapTextureProjector.js';
import { equirectangular } from '../src/math/projections/equirectangular.js';

/** Temporarily install globals, restoring the previous values afterwards. */
function withGlobals(globals, run) {
  const previous = new Map();
  for (const [key, value] of Object.entries(globals)) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  try {
    return run();
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

function initInContainer(style) {
  const { window } = new JSDOM('<!DOCTYPE html><body></body>');
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const container = window.document.createElement('div');
  container.style.cssText = style;
  window.document.body.appendChild(container);
  withGlobals({
    window,
    document: window.document,
    getComputedStyle: window.getComputedStyle.bind(window),
    fetch: () => new Promise(() => {}),
  }, () => new FlatMapRenderer().init(container));
  return container;
}

test('BUG39 – init keeps the positioning of an absolutely positioned container', () => {
  const container = initInContainer('position: absolute; inset: 0');
  assert.equal(container.style.position, 'absolute');
});

test('BUG39 – init makes a static container a positioning context', () => {
  const container = initInContainer('position: static');
  assert.equal(container.style.position, 'relative');
});

// Minimal canvas stand-in: an image is a flat colour, a canvas stores its pixels.
class FakeOffscreenCanvas {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8ClampedArray(width * height * 4);
  }

  getContext() {
    const canvas = this;
    return {
      drawImage(image) {
        for (let i = 0; i < canvas.pixels.length; i += 4) canvas.pixels.set(image.rgba, i);
      },
      getImageData: () => ({ data: canvas.pixels.slice() }),
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData(imageData) { canvas.pixels.set(imageData.data); },
    };
  }
}

test('BUG39c – projector draws the new texture when the body changes', () => {
  const earth = { width: 4, height: 2, rgba: [0, 0, 255, 255] };
  const venus = { width: 4, height: 2, rgba: [200, 150, 50, 255] };
  const frames = [];

  withGlobals({
    OffscreenCanvas: FakeOffscreenCanvas,
    requestAnimationFrame: (callback) => frames.push(callback),
  }, () => {
    const projector = new FlatMapTextureProjector();
    let drawn = null;
    const ctx = { drawImage(source) { drawn = [...source.pixels.slice(0, 4)]; } };
    const draw = (texture) => projector.project(
      ctx, texture, equirectangular, 'equirectangular', 0, 0, 8, 8,
      null, () => ({ x: 0, y: 0 }),
    );
    const flushFrames = () => { while (frames.length) frames.shift()(); };

    draw(earth);
    flushFrames();
    draw(earth);
    assert.deepEqual(drawn, earth.rgba);

    draw(venus);
    assert.deepEqual(drawn, venus.rgba, 'low-res pass must use the new texture');
    flushFrames();
    draw(venus);
    assert.deepEqual(drawn, venus.rgba, 'refined pass must use the new texture');
  });
});

test('BUG39c – a late image load for a previous body is ignored', () => {
  const images = [];
  const drawnTextures = [];
  class FakeImage {
    constructor() { images.push(this); this.width = 4; this.height = 2; }
  }
  class RecordingCanvas extends FakeOffscreenCanvas {
    getContext() {
      return {
        ...super.getContext(),
        drawImage(image) { drawnTextures.push(image.src); },
      };
    }
  }

  const { window } = new JSDOM('<!DOCTYPE html><body></body>');
  const noop = () => {};
  const ctx = new Proxy({}, { get: (target, key) => target[key] ?? noop, set: () => true });
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  const container = window.document.createElement('div');
  window.document.body.appendChild(container);

  withGlobals({
    window,
    document: window.document,
    getComputedStyle: window.getComputedStyle.bind(window),
    fetch: () => new Promise(noop),
    Image: FakeImage,
    OffscreenCanvas: RecordingCanvas,
    requestAnimationFrame: () => 0,
  }, () => {
    const renderer = new FlatMapRenderer();
    renderer.init(container);
    renderer.resize(16, 16);
    renderer.renderScene({ planet: { id: 'venus' } });
    renderer.renderScene({ planet: { id: 'mars' } });
    const [venusImage, marsImage] = images;
    marsImage.onload();
    venusImage.onload();
    renderer.renderScene({ planet: { id: 'mars' } });
  });

  assert.deepEqual(drawnTextures, ['/assets/textures/mars/2k_surface.jpg']);
});
