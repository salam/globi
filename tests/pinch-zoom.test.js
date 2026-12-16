// Pinch zoom in the real <globi-viewer>: trackpad (ctrl+wheel), Safari gesture
// events and two fingers on a touchscreen.
import { beforeEach, afterEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { globe, mountViewer } from './helpers/mountViewer.js';
import { FlatMapRenderer } from '../src/renderer/flatMapRenderer.js';
import { FlatMapTextureProjector } from '../src/renderer/flatMapTextureProjector.js';
import { ThreeGlobeRenderer } from '../src/renderer/threeGlobeRenderer.js';
import { pinchFrame, wheelPinchFactor } from '../src/components/pinchZoom.js';
import { greatCircleDistanceDegrees } from '../src/math/geo.js';

// A linear globe, 800x600, 100 px per degree at zoom 1: the point under the
// cursor can be computed exactly.
const PX_PER_DEG = 100;
// The real globe also grows faster than its zoom, because the camera moves closer
let growth = 1;
const calls = { startDrag: 0, endDrag: 0, pause: 0, resume: 0 };
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const originals = {};
const fakeGlobe = {
  zoomBy(delta) { globe.camera.zoom = Math.min(2.7, Math.max(0.3, globe.camera.zoom + delta)); },
  panBy(dLon, dLat) {
    globe.camera.centerLon = wrapLon(globe.camera.centerLon + dLon);
    globe.camera.centerLat += dLat;
  },
  screenToLatLon(x, y) {
    const { centerLat, centerLon, zoom } = globe.camera;
    const scale = PX_PER_DEG * zoom ** growth;
    return {
      lat: centerLat - (y - 300) / scale,
      lon: wrapLon(centerLon + (x - 400) / scale),
    };
  },
  startDrag() { calls.startDrag++; },
  endDrag() { calls.endDrag++; },
  pauseIdleRotation() { calls.pause++; },
  resumeIdleRotation() { calls.resume++; },
};

let viewer;
let stage;
let taps;

const near = (actual, expected, message) => assert.ok(
  Math.abs(actual - expected) < 1e-6, `${message ?? 'value'}: ${actual} is not ${expected}`,
);
const zoom = () => viewer.getCameraState().zoom;
const under = (x, y) => viewer.screenToLatLon(x, y);
function assertUnder(x, y, place) {
  near(under(x, y).lat, place.lat, 'lat');
  near(under(x, y).lon, place.lon, 'lon');
}

function fire(type, props) {
  const event = new window.Event(type, { bubbles: true, cancelable: true });
  for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value });
  stage.dispatchEvent(event);
  return event;
}
const wheel = (deltaY, props) => fire('wheel', { clientX: 500, clientY: 200, deltaMode: 0, deltaY, ctrlKey: false, ...props });
const gesture = (type, scale, props) => fire(`gesture${type}`, { clientX: 500, clientY: 200, scale, ...props });
const touch = (type, pointerId, clientX, clientY, props) => fire(`pointer${type}`, {
  pointerId, clientX, clientY, pointerType: 'touch', isPrimary: pointerId === 1, ...props,
});

beforeEach(() => {
  for (const [name, fn] of Object.entries(fakeGlobe)) {
    originals[name] = ThreeGlobeRenderer.prototype[name];
    ThreeGlobeRenderer.prototype[name] = fn;
  }
  growth = 1;
  globe.camera = { centerLat: 10, centerLon: 20, zoom: 1 };
  viewer = mountViewer();
  stage = viewer.shadowRoot.querySelector('.stage');
  taps = 0;
  viewer.addEventListener('inspectSelect', () => { taps++; });
  for (const key of Object.keys(calls)) calls[key] = 0;
});

afterEach(() => {
  viewer.remove();
  Object.assign(ThreeGlobeRenderer.prototype, originals);
});

function assertBalanced(sessions = 1) {
  assert.deepEqual([calls.startDrag, calls.endDrag], [sessions, sessions], 'startDrag/endDrag');
  assert.ok(calls.pause >= 1 && calls.resume === sessions, `idle rotation: ${calls.pause} pauses, ${calls.resume} resumes`);
}

