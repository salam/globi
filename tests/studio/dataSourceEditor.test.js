import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

let DataSourceEditor;
beforeEach(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.HTMLElement = dom.window.HTMLElement;
  ({ DataSourceEditor } = await import('../../studio/components/dataSourceEditor.js'));
});

describe('DataSourceEditor', () => {
  it('opens modal with empty sources', () => {
    const scene = { markers: [], paths: [], arcs: [], regions: [], dataSources: [] };
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: () => {},
    });
    editor.open();
    const overlay = document.querySelector('.modal-overlay');
    assert.ok(overlay, 'modal should open');
    const title = overlay.querySelector('.modal-title');
    assert.equal(title.textContent, 'Data Sources');
  });

  it('renders existing sources as cards', () => {
    const scene = {
      markers: [], paths: [], arcs: [], regions: [],
      dataSources: [
        { id: 'src-1', name: 'Test Source', shortName: 'TS', url: 'https://example.com', description: 'A test', license: 'MIT' },
        { id: 'src-2', name: 'Other', shortName: 'OT', url: 'https://other.com', description: '', license: '' },
      ],
    };
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: () => {},
    });
    editor.open();
    const inputs = document.querySelectorAll('.datasource-list input');
    // Each card: name + shortName + id + url + license + description = 6 inputs
    assert.ok(inputs.length >= 12, `should have inputs for both sources, got ${inputs.length}`);
  });

  it('saves valid sources on Save click', () => {
    const scene = {
      markers: [], paths: [], arcs: [], regions: [],
      dataSources: [
        { id: 'src-1', name: 'Test Source', shortName: 'TS', url: 'https://example.com', description: '', license: '' },
      ],
    };
    let saved = null;
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: (ds) => { saved = ds; },
    });
    editor.open();
    // Click Save
    const buttons = document.querySelectorAll('.preview-btn');
    const saveBtn = [...buttons].find(b => b.textContent === 'Save');
    assert.ok(saveBtn, 'Save button should exist');
    saveBtn.click();
    assert.ok(saved, 'onChange should have been called');
    assert.equal(saved.length, 1);
    assert.equal(saved[0].name, 'Test Source');
  });

  // BUG54
  it('stays open when the change is refused, so nothing typed is lost', () => {
    const scene = {
      markers: [], paths: [], arcs: [], regions: [],
      dataSources: [{ id: 'src-1', name: 'A book', shortName: 'B', url: '', description: '', license: '' }],
    };
    let accept = false;
    new DataSourceEditor({ getScene: () => scene, onChange: () => accept }).open();
    const save = () => [...document.querySelectorAll('.preview-btn')].find(b => b.textContent === 'Save').click();
    save();
    assert.ok(document.querySelector('.modal-overlay'), 'refused: still open');
    accept = true;
    save();
    assert.ok(!document.querySelector('.modal-overlay'), 'accepted: closed');
  });

  it('filters out sources with empty name on save', () => {
    const scene = {
      markers: [], paths: [], arcs: [], regions: [],
      dataSources: [
        { id: 'src-1', name: 'Valid', shortName: 'V', url: 'https://example.com', description: '', license: '' },
        { id: 'src-2', name: '', shortName: '', url: '', description: '', license: '' },
      ],
    };
    let saved = null;
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: (ds) => { saved = ds; },
    });
    editor.open();
    const buttons = document.querySelectorAll('.preview-btn');
    const saveBtn = [...buttons].find(b => b.textContent === 'Save');
    saveBtn.click();
    assert.equal(saved.length, 1, 'empty-name source should be filtered out');
    assert.equal(saved[0].name, 'Valid');
  });

  it('shows reference count for sources linked to entities', () => {
    const scene = {
      markers: [
        { id: 'm1', sourceId: 'src-1' },
        { id: 'm2', sourceId: 'src-1' },
      ],
      paths: [{ id: 'p1', sourceId: 'src-1' }],
      arcs: [],
      regions: [],
      dataSources: [
        { id: 'src-1', name: 'Referenced', shortName: 'R', url: 'https://example.com', description: '', license: '' },
      ],
    };
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: () => {},
    });
    editor.open();
    const badge = document.querySelector('span[title*="3 entities"]');
    assert.ok(badge, 'should show reference count badge');
    assert.ok(badge.textContent.includes('3'), 'badge should show 3 refs');
  });

  it('cancel does not trigger onChange', () => {
    const scene = {
      markers: [], paths: [], arcs: [], regions: [],
      dataSources: [{ id: 'src-1', name: 'Test', shortName: 'T', url: '', description: '', license: '' }],
    };
    let called = false;
    const editor = new DataSourceEditor({
      getScene: () => scene,
      onChange: () => { called = true; },
    });
    editor.open();
    const buttons = document.querySelectorAll('.preview-btn');
    const cancelBtn = [...buttons].find(b => b.textContent === 'Cancel');
    cancelBtn.click();
    assert.equal(called, false, 'onChange should not be called on cancel');
  });
});
