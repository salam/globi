import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMenuItems } from '../src/accessibility/contextMenu.js';
import { GlobeController } from '../src/controller/globeController.js';

// BUG35: the right-click menu never listed "Copy as image" although the handler existed.
describe('context menu — Copy as image item', () => {
  it('includes "Copy as image" in base menu items', () => {
    const items = buildMenuItems({ entityAtPoint: null, latLon: { lat: 0, lon: 0 } });
    const labels = items.map((i) => i.label);
    assert.ok(labels.includes('Copy as image'), 'Missing "Copy as image" menu item');
  });

  it('includes "Copy as image" when marker is at point', () => {
    const marker = { id: 'm1', name: { en: 'Test' }, lat: 0, lon: 0 };
    const items = buildMenuItems({ entityAtPoint: { type: 'marker', entity: marker }, latLon: { lat: 0, lon: 0 } });
    const labels = items.map((i) => i.label);
    assert.ok(labels.includes('Copy as image'), 'Missing "Copy as image" when marker present');
  });

  it('"Copy as image" has action copyAsImage', () => {
    const items = buildMenuItems({ entityAtPoint: null, latLon: { lat: 0, lon: 0 } });
    const item = items.find((i) => i.label === 'Copy as image');
    assert.equal(item.action, 'copyAsImage');
  });

  it('"Copy as image" appears after "Copy coordinates"', () => {
    const items = buildMenuItems({ entityAtPoint: null, latLon: { lat: 0, lon: 0 } });
    const labels = items.filter((i) => i.label).map((i) => i.label);
    const coordIdx = labels.indexOf('Copy coordinates');
    const imageIdx = labels.indexOf('Copy as image');
    assert.ok(imageIdx > coordIdx, '"Copy as image" should appear after "Copy coordinates"');
  });
});

describe('GlobeController.captureScreenshot delegation', () => {
  it('delegates to active renderer captureScreenshot', async () => {
    const fakeBlob = new Blob(['test'], { type: 'image/png' });
    const renderer = {
      init() {},
      renderScene() {},
      destroy() {},
      async captureScreenshot(opts) {
        return fakeBlob;
      },
    };
    const controller = new GlobeController({ renderer });
    const result = await controller.captureScreenshot({ width: 100, height: 50 });
    assert.equal(result, fakeBlob);
  });

  it('rejects when renderer does not support captureScreenshot', async () => {
    const renderer = {
      init() {},
      renderScene() {},
      destroy() {},
    };
    const controller = new GlobeController({ renderer });
    await assert.rejects(
      () => controller.captureScreenshot(),
      /not supported/,
    );
  });
});