describe('pinch maths', () => {
  it('turns a ctrl+wheel delta into a zoom factor', () => {
    near(wheelPinchFactor({ deltaY: -10, deltaMode: 0 }), Math.exp(0.1));
    near(wheelPinchFactor({ deltaY: 10, deltaMode: 0 }), Math.exp(-0.1));
    near(wheelPinchFactor({ deltaY: -1, deltaMode: 1 }), Math.exp(0.16), 'one line');
    near(wheelPinchFactor({ deltaY: -120, deltaMode: 0 }), Math.exp(0.25), 'clamped');
    near(wheelPinchFactor({ deltaY: 1, deltaMode: 2 }), Math.exp(-0.25), 'one page is clamped');
  });

  it('finds the middle and the distance of the first two fingers', () => {
    assert.deepEqual(pinchFrame([{ x: 10, y: 20 }]), { x: 10, y: 20, distance: 0 });
    assert.deepEqual(pinchFrame([{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 999, y: 999 }]), { x: 15, y: 20, distance: 50 });
  });
});

describe('wheel and trackpad', () => {
  it('keeps the plain wheel as it was', () => {
    const place = under(500, 200);
    assert.ok(wheel(-100).defaultPrevented);
    near(zoom(), 1.15);
    assertUnder(500, 200, place);
    wheel(200);
    near(zoom(), 0.85);
  });

  it('zooms by a factor on a trackpad pinch and keeps the point under the cursor', () => {
    const place = under(500, 200);
    assert.ok(wheel(-10, { ctrlKey: true }).defaultPrevented);
    near(zoom(), Math.exp(0.1));
    wheel(-10, { ctrlKey: true });
    near(zoom(), Math.exp(0.2));
    assertUnder(500, 200, place);
    wheel(20, { ctrlKey: true });
    near(zoom(), 1);
  });

  it('does not jump on ctrl + a mouse wheel notch', () => {
    wheel(-120, { ctrlKey: true });
    near(zoom(), Math.exp(0.25));
  });

  it('stays at the limits without moving the globe', () => {
    for (let i = 0; i < 20; i++) wheel(-25, { ctrlKey: true });
    near(zoom(), 2.7);
    const before = viewer.getCameraState();
    wheel(-25, { ctrlKey: true });
    assert.deepEqual(viewer.getCameraState(), before);
  });

  // BUG110: the globe took the long way round
  it('keeps the point under the plain wheel across the date line (BUG110)', () => {
    globe.camera = { centerLat: 0, centerLon: 179.8, zoom: 1 };
    const place = under(500, 300);
    near(place.lon, -179.2);
    wheel(-100, { clientY: 300 });
    assertUnder(500, 300, place);
  });

  it('keeps the point under a trackpad pinch across the date line (BUG110)', () => {
    globe.camera = { centerLat: 0, centerLon: 179.8, zoom: 1 };
    const place = under(500, 300);
    near(place.lon, -179.2);
    wheel(-20, { ctrlKey: true, clientY: 300 });
    assertUnder(500, 300, place);
  });
});

describe('Safari gesture events', () => {
  it('follows the total scale since the start and keeps the point under the cursor', () => {
    const place = under(500, 200);
    assert.ok(gesture('start', 1).defaultPrevented);
    assert.equal(calls.pause, 1);
    assert.ok(gesture('change', 1.5).defaultPrevented);
    near(zoom(), 1.5);
    gesture('change', 2);
    near(zoom(), 2);
    assertUnder(500, 200, place);
    assert.ok(gesture('end', 2).defaultPrevented);
    assert.equal(calls.resume, 1);
  });

  it('lets ctrl+wheel zoom again after a gesture without an end', () => {
    gesture('start', 1);
    touch('down', 1, 400, 200, { pointerType: 'mouse' });
    touch('up', 1, 400, 200, { pointerType: 'mouse' });
    wheel(-20, { ctrlKey: true });
    near(zoom(), Math.exp(0.2));
    assert.ok(calls.resume >= 1, 'the globe turns again');
  });

  it('never applies a pinch twice when ctrl+wheel arrives as well', () => {
    gesture('start', 1);
    gesture('change', 1.5);
    assert.ok(wheel(-20, { ctrlKey: true }).defaultPrevented);
    near(zoom(), 1.5);
    gesture('end', 1.5);
    wheel(-20, { ctrlKey: true });
    near(zoom(), 1.5 * Math.exp(0.2));
  });

  for (const [order, early] of [['after', false], ['before', true]]) {
    it(`leaves the zoom to the touches on iOS (gesturestart ${order} the second finger)`, () => {
      touch('down', 1, 300, 300);
      if (early) gesture('start', 1);
      touch('down', 2, 500, 300);
      if (!early) gesture('start', 1);
      touch('move', 2, 600, 300);
      assert.ok(gesture('change', 1.5).defaultPrevented);
      near(zoom(), 1.5);
      touch('up', 2, 600, 300);
      const resumesWhileDragging = calls.resume;
      gesture('end', 1.5);
      assert.equal(calls.resume, resumesWhileDragging, 'the other finger still holds the globe');
      touch('up', 1, 300, 300);
      assertBalanced();
    });
  }
});

