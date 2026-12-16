// A map with `live: "iss"`: its format, where the station is, and when positions are fetched.
// How the viewer shows it is tested in live-iss-viewer.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveIss, describeIss, issItems, positionAt } from '../src/live/iss.js';
import { exportSceneToJSON, importSceneFromJSON } from '../src/io/json.js';
import { createEmptyScene, normalizeScene, validateScene } from '../src/scene/schema.js';
import { SceneStore } from '../src/scene/store.js';
import { MINUTE, T0, issService, lonAt, settle } from './helpers/issService.js';

// --- Format ---

test('only maps with live: "iss" have the field', () => {
  assert.equal('live' in createEmptyScene(), false);
  assert.equal('live' in normalizeScene({ markers: [] }), false);
  assert.equal(normalizeScene({ live: 'iss' }).live, 'iss');
});

test('any other value of live is refused, also when a map is set or imported', () => {
  assert.deepEqual(validateScene({ live: 'iss' }).errors, []);
  for (const live of ['mir', '', null, true, {}]) {
    assert.deepEqual(validateScene({ live }).errors, ['live must be "iss"'], String(live));
  }
  assert.throws(() => new SceneStore().setScene({ live: 'mir' }), /live must be "iss"/);
  assert.throws(() => importSceneFromJSON('{"live":"mir"}'), /live must be "iss"/);
});

test('JSON export and import keep live', () => {
  assert.equal(importSceneFromJSON(exportSceneToJSON({ live: 'iss' })).live, 'iss');
});

test('the station never joins a group of labels, as it moves on', () => {
  const { markers } = normalizeScene({
    markers: [{ id: 'iss-current', category: 'iss', lat: 1, lon: 1 }, { id: 'a', lat: 1, lon: 1 }, { id: 'b', lat: 1, lon: 1.1 }],
  });
  assert.deepEqual(markers.map((m) => m._clusterSize), [1, 2, 2]);
});

// --- Where the station is ---

test('positionAt follows the great circle between known positions', () => {
  // 10 minutes of an orbit: in plain numbers, halfway would be 52° N
  const waypoints = [{ lat: 52, lon: -60, alt: 0.06, timestampMs: 0 }, { lat: 52, lon: 0, alt: 0.08, timestampMs: 600 }];
  const { lat, lon, alt } = positionAt(waypoints, 300);
  assert.ok(lat > 55.8 && lat < 56, `halfway at ${lat}`);
  assert.ok(Math.abs(lon + 30) < 1e-9);
  assert.ok(Math.abs(alt - 0.07) < 1e-12);
});

test('positionAt knows nothing outside the known time', () => {
  const waypoints = [{ lat: 0, lon: 0, alt: 0, timestampMs: 100 }, { lat: 0, lon: 10, alt: 0, timestampMs: 200 }];
  assert.equal(positionAt(waypoints, 99), null);
  assert.equal(positionAt(waypoints, 200), null);
  assert.equal(positionAt([], 100), null);
  assert.ok(Math.abs(positionAt(waypoints, 100).lon) < 1e-9);
});

test('the description gives date and time in UTC', () => {
  assert.equal(describeIss(T0, 27606.8), 'Position on 16 Dec 2026, 10:42 UTC. Speed 27,600 km/h.');
  assert.equal(describeIss(Date.UTC(2027, 0, 2, 3, 4), NaN), 'Position on 2 Jan 2027, 03:04 UTC.');
});

const TRACK = {
  velocityKmh: 27606.8,
  waypoints: [-15, -5, 5].map((minutes) => ({ lat: 0, lon: lonAt(T0 + minutes * MINUTE), alt: 0.06, timestampMs: T0 + minutes * MINUTE })),
};

test('issItems gives marker, orbit up to now and data source', () => {
  const items = issItems(normalizeScene({}), TRACK, T0);
  const { errors, scene } = validateScene(items);
  assert.deepEqual(errors, []);
  const [marker] = scene.markers;
  assert.deepEqual([marker.id, marker.category, marker.name.en], ['iss-current', 'iss', 'International Space Station']);
  assert.ok(Math.abs(marker.lon - 170) < 1e-6);
  assert.equal(marker.orbitWaypoints, null, 'a copy of the map shows one moment');
  const [path] = scene.paths;
  assert.equal(path.id, 'iss-recent-orbit');
  assert.deepEqual(path.points.map((p) => Math.round(p.lon)), [110, 150, 170]);
  assert.deepEqual(scene.dataSources.map(({ id }) => id), ['wheretheiss']);
});

