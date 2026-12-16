// tests/studio/studioBoot.test.js — boots the real studio/app.js inside StudioOverlay
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const STUDIO_BASE = new URL('../../studio/', import.meta.url).href;

let StudioOverlay, dom, warnings, confirms;
const originalWarn = console.warn;

/** Stand-in for <globi-viewer>: like the real one, it loses its scene when moved in the DOM. */
function setupViewer(id) {
  const viewer = document.createElement('div');
  if (id) viewer.id = id;
  let scene = { markers: [] };
  let camera = { centerLat: 0, centerLon: 0, zoom: 1 };
  viewer.setScene = (next) => { scene = structuredClone(next); };
  viewer.exportScene = () => structuredClone(scene);
  viewer.getCameraState = () => ({ ...camera });
  viewer.flyTo = (target, opts) => { camera = { centerLat: target.lat, centerLon: target.lon, zoom: opts.zoom }; };
  viewer.clearPreview = () => {};
  viewer.hitTest = () => null;
  viewer.forgetScene = () => { scene = { markers: [] }; camera = { centerLat: 0, centerLon: 0, zoom: 1 }; };
  for (const parentMethod of ['appendChild', 'insertBefore']) {
    const proto = dom.window.Node.prototype;
    const original = proto[parentMethod];
    proto[parentMethod] = function patched(node, ...rest) {
      if (node === viewer) viewer.forgetScene();
      return original.call(this, node, ...rest);
    };
  }
  document.getElementById('host').appendChild(viewer);
  return viewer;
}

const SCENE = {
  version: 1, locale: 'en', markers: [{ id: 'm1', name: { en: 'Berlin' }, lat: 52.5, lon: 13.4 }],
  arcs: [], paths: [], regions: [], animations: [], cameraAnimation: [], filters: [], dataSources: [],
};

function press(key, init = {}) {
  document.body.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
}

async function openStudio(viewer) {
  // globi-viewer.js hands the scene over through sessionStorage
  sessionStorage.setItem('globi-studio-scene', JSON.stringify(viewer.exportScene()));
  const overlay = new StudioOverlay(viewer, { studioBase: STUDIO_BASE });
  await overlay.open();
  return overlay;
}

beforeEach(async () => {
  dom = new JSDOM('<!DOCTYPE html><html><head></head><body><div id="host"></div></body></html>', { url: 'http://localhost/' });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.sessionStorage = dom.window.sessionStorage;
  globalThis.AbortController = dom.window.AbortController;
  globalThis.requestAnimationFrame = (fn) => { fn(); };
  globalThis.customElements = { get: () => true, define() {}, whenDefined: async () => {} };
  dom.window.HTMLAnchorElement.prototype.click = () => {};
  confirms = [];
  globalThis.confirm = (msg) => { confirms.push(msg); return true; };
  warnings = [];
  console.warn = (...args) => warnings.push(args.join(' '));
  ({ StudioOverlay } = await import('../../studio/studioOverlay.js'));
});

afterEach(() => { console.warn = originalWarn; });