describe('two fingers on a touchscreen', () => {
  it('zooms by the distance between the fingers, around their middle', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    const place = under(500, 200);
    touch('move', 1, 300, 200);
    touch('move', 2, 700, 200);
    near(zoom(), 2);
    assertUnder(500, 200, place);
  });

  it('moves the globe along with the middle of the fingers', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    const place = under(500, 200);
    touch('move', 1, 450, 260);
    touch('move', 2, 650, 260);
    near(zoom(), 1);
    assertUnder(550, 260, place);
  });

  it('lets the other finger carry on when one lifts, whichever it is', () => {
    for (const [lifted, kept, x] of [[1, 2, 700], [2, 1, 300]]) {
      touch('down', 1, 400, 200);
      touch('down', 2, 600, 200);
      touch('move', 1, 300, 200);
      touch('move', 2, 700, 200);
      const before = viewer.getCameraState();
      touch('up', lifted, lifted === 1 ? 300 : 700, 200);
      touch('move', kept, x, 200);
      assert.deepEqual(viewer.getCameraState(), before, 'no jump');
      const place = under(x, 200);
      touch('move', kept, x + 40, 230);
      assertUnder(x + 40, 230, place);
      near(zoom(), before.zoom);
      touch('up', kept, x + 40, 230);
      viewer.flyTo({ lat: 10, lon: 20 }, { zoom: 1 });
    }
    assertBalanced(2);
  });

  it('is never a tap, but a single tap still is', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    touch('up', 2, 600, 200);
    touch('up', 1, 400, 200);
    assert.equal(taps, 0);
    assertBalanced();
    touch('down', 1, 400, 200);
    touch('up', 1, 400, 200);
    assert.equal(taps, 1);
  });

  it('does not close the attribution panel', () => {
    const isOpen = () => viewer.shadowRoot.querySelector('.attribution-panel').classList.contains('open');
    viewer.shadowRoot.querySelector('.attribution-label').click();
    assert.ok(isOpen());
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    touch('up', 2, 600, 200);
    touch('up', 1, 400, 200);
    assert.ok(isOpen());
    touch('down', 1, 400, 200);
    touch('up', 1, 400, 200);
    assert.ok(!isOpen(), 'a tap still closes it');
  });

  // BUG111: a cancelled touch counted as a click
  it('ends cleanly when the browser cancels the touches, without a tap (BUG111)', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    touch('cancel', 1, 400, 200);
    touch('cancel', 2, 600, 200);
    touch('down', 1, 400, 200);
    touch('cancel', 1, 400, 200);
    assert.equal(taps, 0);
    assertBalanced(2);
    touch('down', 1, 400, 200);
    touch('move', 1, 500, 200);
    near(zoom(), 1);
  });

  it('keeps following the first two fingers when a third lands', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    touch('down', 3, 500, 500);
    const before = viewer.getCameraState();
    touch('move', 3, 100, 100);
    assert.deepEqual(viewer.getCameraState(), before);
    touch('move', 2, 800, 200);
    near(zoom(), 2);
    const zoomed = viewer.getCameraState();
    touch('up', 1, 400, 200);
    touch('move', 2, 800, 200);
    assert.deepEqual(viewer.getCameraState(), zoomed, 'no jump to the third finger');
    touch('up', 2, 800, 200);
    touch('up', 3, 100, 100);
    assert.equal(taps, 0);
    assertBalanced();
  });

  it('survives two fingers on the same spot', () => {
    touch('down', 1, 400, 200);
    touch('down', 2, 400, 200);
    touch('move', 2, 401, 200);
    near(zoom(), 1);
    touch('move', 1, 401, 200);
    const { zoom: z, centerLat, centerLon } = viewer.getCameraState();
    assert.ok([z, centerLat, centerLon].every(Number.isFinite));
    near(z, 1);
  });

  it('forgets fingers that were down when the viewer was moved in the page', () => {
    touch('down', 1, 400, 200);
    document.body.appendChild(viewer);
    touch('down', 7, 600, 200, { isPrimary: false });
    touch('move', 7, 700, 200, { isPrimary: false });
    near(zoom(), 1);
  });
});