test('issItems keeps what the author chose, but no old place, date or orbit', () => {
  const recorded = normalizeScene({
    markers: [{
      id: 'iss-current', lat: 9, lon: 9, name: { en: 'International Space Station', de: 'Raumstation' }, color: '#123456', calloutMode: 'hover', visible: false,
      description: { en: 'Old', de: 'Alt' }, orbitWaypoints: [{}, {}], fetchedAtMs: 1, timestamp: '2025-01-01T00:00:00Z', callout: 'Time: 2025-01-01', calloutLabel: { en: 'ISS on 1 Jan 2025' },
    }],
    paths: [{ id: 'iss-recent-orbit', points: [{ lat: 9, lon: 9 }, { lat: 9, lon: 10 }], color: '#654321' }],
    dataSources: [{ id: 'station', name: 'ISS', shortName: 'ISS', url: 'https://wheretheiss.at/' }],
  });
  const { markers: [marker], paths: [path], dataSources } = issItems(recorded, TRACK, T0);
  assert.deepEqual([marker.name.de, marker.color, marker.calloutMode, marker.visible], ['Raumstation', '#123456', 'hover', false]);
  assert.deepEqual(marker.description, { en: 'Position on 16 Dec 2026, 10:42 UTC. Speed 27,600 km/h.' });
  assert.deepEqual([marker.lat, marker.category, marker.orbitWaypoints, marker.fetchedAtMs], [0, 'iss', null, null]);
  assert.deepEqual([marker.timestamp, marker.callout, marker.calloutLabel], ['2026-12-16T10:42:00.000Z', '', {}]);
  assert.equal(path.color, '#654321');
  assert.equal(path.points.length, 3);
  assert.deepEqual(dataSources.map(({ id }) => id), ['station'], 'the same source under another id');
  assert.deepEqual([marker.sourceId, path.sourceId], ['station', 'station']);
});

test('a recorded station without a name gets the name of the station', () => {
  const { markers: [marker] } = issItems(normalizeScene({ markers: [{ id: 'iss-current' }] }), TRACK, T0);
  assert.equal(normalizeScene({ markers: [marker] }).markers[0].name.en, 'International Space Station');
});

// --- When it asks ---

/**
 * A LiveIss on clocks, frames and a browser tab that the test moves. Timers have a clock of
 * their own: it stands still while the computer sleeps, the time of day doesn't.
 */
function setUp() {
  const service = issService();
  const page = new EventTarget();
  page.hidden = false;
  const listeners = new Set();
  const { addEventListener, removeEventListener } = page;
  page.addEventListener = (type, fn) => { listeners.add(fn); addEventListener.call(page, type, fn); };
  page.removeEventListener = (type, fn) => { listeners.delete(fn); removeEventListener.call(page, type, fn); };
  let now = T0;
  let awakeMs = 0;
  const timers = new Map();
  const frames = new Map();
  let id = 0;
  const records = [];
  const moves = [];
  const live = new LiveIss({
    record: (track, timeMs) => records.push(timeMs),
    move: (places) => moves.push(places.get('iss-current')),
    fetchImpl: service.fetch,
    now: () => now,
    setTimer: (fn, wait) => { timers.set(++id, { fn, at: awakeMs + wait }); return id; },
    clearTimer: (timer) => timers.delete(timer),
    requestFrame: (fn) => { frames.set(++id, fn); return id; },
    cancelFrame: (frame) => frames.delete(frame),
    page,
  });
  return {
    live, service, records, moves, timers, frames, listeners, page,
    frame() {
      const due = [...frames.values()];
      frames.clear();
      due.forEach((fn) => fn());
    },
    async pass(ms, { asleep = false } = {}) {
      if (asleep) {
        now += ms;
        return;
      }
      const start = now - awakeMs;
      const end = awakeMs + ms;
      for (;;) {
        const next = [...timers].filter(([, timer]) => timer.at <= end).sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next) break;
        timers.delete(next[0]);
        awakeMs = Math.max(awakeMs, next[1].at);
        now = start + awakeMs;
        next[1].fn();
        await settle();
      }
      awakeMs = end;
      now = start + end;
    },
    async hide(hidden) {
      page.hidden = hidden;
      page.dispatchEvent(new Event('visibilitychange'));
      await this.pass(0);
    },
  };
}