describe('Studio app inside the overlay', () => {
  // BUG36b: boot used to throw because #scene-graph-dock was missing
  it('boots with menu bar and scene graph (BUG36b)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    const overlay = await openStudio(viewer);
    assert.deepEqual(warnings, []);
    assert.ok(document.querySelector('#menu-bar').children.length > 0);
    assert.equal(document.querySelectorAll('#scene-graph-dock .sg-root').length, 1);
    overlay.close();
  });

  // BUG42b: no tool was active until the first state change, and the browser's
  // own mouse drag cut Studio's drags short
  it('lets a marker be dragged right after opening (BUG42b)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    viewer.hitTest = () => ({ kind: 'marker', id: 'm1' });
    viewer.screenToLatLon = () => ({ lat: 10, lon: 20 });
    const overlay = await openStudio(viewer);
    const viewport = document.getElementById('viewport');
    viewport.setPointerCapture = () => {};
    const fire = (type) => {
      const event = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      viewer.dispatchEvent(event);
      return event;
    };
    assert.ok(fire('pointerdown').defaultPrevented);
    fire('pointermove');
    const [marker] = viewer.exportScene().markers;
    assert.deepEqual([marker.lat, marker.lon], [10, 20]);
    overlay.close();
  });

  // BUG111b: the second finger counted as a tap, and a cancelled touch kept dragging
  describe('two fingers on the globe (BUG111b)', () => {
    let viewer, overlay, reached;
    beforeEach(async () => {
      viewer = setupViewer('viewer');
      viewer.setScene(SCENE);
      viewer.screenToLatLon = (x, y) => ({ lat: y / 10, lon: x / 10 });
      overlay = await openStudio(viewer);
      reached = [];
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) viewer.addEventListener(type, (e) => reached.push(`${type} ${e.pointerId}`));
      Object.assign(document.getElementById('viewport'), {
        setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => true,
      });
    });
    afterEach(() => overlay.close());

    const touch = (type, pointerId, clientX, clientY, primary = pointerId === 1) => {
      const event = new dom.window.MouseEvent(`pointer${type}`, { bubbles: true, cancelable: true, clientX, clientY });
      for (const [key, value] of Object.entries({ pointerId, pointerType: 'touch', isPrimary: primary })) {
        Object.defineProperty(event, key, { value });
      }
      viewer.dispatchEvent(event);
    };
    /** The second finger stays put, so on its own it would look like a tap. */
    const pinch = () => {
      touch('down', 1, 100, 100);
      touch('down', 2, 200, 100);
      touch('move', 1, 60, 100);
      touch('move', 1, 20, 100);
      touch('up', 2, 200, 100);
      touch('up', 1, 20, 100);
    };
    const selected = () => document.querySelectorAll('#scene-graph-dock .selected').length;

    it('reach the viewer and leave the selection alone', () => {
      press('a', { ctrlKey: true });
      const before = selected();
      assert.ok(before > 0);
      pinch();
      assert.equal(selected(), before);
      assert.deepEqual(reached.slice(0, 2), ['pointerdown 1', 'pointerdown 2']);
      touch('down', 1, 100, 100);
      touch('up', 1, 100, 100);
      assert.equal(selected(), 0, 'a single tap on the empty globe still deselects');
    });

    for (const [key, tool] of [['m', 'marker'], ['d', 'draw']]) {
      it(`place nothing with the ${tool} tool`, () => {
        press(key);
        pinch();
        pinch();
        const { markers, paths } = viewer.exportScene();
        assert.deepEqual([markers.length, paths.length], [1, 0]);
        assert.deepEqual(reached.filter((entry) => entry.startsWith('pointerdown')), []);
      });
    }

    const position = () => { const [{ lat, lon }] = viewer.exportScene().markers; return [lat, lon]; };

    it('do not drag a marker', () => {
      viewer.hitTest = () => ({ kind: 'marker', id: 'm1' });
      pinch();
      assert.deepEqual(position(), [52.5, 13.4]);
      touch('down', 1, 100, 100);
      touch('move', 1, 120, 100);
      touch('up', 1, 120, 100);
      assert.deepEqual(position(), [10, 12], 'one finger still does');
    });

    for (const [name, interrupt] of [
      ['a second finger lands', () => touch('down', 2, 200, 100)],
      ['the browser cancels the touch', () => touch('cancel', 1, 140, 100)],
    ]) {
      // BUG114: the item stayed where it was dragged to, with extra undo steps
      it(`put a dragged marker back when ${name}, without an undo step`, () => {
        viewer.hitTest = () => ({ kind: 'marker', id: 'm1' });
        touch('down', 1, 100, 100);
        touch('move', 1, 120, 100);
        touch('up', 1, 120, 100);
        press('z', { ctrlKey: true });
        press('s', { ctrlKey: true });
        assert.equal(overlay.isDirty, false);

        touch('down', 1, 100, 100);
        // More steps than the undo history holds
        for (let i = 1; i <= 60; i++) touch('move', 1, 100 + i, 100);
        assert.deepEqual(position(), [10, 16]);
        interrupt();
        touch('move', 1, 300, 300);
        assert.deepEqual(position(), [52.5, 13.4]);
        assert.equal(overlay.isDirty, false, 'nothing to save');
        press('z', { ctrlKey: true });
        assert.deepEqual(position(), [52.5, 13.4], 'nothing to undo');
        press('z', { ctrlKey: true, shiftKey: true });
        assert.deepEqual(position(), [10, 12], 'redo still works');
      });
    }

    // BUG100b
    it('leave the view alone when they cancel a drag', () => {
      const { setScene } = viewer;
      const views = [];
      viewer.setScene = (scene, options) => { views.push(options?.keepView); setScene(scene); };
      viewer.hitTest = () => ({ kind: 'marker', id: 'm1' });
      touch('down', 1, 100, 100);
      touch('move', 1, 120, 100);
      touch('cancel', 1, 120, 100);
      assert.deepEqual(position(), [52.5, 13.4]);
      assert.ok(views.length > 1);
      assert.ok(views.every(Boolean), 'the map would fly to its starting view');
    });

    it('put a dragged arc height back', () => {
      const arc = { id: 'a1', name: { en: 'Arc' }, start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 }, maxAltitude: 0.5 };
      viewer.setPreview = () => {};
      viewer.projectPointToClient = () => ({ clientX: 100, clientY: 100 });
      overlay.close();
      viewer.setScene({ ...SCENE, arcs: [arc] });
      return openStudio(viewer).then((opened) => {
        overlay = opened;
        Object.assign(document.getElementById('viewport'), {
          setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => true,
        });
        viewer.hitTest = () => ({ kind: 'arc', id: 'a1' });
        touch('down', 1, 300, 300);
        touch('up', 1, 300, 300);
        const height = () => viewer.exportScene().arcs[0].maxAltitude;
        touch('down', 1, 100, 100);
        touch('move', 1, 100, 60);
        assert.equal(height(), 0.7);
        touch('down', 2, 200, 100);
        assert.equal(height(), 0.5);
        press('z', { ctrlKey: true });
        assert.equal(height(), 0.5);
      });
    });

    // The tool forgot the gesture as soon as its first finger lifted
    it('stay with the tool until the last finger lifts', () => {
      press('m');
      touch('down', 1, 100, 100);
      touch('down', 2, 200, 100);
      touch('up', 1, 100, 100);
      touch('down', 3, 100, 100);
      touch('up', 3, 100, 100);
      touch('up', 2, 200, 100);
      assert.deepEqual(reached.filter((entry) => entry.startsWith('pointerdown')), []);
      assert.equal(viewer.exportScene().markers.length, 1);
      press('v');
      touch('down', 1, 100, 100);
      assert.deepEqual(reached.slice(-1), ['pointerdown 1'], 'the next touch is free again');
      touch('up', 1, 100, 100);
    });
  });

  // BUG36c: the cached app.js module does not run its auto-boot a second time
  it('boots once per open when reopened (BUG36c)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    (await openStudio(viewer)).close();
    const overlay = await openStudio(viewer);
    assert.equal(document.querySelectorAll('#menu-bar .logo').length, 1);
    assert.equal(document.querySelectorAll('#scene-graph-dock .sg-root').length, 1);
    overlay.close();
  });

  // BUG36c: embedders choose their own ids
  it('boots when the viewer has its own id (BUG36c)', async () => {
    const viewer = setupViewer('my-globe');
    viewer.setScene(SCENE);
    const overlay = await openStudio(viewer);
    assert.deepEqual(warnings, []);
    assert.equal(viewer.id, 'my-globe');
    assert.equal(viewer.exportScene().markers.length, 1);
    press('n', { ctrlKey: true });
    assert.equal(viewer.exportScene().markers.length, 0, 'Studio should drive this viewer');
    overlay.close();
  });

  // BUG36c: moving the viewer in the DOM recreates its controller with an empty scene
  it('gives the viewer its scene and camera back on close (BUG36c)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    viewer.flyTo({ lat: 40, lon: 20 }, { zoom: 2 });
    (await openStudio(viewer)).close();
    assert.equal(viewer.exportScene().markers[0]?.id, 'm1');
    assert.deepEqual(viewer.getCameraState(), { centerLat: 40, centerLon: 20, zoom: 2 });
  });

  // BUG36c: the handed-over scene can be missing: too big for sessionStorage, or
  // already consumed by a bundle whose boot failed before the multi-file fallback
  it('takes the scene from the viewer when no scene was handed over (BUG36c)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    const overlay = new StudioOverlay(viewer, { studioBase: STUDIO_BASE });
    await overlay.open();
    assert.equal(viewer.exportScene().markers[0]?.id, 'm1');
    overlay.close();
  });

  // BUG36c: listeners of a closed session must not act on the page or the next session
  it('stops handling keys after close (BUG36c)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    (await openStudio(viewer)).close();
    press('n', { ctrlKey: true });
    assert.equal(viewer.exportScene().markers.length, 1);
  });

  // BUG36d: edits and saves have to reach the overlay
  it('passes the unsaved state to the overlay (BUG36d)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    const overlay = await openStudio(viewer);
    assert.equal(overlay.isDirty, false);
    press('n', { ctrlKey: true });
    assert.equal(overlay.isDirty, true, 'edit marks the overlay dirty');
    press('s', { ctrlKey: true });
    assert.equal(overlay.isDirty, false, 'save clears it');
    overlay.close();
    assert.deepEqual(confirms, [], 'no prompt after saving');
  });

  // BUG39d, BUG39e: the viewer's own buttons changed only the viewer's scene, so
  // Studio's copy switched everything back on the next edit
  for (const [bug, event, detail, read] of [
    ['BUG39d', 'projectionChange', 'azimuthalEquidistant', (scene) => scene.projection],
    ['BUG39e', 'themeChange', 'grayscale-flat', (scene) => scene.theme],
    ['BUG39e', 'planetChange', { id: 'mars' }, (scene) => scene.planet],
  ]) {
    it(`keeps a ${event} from the viewer's own controls on the next edit (${bug})`, async () => {
      const viewer = setupViewer('viewer');
      viewer.setScene(SCENE);
      const overlay = await openStudio(viewer);
      const before = read(viewer.exportScene());
      const edit = () => {
        press('a', { ctrlKey: true });
        press('d', { ctrlKey: true });
      };

      viewer.dispatchEvent(new dom.window.CustomEvent(event, { detail }));
      assert.equal(overlay.isDirty, true, 'the change would be saved, so it counts as unsaved');
      edit();
      assert.equal(viewer.exportScene().markers.length, 2);
      assert.deepEqual(read(viewer.exportScene()), detail);

      press('z', { ctrlKey: true });
      assert.equal(viewer.exportScene().markers.length, 1, 'first undo takes back the edit');
      assert.deepEqual(read(viewer.exportScene()), detail, 'and leaves the view alone');
      press('z', { ctrlKey: true });
      assert.deepEqual(read(viewer.exportScene()), before, 'second undo takes back the switch');
      overlay.close();
    });
  }

  // BUG54: a value the format refuses was recorded anyway, and the globe stopped
  // showing any further edit
  describe('changes the scene format refuses (BUG54)', () => {
    const modalText = () => document.querySelector('.modal-overlay')?.textContent ?? '';
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    function openFile(text) {
      const { prototype } = dom.window.HTMLInputElement;
      prototype.click = function pickFile() {
        Object.defineProperty(this, 'files', { value: [{ text: async () => text }] });
        this.onchange();
      };
      press('o', { ctrlKey: true });
      return settle();
    }

    it('takes back the edit, says why, and keeps working', async () => {
      const viewer = setupViewer('viewer');
      viewer.setScene(SCENE);
      const overlay = await openStudio(viewer);
      const edit = (field, value) => {
        const input = document.querySelector(`#properties [data-field="${field}"]`);
        input.value = value;
        input.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
      };
      press('a', { ctrlKey: true });

      edit('lat', '200');
      assert.equal(viewer.exportScene().markers[0].lat, 52.5);
      assert.equal(overlay.isDirty, false, 'a refused edit leaves nothing to save');
      assert.match(modalText(), /markers\[0\]\.lat must be within \[-90, 90\]/);
      assert.equal(document.querySelector('#properties [data-field="lat"]').value, '52.5');

      edit('lat', '300');
      assert.equal(document.querySelectorAll('.modal-overlay').length, 1, 'messages do not pile up');

      edit('lat', '10');
      assert.equal(viewer.exportScene().markers[0].lat, 10);
      press('z', { ctrlKey: true });
      assert.equal(viewer.exportScene().markers[0].lat, 52.5, 'refused edits are not undo steps');
      overlay.close();
    });

    it('does not open a faulty file and lists its problems', async () => {
      const viewer = setupViewer('viewer');
      viewer.setScene(SCENE);
      const overlay = await openStudio(viewer);

      await openFile(JSON.stringify({ ...SCENE, markers: [{ id: 'x', lat: 0, lon: 0, visualType: 'pin' }] }));
      assert.match(modalText(), /visualType must be one of dot\|image\|model\|text/);
      assert.equal(viewer.exportScene().markers[0].id, 'm1');

      for (const text of ['{ not json', 'null', '[]']) {
        await openFile(text);
        assert.match(modalText(), /isn't a Globi scene/, text);
        assert.equal(viewer.exportScene().markers[0].id, 'm1');
      }
      assert.equal(overlay.isDirty, false);

      await openFile(JSON.stringify({ ...SCENE, markers: [{ id: 'good', lat: 0, lon: 0 }] }));
      assert.equal(viewer.exportScene().markers[0].id, 'good');
      overlay.close();
    });

    it('says so when the clipboard has no scene', async () => {
      const viewer = setupViewer('viewer');
      viewer.setScene(SCENE);
      const overlay = await openStudio(viewer);
      const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { readText: async () => 'hello' } } });
      try {
        const item = document.querySelector('#menu-bar [data-action="newFromClipboard"]');
        item.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
        await settle();
      } finally {
        Object.defineProperty(globalThis, 'navigator', original);
      }
      assert.match(modalText(), /isn't a Globi scene/);
      assert.equal(viewer.exportScene().markers[0].id, 'm1');
      overlay.close();
    });
  });

  // BUG36d
  it('asks before closing with unsaved changes and then discards them (BUG36d)', async () => {
    const viewer = setupViewer('viewer');
    viewer.setScene(SCENE);
    const overlay = await openStudio(viewer);
    press('n', { ctrlKey: true });

    globalThis.confirm = (msg) => { confirms.push(msg); return false; };
    overlay.close();
    assert.equal(confirms.length, 1);
    assert.ok(document.querySelector('.studio-overlay'), 'cancel keeps Studio open');

    globalThis.confirm = () => true;
    overlay.close();
    assert.ok(!document.querySelector('.studio-overlay'));
    assert.equal(viewer.exportScene().markers.length, 1, 'discarded edits do not stay in the viewer');
  });
});