describe('a globe that grows faster than its zoom', () => {
  it('still stays under the cursor or the fingers', () => {
    growth = 1.5;
    const place = under(500, 200);
    wheel(-25, { ctrlKey: true });
    assertUnder(500, 200, place);
    gesture('start', 1);
    gesture('change', 1.3);
    gesture('end', 1.3);
    assertUnder(500, 200, place);
    touch('down', 1, 400, 200);
    touch('down', 2, 600, 200);
    touch('move', 1, 350, 200);
    touch('move', 2, 650, 200);
    assertUnder(500, 200, place);
  });
});

describe('long press', () => {
  const touchStart = (count) => fire('touchstart', {
    touches: Array.from({ length: count }, (_, i) => ({ clientX: 400 + i * 100, clientY: 200 })),
  });
  const menu = () => viewer.shadowRoot.querySelector('.globi-context-menu');
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  it('opens the menu with one finger, but not once a second one lands', () => {
    touchStart(1);
    mock.timers.tick(300);
    touchStart(2);
    mock.timers.tick(600);
    assert.equal(menu(), null);
    fire('touchend', { touches: [] });
    touchStart(1);
    mock.timers.tick(600);
    assert.ok(menu());
  });
});

describe('mouse', () => {
  it('drags and clicks as before', () => {
    const mouse = { pointerType: 'mouse', isPrimary: true };
    const place = under(400, 200);
    touch('down', 1, 400, 200, mouse);
    touch('move', 1, 450, 220, mouse);
    assertUnder(450, 220, place);
    touch('up', 1, 450, 220, mouse);
    assert.equal(taps, 0);
    touch('down', 1, 450, 220, mouse);
    touch('up', 1, 450, 220, mouse);
    assert.equal(taps, 1);
    assertBalanced(2);
  });

  // BUG8e: beside the globe, a drag turned it against the hand
  it('turns the globe along with the hand when the drag starts beside it (BUG8e)', () => {
    ThreeGlobeRenderer.prototype.screenToLatLon = () => null;
    const mouse = { pointerType: 'mouse', isPrimary: true };
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
    touch('down', 1, 20, 20, mouse);
    touch('move', 1, 60, 50, mouse); // right and down: more of the west and north shows
    touch('up', 1, 60, 50, mouse);
    const { centerLat, centerLon } = viewer.getCameraState();
    assert.ok(centerLon < 20 && centerLon > 0, `lon ${centerLon}`);
    assert.ok(centerLat > 10 && centerLat < 30, `lat ${centerLat}`);
  });
});