test('asks at once for 45 minutes before and after now, and then every 5 minutes', async () => {
  const { live, service, pass, records } = setUp();
  live.start();
  assert.equal(service.requests.length, 0);
  await pass(0);
  const seconds = T0 / 1000;
  assert.deepEqual(service.requests[0].timestamps, [-45, -35, -25, -15, -5, 5, 15, 25, 35, 45].map((minutes) => seconds + minutes * 60));
  assert.deepEqual(records, [T0]);
  await pass(5 * MINUTE - 1);
  assert.equal(service.requests.length, 1);
  await pass(1);
  assert.equal(service.requests.length, 2);
  await pass(15 * MINUTE);
  assert.equal(service.requests.length, 5);
});

test('asks again a minute after a failure, and keeps the map until then', async () => {
  const { live, service, pass, records, moves } = setUp();
  service.down = true;
  live.start();
  await pass(0);
  assert.equal(service.requests.length, 1);
  assert.deepEqual([records, moves], [[], []]);
  await pass(MINUTE - 1);
  assert.equal(service.requests.length, 1);
  service.down = false;
  await pass(1);
  assert.equal(service.requests.length, 2);
  assert.equal(records.length, 1);
  await pass(4 * MINUTE);
  assert.equal(service.requests.length, 2, 'back to every 5 minutes');
});

test('counts an answer without usable positions as a failure', async () => {
  const onlyNow = [{ timestamp: T0 / 1000, latitude: 1, longitude: 2 }];
  const impossible = [-5, 5].map((minutes) => ({ timestamp: T0 / 1000 + minutes * 60, latitude: 91, longitude: 2 }));
  for (const answer of [null, {}, [], [null, { timestamp: 'x' }], onlyNow, impossible]) {
    const { live, service, pass, records, moves } = setUp();
    service.answer = answer;
    live.start();
    await pass(MINUTE);
    assert.deepEqual([records, moves, service.requests.length], [[], [], 2], JSON.stringify(answer));
  }
});

test('moves the station with every frame and writes it down once a second', async () => {
  const { live, pass, frame, records, moves, frames } = setUp();
  live.start();
  await pass(0);
  assert.equal(moves.length, 1);
  for (let i = 0; i < 10; i++) {
    await pass(250);
    frame();
  }
  assert.equal(moves.length, 11);
  assert.deepEqual(records, [T0, T0 + 1000, T0 + 2000]);
  assert.equal(frames.size, 1, 'one frame at a time');
  await pass(4 * MINUTE);
  frame();
  assert.ok(Math.abs(moves.at(-1).lon - lonAt(T0 + 4 * MINUTE + 2500)) < 1e-6, 'over the 180th meridian');
});

test('without an answer the station goes on for the known time and then stays', async () => {
  const { live, service, pass, frame, moves, frames } = setUp();
  live.start();
  await pass(0);
  service.down = true;
  await pass(44 * MINUTE);
  frame();
  const { length } = moves;
  assert.ok(Math.abs(moves.at(-1).lon - lonAt(T0 + 44 * MINUTE)) < 1e-6);
  await pass(2 * MINUTE);
  frame();
  assert.equal(moves.length, length);
  assert.equal(frames.size, 0);
  service.down = false;
  await pass(MINUTE);
  assert.equal(moves.length, length + 1, 'goes on with the next answer');
});

test('stop ends everything, also an answer on its way', async () => {
  const { live, service, pass, records, timers, frames, listeners } = setUp();
  live.start();
  const asked = pass(0);
  assert.equal(service.requests.length, 1);
  live.stop();
  assert.equal(service.requests[0].signal.aborted, true);
  await asked;
  assert.deepEqual([records.length, timers.size, frames.size, listeners.size], [0, 0, 0, 0]);
});

