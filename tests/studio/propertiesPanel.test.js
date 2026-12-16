import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

let PropertiesPanel, dom;
beforeEach(async () => {
  dom = new JSDOM('<!DOCTYPE html><html><body><div id="props"></div></body></html>');
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.Event = dom.window.Event;
  ({ PropertiesPanel } = await import('../../studio/components/propertiesPanel.js'));
});

describe('PropertiesPanel', () => {
  it('shows scene settings when nothing selected', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth' }, projection: 'globe', locale: 'en' },
      selectedIds: [],
      locale: 'en',
      onChange: () => {},
    });
    panel.render();
    assert.ok(el.textContent.includes('Scene') || el.querySelector('.props-header'));
  });

  it('shows marker fields when marker selected', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: {
        markers: [{ id: 'm1', name: { en: 'Berlin' }, lat: 52.52, lon: 13.405, color: '#ff0000', visualType: 'dot', calloutMode: 'hover' }],
        arcs: [], paths: [], regions: [],
      },
      selectedIds: ['m1'],
      locale: 'en',
      onChange: () => {},
    });
    panel.render();
    const nameInput = el.querySelector('[data-field="name"]');
    assert.ok(nameInput);
  });

  it('fires onChange when field is edited', () => {
    const el = document.getElementById('props');
    let change = null;
    const panel = new PropertiesPanel(el, {
      scene: {
        markers: [{ id: 'm1', name: { en: 'Berlin' }, lat: 52.52, lon: 13.405, color: '#ff0000', visualType: 'dot', calloutMode: 'hover' }],
        arcs: [], paths: [], regions: [],
      },
      selectedIds: ['m1'],
      locale: 'en',
      onChange: (entityType, id, field, value) => { change = { entityType, id, field, value }; },
    });
    panel.render();
    const nameInput = el.querySelector('[data-field="name"]');
    nameInput.value = 'Munich';
    nameInput.dispatchEvent(new Event('change'));
    assert.ok(change);
    assert.equal(change.field, 'name');
    assert.equal(change.value, 'Munich');
  });

  it('uses CSS class names matching styles.css', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth' }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    assert.ok(el.querySelector('.field-label'), 'should use field-label class');
    assert.ok(el.querySelector('.field-input') || el.querySelector('.field-select'), 'should use field-input or field-select class');
    assert.ok(el.querySelector('.field'), 'should use field class for rows');
  });

  it('renders theme as a select with valid values', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth' }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const themeSelect = el.querySelector('select[data-field="theme"]');
    assert.ok(themeSelect, 'theme should be a select');
    assert.equal(themeSelect.value, 'photo');
    assert.equal(themeSelect.options.length, 5);
  });

  it('renders projection as a select with valid values', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth' }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const projSelect = el.querySelector('select[data-field="projection"]');
    assert.ok(projSelect);
    assert.equal(projSelect.value, 'globe');
    const values = [...projSelect.options].map(o => o.value);
    assert.deepEqual(values, ['globe', 'azimuthalEquidistant', 'orthographic', 'equirectangular']);
  });

  it('renders body as a select with celestial preset IDs', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'mars' }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const bodySelect = el.querySelector('select[data-field="planet.id"]');
    assert.ok(bodySelect);
    assert.equal(bodySelect.value, 'mars');
  });

  it('renders lightingMode as a select with fixed and sun', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth', lightingMode: 'fixed', showBorders: true, showLabels: true }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const lightSelect = el.querySelector('select[data-field="planet.lightingMode"]');
    assert.ok(lightSelect);
    assert.deepEqual([...lightSelect.options].map(o => o.value), ['fixed', 'sun']);
  });

  it('renders showBorders as a checkbox', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth', lightingMode: 'fixed', showBorders: true, showLabels: false }, projection: 'globe', locale: 'en' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const checkbox = el.querySelector('input[type="checkbox"][data-field="planet.showBorders"]');
    assert.ok(checkbox);
    assert.equal(checkbox.checked, true);
  });

  it('renders surfaceTint as a color picker', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { theme: 'photo', planet: { id: 'earth' }, projection: 'globe', locale: 'en', surfaceTint: '#ff0000' },
      selectedIds: [], locale: 'en', onChange: () => {},
    });
    panel.render();
    const colorInput = el.querySelector('input[type="color"][data-field="surfaceTint"]');
    assert.ok(colorInput);
    assert.equal(colorInput.value, '#ff0000');
  });

  it('renders entity color as a color picker', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: {
        markers: [{ id: 'm1', name: { en: 'Test' }, lat: 0, lon: 0, color: '#ff0000', visualType: 'dot', calloutMode: 'hover' }],
        arcs: [], paths: [], regions: [],
      },
      selectedIds: ['m1'], locale: 'en', onChange: () => {},
    });
    panel.render();
    const colorInput = el.querySelector('input[type="color"][data-field="color"]');
    assert.ok(colorInput, 'color should be a color picker');
  });

  it('renders visualType as a select dropdown', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: {
        markers: [{ id: 'm1', name: { en: 'Test' }, lat: 0, lon: 0, color: '#ff0000', visualType: 'dot', calloutMode: 'hover' }],
        arcs: [], paths: [], regions: [],
      },
      selectedIds: ['m1'], locale: 'en', onChange: () => {},
    });
    panel.render();
    const vtSelect = el.querySelector('select[data-field="visualType"]');
    assert.ok(vtSelect, 'visualType should be a select');
    assert.equal(vtSelect.value, 'dot');
    // BUG54: the list offered types the scene format refuses
    assert.deepEqual([...vtSelect.options].map((option) => option.value), ['dot', 'image', 'model', 'text']);
  });

  it('renders calloutMode as a select dropdown', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: {
        markers: [{ id: 'm1', name: { en: 'Test' }, lat: 0, lon: 0, color: '#ff0000', visualType: 'dot', calloutMode: 'hover' }],
        arcs: [], paths: [], regions: [],
      },
      selectedIds: ['m1'], locale: 'en', onChange: () => {},
    });
    panel.render();
    const cmSelect = el.querySelector('select[data-field="calloutMode"]');
    assert.ok(cmSelect, 'calloutMode should be a select');
    assert.equal(cmSelect.value, 'hover');
  });

  // BUG42: app.js calls updateCameraDisplay() on every camera move
  it('updates the live camera values in place and uses them when clicked', () => {
    const el = document.getElementById('props');
    let camera = { zoom: 1, centerLat: 0, centerLon: 0 };
    const changes = [];
    const panel = new PropertiesPanel(el, {
      scene: { planet: { id: 'earth' } },
      selectedIds: [],
      locale: 'en',
      getCamera: () => camera,
      onChange: (_type, _id, field, value) => { changes.push([field, value]); },
    });
    panel.render();
    const zoomInput = el.querySelector('[data-field="initialZoom"]');

    camera = { zoom: 2.5, centerLat: 47.4, centerLon: 8.5 };
    panel.updateCameraDisplay(camera);

    assert.ok(el.textContent.includes('2.50'));
    assert.ok(el.textContent.includes('47.4, 8.5'));
    assert.equal(el.querySelector('[data-field="initialZoom"]'), zoomInput, 'inputs must not be rebuilt while typing');
    [...el.querySelectorAll('span')].find((n) => n.textContent === '2.50').click();
    assert.deepEqual(changes, [['initialZoom', 2.5]]);
  });

  it('ignores camera updates while an entity is selected', () => {
    const el = document.getElementById('props');
    const panel = new PropertiesPanel(el, {
      scene: { markers: [{ id: 'm1', lat: 0, lon: 0 }] },
      selectedIds: [],
      locale: 'en',
      getCamera: () => ({ zoom: 1, centerLat: 0, centerLon: 0 }),
      onChange: () => {},
    });
    panel.render();
    panel.update({ selectedIds: ['m1'] });
    assert.doesNotThrow(() => panel.updateCameraDisplay({ zoom: 2, centerLat: 1, centerLon: 1 }));
  });
});