describe('flat map', () => {
  const { prototype } = window.Element;
  const originalRect = prototype.getBoundingClientRect;
  const originalContext = window.HTMLCanvasElement.prototype.getContext;
  const originalFrame = globalThis.requestAnimationFrame;
  let frames;
  let draws;

  /** Show the real flat map in a stage of the given size, next to the hidden globe canvas. */
  function open(projection, camera, width = 800, height = 600) {
    const hidden = document.createElement('canvas');
    hidden.style.display = 'none';
    stage.prepend(hidden);
    // Like a browser: a hidden canvas measures 0x0, everything else fills the stage
    prototype.getBoundingClientRect = function rect() {
      const [w, h] = this === hidden ? [0, 0] : [width, height];
      return { left: 0, top: 0, right: w, bottom: h, width: w, height: h };
    };
    Object.defineProperties(stage, { clientWidth: { value: width }, clientHeight: { value: height } });
    viewer.setProjection(projection);
    viewer.flyTo(camera);
    nextFrame();
    draws = 0;
  }
  function nextFrame() {
    const due = frames;
    frames = [];
    for (const fn of due) fn?.(0);
  }

  beforeEach(() => {
    frames = [];
    globalThis.requestAnimationFrame = (fn) => frames.push(fn);
    globalThis.cancelAnimationFrame = (id) => { frames[id - 1] = null; };
    // Every redraw starts by filling the whole canvas with the background
    window.HTMLCanvasElement.prototype.getContext = function getContext(type) {
      const ctx = originalContext.call(this, type);
      return ctx && new Proxy(ctx, {
        get: (target, key) => (key === 'fillRect'
          ? (x, y, w, h) => { if (w === this.width && h === this.height) draws++; }
          : target[key]),
      });
    };
  });
  afterEach(() => {
    prototype.getBoundingClientRect = originalRect;
    window.HTMLCanvasElement.prototype.getContext = originalContext;
    globalThis.requestAnimationFrame = originalFrame;
  });

  const drift = (x, y, place) => greatCircleDistanceDegrees(under(x, y), place);
  /** Two fingers on a horizontal line, opening or closing around a fixed middle. */
  function pinchAround(x, y, from, to, steps = 10) {
    touch('down', 1, x - from / 2, y);
    touch('down', 2, x + from / 2, y);
    for (let i = 1; i <= steps; i++) {
      const half = (from + (to - from) * (i / steps)) / 2;
      touch('move', 1, x - half, y);
      touch('move', 2, x + half, y);
    }
    touch('up', 1, x - to / 2, y);
    touch('up', 2, x + to / 2, y);
  }

  for (const projection of ['equirectangular', 'azimuthalEquidistant']) {
    describe(projection, () => {
      it('zooms past the globe limit with the trackpad', () => {
        open(projection, { lat: 10, lon: 20, zoom: 2 });
        const place = under(450, 280);
        for (let i = 0; i < 8; i++) wheel(-25, { ctrlKey: true, clientX: 450, clientY: 280 });
        near(zoom(), 2 * Math.exp(2));
        assert.ok(drift(450, 280, place) < 0.5, `${drift(450, 280, place)} degrees away`);
      });

      it('zooms with two fingers', () => {
        open(projection, { lat: 10, lon: 20, zoom: 2 });
        const place = under(450, 280);
        pinchAround(450, 280, 100, 300);
        near(zoom(), 6);
        assert.ok(drift(450, 280, place) < 0.5, `${drift(450, 280, place)} degrees away`);
      });

      // BUG112: the hidden 0x0 globe canvas was measured, and the camera became NaN
      it('survives pinching and dragging beside the map (BUG112)', () => {
        const camera = { lat: 10, lon: 20, zoom: 1.2 };
        const values = () => Object.values(viewer.getCameraState());
        open(projection, camera, 390, 700);
        assert.equal(under(195, 90), null);
        pinchAround(195, 90, 100, 160);
        near(zoom(), 1.92);
        assert.ok(values().every(Number.isFinite), `${values()}`);

        viewer.flyTo(camera);
        touch('down', 1, 145, 90);
        touch('move', 1, 175, 102);
        touch('up', 1, 175, 102);
        assert.ok(values().every(Number.isFinite), `${values()}`);
        assert.ok(Math.abs(viewer.getCameraState().centerLon - 20) < 45);
      });

      // BUG113: every pan and zoom step redrew the whole map
      it('draws once per frame, and always the last state (BUG113)', () => {
        open(projection, { lat: 10, lon: 20, zoom: 2 });
        for (let i = 0; i < 4; i++) wheel(-5, { ctrlKey: true, clientX: 450, clientY: 280 });
        near(zoom(), 2 * Math.exp(0.2));
        assert.equal(draws, 0);
        nextFrame();
        assert.equal(draws, 1);
        nextFrame();
        assert.equal(draws, 1, 'nothing left to draw');

        touch('down', 1, 400, 280);
        touch('down', 2, 500, 280);
        touch('move', 1, 390, 280);
        touch('move', 2, 510, 280);
        nextFrame();
        assert.equal(draws, 2);
        touch('move', 2, 520, 280);
        touch('up', 2, 520, 280);
        touch('up', 1, 390, 280);
        nextFrame();
        assert.equal(draws, 3, 'the end of the pinch is drawn too');
      });
    });
  }

  // Far from the middle of this projection, the correction overshot up to the pole
  for (const [lat, lon, z, x, y] of [[30, 10, 3, 700, 150], [47, 8, 2, 600, 250], [10, 20, 1.4, 640, 300]]) {
    it(`does not run off to the pole when zooming out at ${x},${y} from ${lat}/${lon}`, () => {
      open('azimuthalEquidistant', { lat, lon, zoom: z });
      for (let i = 0; i < 15; i++) wheel(4, { ctrlKey: true, clientX: x, clientY: y });
      near(zoom(), z * Math.exp(-0.6));
      assert.ok(viewer.getCameraState().centerLat < 80, `at ${viewer.getCameraState().centerLat}`);

      viewer.flyTo({ lat, lon, zoom: z });
      pinchAround(x, y, 200, 110, 15);
      near(zoom(), z * 0.55);
      assert.ok(viewer.getCameraState().centerLat < 80, `at ${viewer.getCameraState().centerLat} with fingers`);
    });
  }

  it('never ends a pinch step further from the place than a plain wheel would', () => {
    open('azimuthalEquidistant', { lat: 0, lon: 0, zoom: 1 });
    for (const lat of [-70, -30, 10, 47]) {
      for (const z of [1, 1.7, 3, 8]) {
        for (const [x, y] of [[700, 150], [420, 310], [250, 500], [100, 60]]) {
          for (const deltaY of [-15, 15]) {
            const camera = { lat, lon: 170, zoom: z };
            viewer.flyTo(camera);
            const place = under(x, y);
            if (!place) continue;
            // The same zoom step with the plain wheel, which has no correction
            wheel((z - z * Math.exp(-deltaY * 0.01)) / 0.0015, { clientX: x, clientY: y });
            const plain = under(x, y) ? drift(x, y, place) : Infinity;
            viewer.flyTo(camera);
            wheel(deltaY, { ctrlKey: true, clientX: x, clientY: y });
            const pinched = under(x, y) ? drift(x, y, place) : Infinity;
            assert.ok(pinched <= plain + 1e-6, `${lat} z${z} ${x},${y} ${deltaY}: ${pinched} > ${plain}`);
          }
        }
      }
    }
  });
});