test('the positions run out while a request is under way: no second one, and stop ends it', async () => {
  const { live, service, pass, frame, records, timers, frames } = setUp();
  live.start();
  await pass(0);
  service.slow = true;
  await pass(5 * MINUTE);
  assert.equal(service.requests.length, 2);
  await pass(60 * MINUTE, { asleep: true });
  frame();
  await pass(0);
  assert.equal(service.requests.length, 2, 'the request under way is enough');
  records.length = 0;
  live.stop();
  for (const { respond } of service.requests.slice(1)) respond();
  await settle();
  assert.deepEqual([records.length, timers.size, frames.size], [0, 0, 0]);
});

test('an answer that comes only after a long sleep is out of date: asks again at once', async () => {
  const { live, service, pass, records, moves } = setUp();
  service.slow = true;
  live.start();
  await pass(0);
  await pass(60 * MINUTE, { asleep: true });
  service.slow = false;
  service.requests[0].respond();
  await settle();
  assert.deepEqual([records, moves], [[], []]);
  await pass(0);
  assert.equal(service.requests.length, 2);
  assert.deepEqual(records, [T0 + 60 * MINUTE]);
  await pass(5 * MINUTE - 1);
  assert.equal(service.requests.length, 2, 'then every 5 minutes again');
});

test('answers that are always out of date are asked for once a minute at most', async () => {
  const { live, service, pass } = setUp();
  live.start();
  // The last known position is a second after the question, and the answer takes two
  for (let i = 1; i <= 3; i++) {
    service.slow = true;
    await pass(0);
    assert.equal(service.requests.length, i);
    const asked = T0 / 1000 + (i - 1) * 60;
    service.answer = [-600, 1].map((seconds) => ({ timestamp: asked + seconds, latitude: 0, longitude: 0, altitude: 420, velocity: 1 }));
    await pass(2000);
    service.requests.at(-1).respond();
    await settle();
    await pass(MINUTE - 2001);
    assert.equal(service.requests.length, i);
    await pass(1);
  }
});

test('a request without an answer ends after 30 seconds and counts as a failure', async () => {
  const { live, service, pass, records, timers } = setUp();
  service.slow = true;
  live.start();
  await pass(30_000 - 1);
  assert.equal(service.requests[0].signal.aborted, false);
  await pass(1);
  assert.equal(service.requests[0].signal.aborted, true);
  service.slow = false;
  await pass(MINUTE - 1);
  assert.equal(service.requests.length, 1);
  await pass(1);
  assert.equal(service.requests.length, 2);
  assert.equal(records.length, 1);
  assert.equal(timers.size, 1, 'only the next request is planned');
});

test('a new start shows positions that are still fresh without asking again', async () => {
  const { live, service, pass, records } = setUp();
  live.start();
  await pass(2 * MINUTE);
  live.stop();
  live.start();
  assert.deepEqual(records, [T0, T0 + 2 * MINUTE]);
  await pass(3 * MINUTE - 1);
  assert.equal(service.requests.length, 1);
  await pass(1);
  assert.equal(service.requests.length, 2);
});

test('a hidden tab asks for nothing, and catches up when it is seen again', async () => {
  const page = setUp();
  const { live, service, pass, records, timers, frames } = page;
  page.page.hidden = true;
  live.start();
  await pass(10 * MINUTE);
  assert.deepEqual([service.requests.length, timers.size, frames.size], [0, 0, 0]);
  await page.hide(false);
  assert.equal(service.requests.length, 1);

  await page.hide(true);
  await pass(MINUTE);
  await page.hide(false);
  assert.equal(service.requests.length, 1, 'still fresh');
  assert.equal(records.at(-1), T0 + 11 * MINUTE, 'shown where it is now');

  await page.hide(true);
  await pass(60 * MINUTE);
  assert.equal(service.requests.length, 1);
  await page.hide(false);
  assert.equal(service.requests.length, 2);
  assert.equal(records.at(-1), T0 + 71 * MINUTE);
});
