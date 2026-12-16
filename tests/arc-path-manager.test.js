import test from 'node:test';
import assert from 'node:assert/strict';
import { ArcPathManager } from '../src/renderer/arcPathManager.js';
import { Group } from 'three';

test('ArcPathManager creates lines for arcs', () => {
  const manager = new ArcPathManager();
  const group = new Group();
  manager.update(group, [
    { id: 'a1', start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 }, color: '#ff0000', strokeWidth: 2 },
  ], []);
  assert.ok(group.children.length >= 1);
});

test('ArcPathManager creates lines for paths', () => {
  const manager = new ArcPathManager();
  const group = new Group();
  manager.update(group, [], [
    { id: 'p1', points: [{ lat: 0, lon: 0 }, { lat: 5, lon: 5 }, { lat: 10, lon: 10 }], color: '#00ff00' },
  ]);
  assert.ok(group.children.length >= 1);
});

test('ArcPathManager clears on update', () => {
  const manager = new ArcPathManager();
  const group = new Group();
  manager.update(group, [
    { id: 'a1', start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 } },
  ], []);
  assert.equal(group.children.length, 1);
  manager.update(group, [], []);
  assert.equal(group.children.length, 0);
});

test('ArcPathManager disposes cleanly', () => {
  const manager = new ArcPathManager();
  const group = new Group();
  manager.update(group, [
    { id: 'a1', start: { lat: 0, lon: 0 }, end: { lat: 10, lon: 10 } },
  ], []);
  manager.dispose();
  assert.equal(group.children.length, 0);
});

test('ArcPathManager setPath gives a path new points and keeps line and filter', () => {
  const manager = new ArcPathManager();
  const group = new Group();
  const path = (id, lon) => ({ id, points: [{ lat: 0, lon: 170 }, { lat: 0, lon }], color: '#00ff00' });
  manager.update(group, [], [path('p1', 175), path('p2', 175)]);
  const [line, other] = group.children;
  manager.filterPaths(['p2']);
  const { geometry, material } = line;
  let disposed = false;
  geometry.addEventListener('dispose', () => { disposed = true; });

  manager.setPath(path('p1', -150));
  manager.setPath(path('unknown', 0));
  assert.deepEqual(group.children, [line, other]);
  assert.equal(line.material, material);
  assert.equal(line.visible, false, 'a filter stays');
  assert.equal(disposed, true);
  // Over the 180th meridian, where x is -1, and not round by Africa
  const starts = line.geometry.getAttribute('instanceStart');
  assert.ok(starts.count >= 5);
  for (let i = 0; i < starts.count; i++) assert.ok(starts.getX(i) < -0.8);
});
