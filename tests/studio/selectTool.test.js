import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SelectTool } from '../../studio/tools/selectTool.js';

describe('SelectTool', () => {
  it('calls onSelect with hit entity on click', () => {
    let selected = null;
    const fakeController = {
      hitTest: (x, y) => ({ kind: 'marker', id: 'm1' }),
      screenToLatLon: () => ({ lat: 0, lon: 0 }),
    };
    const tool = new SelectTool({
      controller: fakeController,
      onSelect: (entity) => { selected = entity; },
      onDeselect: () => {},
      onMove: () => {},
    });
    tool.handleClick({ clientX: 100, clientY: 100 });
    assert.deepEqual(selected, { kind: 'marker', id: 'm1' });
  });

  it('enters point-editing mode on double-click of region', () => {
    let mode = null;
    const fakeController = {
      hitTest: () => ({ kind: 'region', id: 'r1' }),
      screenToLatLon: () => ({ lat: 0, lon: 0 }),
    };
    const tool = new SelectTool({
      controller: fakeController,
      onSelect: () => {},
      onDeselect: () => {},
      onMove: () => {},
      onPointEditMode: (entityId) => { mode = entityId; },
    });
    tool.handleDoubleClick({ clientX: 100, clientY: 100 });
    assert.equal(mode, 'r1');
  });

  it('calls onDeselect when clicking empty space', () => {
    let deselected = false;
    const fakeController = {
      hitTest: () => null,
      screenToLatLon: () => ({ lat: 0, lon: 0 }),
    };
    const tool = new SelectTool({
      controller: fakeController,
      onSelect: () => {},
      onDeselect: () => { deselected = true; },
      onMove: () => {},
    });
    tool.handleClick({ clientX: 100, clientY: 100 });
    assert.equal(deselected, true);
  });
});

// BUG42: app.js relied on arc handle methods that did not exist
describe('SelectTool arc height handle', () => {
  function setup() {
    const calls = { heights: [], deselected: 0, selected: 0 };
    const tool = new SelectTool({
      controller: { hitTest: () => null, screenToLatLon: () => ({ lat: 0, lon: 0 }) },
      onSelect: () => { calls.selected++; },
      onDeselect: () => { calls.deselected++; },
      onMove: () => {},
      onArcHeightChange: (id, delta) => { calls.heights.push([id, delta]); },
    });
    tool.setArcHandle({ id: 'a1', screenX: 100, screenY: 100 });
    return { tool, calls };
  }

  it('raises the arc when dragged up and lowers it when dragged down', () => {
    const { tool, calls } = setup();
    assert.ok(tool.isOnArcHandle(102, 99));
    tool.handleMouseDown({ clientX: 102, clientY: 99 });
    tool.handleMouseMove({ clientX: 102, clientY: 79 });
    tool.handleMouseMove({ clientX: 102, clientY: 89 });
    assert.equal(calls.heights.length, 2);
    assert.equal(calls.heights[0][0], 'a1');
    assert.ok(calls.heights[0][1] > 0);
    assert.ok(calls.heights[1][1] < 0);
  });

  it('stops changing the height after release', () => {
    const { tool, calls } = setup();
    tool.handleMouseDown({ clientX: 100, clientY: 100 });
    tool.handleMouseUp();
    tool.handleMouseMove({ clientX: 100, clientY: 50 });
    assert.equal(calls.heights.length, 0);
  });

  it('keeps the arc selected when the handle is clicked', () => {
    const { tool, calls } = setup();
    tool.handleMouseDown({ clientX: 100, clientY: 100 });
    tool.handleMouseUp();
    tool.handleClick({ clientX: 100, clientY: 100 });
    assert.equal(calls.deselected, 0);
  });

  it('ignores the old handle position once cleared', () => {
    const { tool, calls } = setup();
    tool.clearArcHandle();
    assert.ok(!tool.isOnArcHandle(100, 100));
    tool.handleMouseDown({ clientX: 100, clientY: 100 });
    tool.handleMouseMove({ clientX: 100, clientY: 50 });
    assert.equal(calls.heights.length, 0);
  });
});