it('finishes sharpening the flat map picture at the zoom it started with', () => {
  const { project } = FlatMapTextureProjector.prototype;
  let toProjection;
  FlatMapTextureProjector.prototype.project = (...args) => { toProjection = args[9]; };
  const renderer = new FlatMapRenderer();
  try {
    renderer.init(document.createElement('div'), { textureImage: { width: 2, height: 1 } });
    renderer.renderScene({ markers: [], arcs: [], paths: [], regions: [] });
    const before = toProjection(0, 0);
    renderer.zoomBy(1); // drawn on the next frame, while the sharpening goes on
    assert.deepEqual(toProjection(0, 0), before);
  } finally {
    FlatMapTextureProjector.prototype.project = project;
    renderer.destroy();
  }
});

describe('a globe inside a page that scrolls', () => {
  const page = window.document.scrollingElement ?? window.document.documentElement;
  const size = (element, scrollHeight, clientHeight) => Object.defineProperties(element, {
    scrollHeight: { value: scrollHeight, configurable: true },
    clientHeight: { value: clientHeight, configurable: true },
  });
  const root = document.documentElement;
  const touchEvent = (type, fingers) => fire(type, { touches: Array(fingers).fill({ clientX: 400, clientY: 300 }) });
  const taken = (type, fingers) => touchEvent(type, fingers).defaultPrevented;
  /** Put a finger down and report whether the globe keeps it from scrolling the page. */
  function keepsFinger() {
    touch('down', 1, 400, 300);
    assert.equal(taken('touchstart', 1), false, 'labels would get no click');
    const kept = taken('touchmove', 1);
    touch('cancel', 1, 400, 300);
    return kept;
  }

  beforeEach(() => size(page, 3000, 600));
  afterEach(() => {
    size(page, 600, 600);
    size(document.body, 600, 600);
    for (const { style } of [root, document.body]) style.overflowY = '';
    delete document.fullscreenElement;
  });

  it('lets the browser scroll up and down, but not zoom the page', () => {
    assert.match(viewer.shadowRoot.querySelector('style').textContent, /\.stage \{[^}]*touch-action: pan-y;/);
  });

  it('leaves one finger to the page and takes two', () => {
    assert.equal(keepsFinger(), false);
    touch('down', 1, 350, 300);
    touch('down', 2, 450, 300);
    assert.equal(taken('touchstart', 2), true);
    assert.equal(taken('touchmove', 2), true);
    touch('up', 2, 450, 300);
    assert.equal(taken('touchmove', 1), true, 'the finger that stays');
    touch('up', 1, 350, 300);
    assert.equal(keepsFinger(), false, 'the next finger');
  });

  it('takes one finger when nothing can scroll', () => {
    size(page, 600, 600);
    assert.equal(keepsFinger(), true);
    size(page, 3000, 600);
    document.body.style.overflowY = 'hidden';
    assert.equal(keepsFinger(), true);
  });

  it('knows when the body scrolls instead of the page', () => {
    size(page, 600, 600);
    size(document.body, 3000, 600);
    for (const style of ['hidden', 'auto']) {
      root.style.overflowY = style;
      document.body.style.overflowY = 'auto';
      assert.equal(keepsFinger(), false, `html ${style}`);
    }
  });

  it('only looks at the overflow of the body if the page sets none', () => {
    root.style.overflowY = 'scroll';
    document.body.style.overflowY = 'hidden';
    assert.equal(keepsFinger(), false);
  });

  it('takes one finger in full screen', () => {
    Object.defineProperty(document, 'fullscreenElement', { value: viewer, configurable: true });
    assert.equal(keepsFinger(), true);
  });

  it('takes one finger where a box around the globe never scrolls, as in Studio', () => {
    const { getComputedStyle: original } = globalThis;
    // jsdom does not know touch-action
    globalThis.getComputedStyle = (node) => (node === document.body.firstElementChild
      ? { overflowY: 'hidden', touchAction: 'none' } : original(node));
    const box = document.createElement('div');
    document.body.prepend(box);
    box.append(viewer);
    try {
      assert.equal(keepsFinger(), true);
    } finally {
      globalThis.getComputedStyle = original;
      box.replaceWith(viewer);
    }
  });

  it('takes one finger when the page itself rules out scrolling by touch', () => {
    const { getComputedStyle: original } = globalThis;
    try {
      for (const node of [root, document.body, viewer]) {
        for (const [touchAction, kept] of [['none', true], ['pan-x', true], ['pan-y', false], ['manipulation', false]]) {
          globalThis.getComputedStyle = (other) => (other === node ? { overflowY: 'visible', touchAction } : original(other));
          assert.equal(keepsFinger(), kept, `${node.localName} ${touchAction}`);
        }
      }
    } finally {
      globalThis.getComputedStyle = original;
    }
  });

  it('counts an iframe as a page that scrolls, but not in full screen', () => {
    size(page, 600, 600);
    const parent = Object.getOwnPropertyDescriptor(window, 'parent');
    Object.defineProperty(window, 'parent', { value: {}, configurable: true });
    try {
      assert.equal(keepsFinger(), false);
      Object.defineProperty(document, 'fullscreenElement', { value: root, configurable: true });
      assert.equal(keepsFinger(), true);
    } finally {
      Object.defineProperty(window, 'parent', parent);
    }
  });

  it('turns the globe in every direction while another finger rests beside it', () => {
    const place = under(400, 300);
    touch('down', 2, 400, 300);
    assert.equal(taken('touchstart', 2), true);
    touch('move', 2, 402, 250);
    assertUnder(402, 250, place);
    assert.equal(taken('touchmove', 2), true);
    touch('up', 2, 402, 250);
    assertBalanced();
  });

  it('taps what was under the finger when it landed, also during a flight', () => {
    const { hitTest } = ThreeGlobeRenderer.prototype;
    const marker = { kind: 'marker', id: 'a', entity: { id: 'a' } };
    const clicked = [];
    viewer.addEventListener('markerClick', (event) => clicked.push(event.detail.id));
    try {
      ThreeGlobeRenderer.prototype.hitTest = () => marker;
      touch('down', 1, 400, 300);
      ThreeGlobeRenderer.prototype.hitTest = () => null; // the marker has moved on
      touch('up', 1, 400, 300);
      assert.deepEqual(clicked, ['a']);
    } finally {
      ThreeGlobeRenderer.prototype.hitTest = hitTest;
    }
  });

  it('opens the label of the marker the finger landed on, also during a flight', () => {
    const { markerAt, setOpenCallouts } = ThreeGlobeRenderer.prototype;
    let opened = [];
    try {
      ThreeGlobeRenderer.prototype.setOpenCallouts = (ids) => { opened = ids; };
      ThreeGlobeRenderer.prototype.markerAt = () => ({ id: 'a', calloutMode: 'click' });
      touch('down', 1, 400, 300, { button: 0 });
      ThreeGlobeRenderer.prototype.markerAt = () => null; // the marker has moved on
      touch('up', 1, 400, 300, { button: 0 });
      assert.deepEqual(opened, ['a']);

      touch('down', 1, 100, 100, { button: 0 });
      touch('cancel', 1, 100, 100, { button: 0 });
      assert.deepEqual(opened, ['a'], 'scrolling the page is no tap');
      touch('down', 1, 100, 100, { button: 0 });
      touch('up', 1, 100, 100, { button: 0 });
      assert.deepEqual(opened, [], 'a tap elsewhere closes it');
    } finally {
      Object.assign(ThreeGlobeRenderer.prototype, { markerAt, setOpenCallouts });
    }
  });

  it('notices a scrolling box around the globe', () => {
    size(page, 600, 600);
    const box = document.createElement('div');
    box.style.overflowY = 'auto';
    size(box, 2000, 500);
    document.body.append(box);
    box.append(viewer);
    assert.equal(keepsFinger(), false);
    box.style.overflowY = 'visible';
    assert.equal(keepsFinger(), true);
    box.replaceWith(viewer);
  });

  it('does not move or stop anything when the finger scrolls the page', () => {
    const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = globalThis;
    const stopped = [];
    globalThis.requestAnimationFrame = () => 7;
    globalThis.cancelAnimationFrame = (id) => stopped.push(id);
    try {
      viewer.flyTo({ lat: 40, lon: 60 }, { zoom: 2, durationMs: 1000 });
      const before = viewer.getCameraState();
      const { pause, resume } = calls;
      touch('down', 1, 400, 300);
      touch('move', 1, 403, 285);
      touch('move', 1, 410, 150); // a busy page starts to scroll late
      touch('cancel', 1, 410, 150);
      assert.deepEqual(viewer.getCameraState(), before);
      assert.deepEqual([calls.startDrag, calls.pause - pause, calls.resume - resume], [0, 0, 0]);
      assert.deepEqual(stopped, []);
      assert.equal(taps, 0);

      touch('down', 1, 400, 300);
      touch('up', 1, 400, 300);
      assert.equal(taps, 1);
      assert.deepEqual(stopped, [7], 'a tap stops the flight');
    } finally {
      Object.assign(globalThis, { requestAnimationFrame: request, cancelAnimationFrame: cancel });
    }
  });

  it('turns the globe with one finger sideways, and keeps that when the touch is cancelled', () => {
    touch('down', 1, 400, 300);
    touch('move', 1, 412, 302);
    assert.equal(taken('touchmove', 1), true);
    const place = under(412, 302);
    touch('move', 1, 500, 350);
    assertUnder(500, 350, place);
    touch('cancel', 1, 500, 350);
    assertUnder(500, 350, place);
    assertBalanced();
    assert.equal(taps, 0);
  });

  it('becomes a pinch when a second finger lands', () => {
    touch('down', 1, 350, 300);
    touch('down', 2, 450, 300);
    touch('move', 2, 550, 300);
    near(zoom(), 2);
    touch('up', 1, 350, 300);
    touch('up', 2, 550, 300);
    assertBalanced();
    assert.equal(taps, 0);
  });
});
