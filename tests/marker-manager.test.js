import test from 'node:test';
import assert from 'node:assert/strict';
import { MarkerManager } from '../src/renderer/markerManager.js';
import { latLonToCartesian } from '../src/math/geo.js';
import { Group, Vector3 } from 'three';

test('MarkerManager creates sphere meshes for dot markers', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    { id: 'm1', lat: 0, lon: 0, alt: 0, visualType: 'dot', color: '#ff0000' },
  ], 'en');
  assert.equal(group.children.length, 1);
  const child = group.children[0];
  assert.ok(child.isMesh, 'dot marker should be a Mesh (sphere), not a Sprite');
});

test('MarkerManager removes old markers on update', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    { id: 'm1', lat: 0, lon: 0, alt: 0, visualType: 'dot' },
    { id: 'm2', lat: 10, lon: 10, alt: 0, visualType: 'dot' },
  ], 'en');
  assert.equal(group.children.length, 2);

  manager.update(group, [
    { id: 'm1', lat: 0, lon: 0, alt: 0, visualType: 'dot' },
  ], 'en');
  assert.equal(group.children.length, 1);
});

test('MarkerManager returns marker map for hit testing', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    { id: 'zrh', lat: 47.37, lon: 8.54, alt: 0, visualType: 'dot' },
  ], 'en');
  const map = manager.getMarkerMap();
  assert.ok(map.has('zrh'));
});

test('MarkerManager disposes all resources', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    { id: 'm1', lat: 0, lon: 0, alt: 0, visualType: 'dot' },
  ], 'en');
  manager.dispose();
  assert.equal(manager.getMarkerMap().size, 0);
});

// BUG13: ISS current marker should render only the 3D model, not a sphere dot
test('BUG13: ISS current marker renders only 3D model group, no sphere dot', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    {
      id: 'iss-current',
      lat: 12.5,
      lon: 89.1,
      alt: 0.06,
      visualType: 'dot',
      category: 'iss',
      color: '#f5d547',
      pulse: true,
    },
  ], 'en');

  // Should have: 1 ISS model group + 2 pulse ring sprites = 3 children
  // Should NOT have a sphere dot mesh
  const children = group.children;
  const issModel = children.find((c) => c.isGroup);
  assert.ok(issModel, 'ISS model group should exist');
  assert.equal(issModel.userData.markerId, 'iss-current');

  // No SphereGeometry mesh should be present
  const sphereDot = children.find((c) => c.isMesh && c.geometry?.type === 'SphereGeometry');
  assert.equal(sphereDot, undefined, 'No sphere dot should be rendered for ISS current marker');
});

test('ISS marker gets two staggered pulse rings', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    {
      id: 'iss-current',
      lat: 12.5,
      lon: 89.1,
      alt: 0.06,
      visualType: 'dot',
      category: 'iss',
      color: '#f5d547',
      pulse: true,
    },
  ], 'en');

  const pulseRings = group.children.filter((c) => c.userData?.isPulseRing);
  assert.equal(pulseRings.length, 2, 'ISS should have 2 pulse rings');
  assert.equal(pulseRings[0].userData.phaseOffset, 0, 'First ring has no phase offset');
  assert.equal(pulseRings[1].userData.phaseOffset, 0.75, 'Second ring is staggered');
  assert.ok(pulseRings[0].userData.isIssRing, 'Ring is flagged as ISS ring');
});

test('non-ISS pulse marker gets a single pulse ring', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    {
      id: 'alert-marker',
      lat: 40,
      lon: -74,
      alt: 0,
      visualType: 'dot',
      color: '#ff0000',
      pulse: true,
    },
  ], 'en');

  const pulseRings = group.children.filter((c) => c.userData?.isPulseRing);
  assert.equal(pulseRings.length, 1, 'Non-ISS should have 1 pulse ring');
  assert.equal(pulseRings[0].userData.isIssRing, false);
});

test('ISS marker with orbitWaypoints enables hasPulseAnimations', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    {
      id: 'iss-current',
      lat: 0,
      lon: 0,
      alt: 0.06,
      visualType: 'dot',
      category: 'iss',
      color: '#f5d547',
      pulse: true,
      fetchedAtMs: 1000000,
      orbitWaypoints: [
        { lat: 0, lon: 0, alt: 0.06, timestampMs: 1000000 },
        { lat: 5, lon: 10, alt: 0.06, timestampMs: 1060000 },
      ],
    },
  ], 'en');

  assert.ok(manager.hasPulseAnimations(), 'ISS with orbit waypoints enables animation');
});

test('MarkerManager moveMarkers moves the same objects, with their pulse rings', () => {
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [
    { id: 'm1', lat: 0, lon: 0, alt: 0, visualType: 'dot', pulse: true },
    { id: 'm2', lat: 10, lon: 10, alt: 0, visualType: 'dot' },
  ], 'en');
  const children = [...group.children];
  const { object } = manager.getMarkerMap().get('m1');
  const still = manager.getMarkerMap().get('m2').object.position.clone();
  manager.filterMarkers(['m2']);
  manager.moveMarkers(new Map([['m1', { lat: 90, lon: 0, alt: 0.5 }], ['unknown', { lat: 1, lon: 1, alt: 0 }]]));
  assert.equal(manager.getMarkerMap().get('m1').object, object);
  assert.deepEqual(group.children, children);
  const moved = children.filter((child) => child.userData.markerId === 'm1');
  assert.equal(moved.length, 2);
  for (const { position, visible } of moved) {
    assert.ok(position.distanceTo({ x: 0, y: 1.5, z: 0 }) < 1e-9);
    assert.equal(visible, false, 'a filter stays');
  }
  assert.deepEqual(manager.getMarkerMap().get('m2').object.position, still);
});

test('MarkerManager moveMarkers moves pictures, texts, models and the space station', () => {
  const manager = new MarkerManager();
  const group = new Group();
  const station = { id: 'iss-current', category: 'iss', visualType: 'model', pulse: true };
  const markers = [{ id: 'image', visualType: 'image' }, { id: 'text', visualType: 'text' }, { id: 'model', visualType: 'model' }, station];
  manager.update(group, markers.map((marker) => ({ ...marker, lat: 0, lon: 0, alt: 0 })), 'en');
  manager.applyZoom(2);
  const look = () => group.children.map((child) => [child, child.scale.x]);
  const before = look();
  const facing = (id) => manager.getMarkerMap().get(id).object.getWorldDirection(new Vector3());
  const turned = facing('model');

  manager.moveMarkers(new Map(markers.map(({ id }) => [id, { lat: 0, lon: 90, alt: 0.1 }])));
  assert.deepEqual(look().map(([, scale]) => scale), before.map(([, scale]) => scale));
  group.children.forEach((child, i) => {
    assert.equal(child, before[i][0]);
    assert.ok(child.position.distanceTo({ x: 0, y: 0, z: -1.1 }) < 1e-9, child.userData.markerId);
  });
  assert.equal(group.children.length, 6, 'two rings round the station');
  // Its model was built to look along the line to the middle of the planet
  assert.ok(facing('iss-current').distanceTo(new Vector3(0, 0, 1)) < 1e-9);
  assert.deepEqual(facing('model'), turned, 'a triangle keeps its direction');
});

/** A station that crosses the 180th meridian: from 170° to -170° within ten minutes. */
function stationOverDateLine(t, nowMs) {
  t.mock.method(Date, 'now', () => nowMs);
  const manager = new MarkerManager();
  const group = new Group();
  manager.update(group, [{
    id: 'iss-current', lat: 0, lon: 170, alt: 0, category: 'iss', pulse: true, fetchedAtMs: nowMs,
    orbitWaypoints: [
      { lat: 0, lon: 170, alt: 0, timestampMs: 1_000_000 },
      { lat: 0, lon: -170, alt: 0, timestampMs: 1_600_000 },
    ],
  }], 'en');
  manager.animate(0);
  return { manager, group, station: group.children.find((c) => c.userData.markerId === 'iss-current') };
}

// BUG99: halfway from 170° to -170° is 180°, not 0° on the other side of the planet
test('BUG99: the space station takes the short way over the 180th meridian', (t) => {
  const { group, station } = stationOverDateLine(t, 1_300_000);
  assert.ok(station.position.x < -0.999, `expected x near -1, got ${station.position.x}`);
  for (const ring of group.children.filter((c) => c.userData.isPulseRing)) {
    assert.ok(ring.position.x < -0.999, 'the rings go with it');
  }
  const ahead = group.children.find((c) => c.userData.isIssProjected);
  const xs = ahead.geometry.getAttribute('position').array.filter((_, i) => i % 3 === 0);
  assert.ok(xs.every((x) => x < -0.999), 'the line ahead starts at the station');
});

test('a space station with old positions stays where it was recorded, without a word', (t) => {
  const logs = ['log', 'warn'].map((name) => t.mock.method(console, name, () => {}));
  const { station } = stationOverDateLine(t, 9_000_000);
  const recorded = latLonToCartesian(0, 170, 1, 0);
  assert.ok(Math.hypot(station.position.x - recorded.x, station.position.z - recorded.z) < 1e-9);
  assert.deepEqual(logs.map((log) => log.mock.callCount()), [0, 0]);
});

test('MarkerManager setMarker takes over new words and stops the old orbit', (t) => {
  const { manager, group, station } = stationOverDateLine(t, 1_300_000);
  const marker = { id: 'iss-current', lat: 1, lon: 2, alt: 0, category: 'iss', description: { en: 'Now' }, orbitWaypoints: null };
  manager.setMarker(marker);
  manager.setMarker({ id: 'unknown' });
  assert.equal(manager.getMarkerMap().get('iss-current').marker, marker);
  assert.equal(manager.getMarkerMap().get('iss-current').object, station, 'drawn as before');
  assert.equal(manager.getMarkerMap().size, 1);
  assert.equal(group.children.some((c) => c.userData.isIssProjected), false);
  const here = station.position.clone();
  manager.animate(1);
  assert.deepEqual(station.position, here);
});
