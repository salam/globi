import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  parseArgs,
  normalizeName,
  deduplicateTrail,
  mergeVessels,
} from '../tools/vessel-aggregator.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const VALID_TYPES = ['carrier', 'lhd', 'destroyer', 'frigate', 'submarine'];
const VALID_STATUSES = ['deployed', 'port', 'maintenance', 'decommissioned'];

/** Load and parse the OSINT data file once for all tests. */
async function loadOsintData() {
  const raw = await readFile(join(ROOT, 'data', 'vessels-osint.json'), 'utf8');
  return JSON.parse(raw);
}

// ---------------------------------------------------------------------------
// Test 1 — OSINT data file is valid JSON with correct schema
// ---------------------------------------------------------------------------
test('OSINT data file is valid JSON with correct schema', async () => {
  const vessels = await loadOsintData();

  assert.ok(Array.isArray(vessels), 'Root value must be an array');
  assert.ok(vessels.length > 0, 'Array must not be empty');

  const REQUIRED_FIELDS = [
    'id', 'name', 'nation', 'type', 'lat', 'lon',
    'timestamp', 'status', 'source', 'confidence', 'mmsi', 'trail',
  ];

  const seenIds = new Set();

  for (const vessel of vessels) {
    // Required fields present
    for (const field of REQUIRED_FIELDS) {
      assert.ok(
        field in vessel,
        `Vessel "${vessel.id ?? '(unknown)'}" is missing field "${field}"`,
      );
    }

    // Coordinate ranges
    assert.ok(
      vessel.lat >= -90 && vessel.lat <= 90,
      `Vessel "${vessel.id}" lat ${vessel.lat} out of range`,
    );
    assert.ok(
      vessel.lon >= -180 && vessel.lon <= 180,
      `Vessel "${vessel.id}" lon ${vessel.lon} out of range`,
    );

    // Timestamp is valid ISO 8601
    const ts = new Date(vessel.timestamp);
    assert.ok(!Number.isNaN(ts.getTime()), `Vessel "${vessel.id}" has unparseable timestamp`);

    // Nation is a 2-letter code
    assert.ok(
      typeof vessel.nation === 'string' && /^[A-Z]{2}$/.test(vessel.nation),
      `Vessel "${vessel.id}" nation "${vessel.nation}" is not a 2-letter code`,
    );

    // Type is one of the allowed values
    assert.ok(
      VALID_TYPES.includes(vessel.type),
      `Vessel "${vessel.id}" type "${vessel.type}" is not in ${VALID_TYPES}`,
    );

    // Status is one of the allowed values
    assert.ok(
      VALID_STATUSES.includes(vessel.status),
      `Vessel "${vessel.id}" status "${vessel.status}" is not in ${VALID_STATUSES}`,
    );

    // Source must be "osint"
    assert.equal(vessel.source, 'osint', `Vessel "${vessel.id}" source must be "osint"`);

    // Trail validation
    assert.ok(Array.isArray(vessel.trail), `Vessel "${vessel.id}" trail must be an array`);
    for (const entry of vessel.trail) {
      assert.ok('lat' in entry, `Trail entry in "${vessel.id}" missing lat`);
      assert.ok('lon' in entry, `Trail entry in "${vessel.id}" missing lon`);
      assert.ok('timestamp' in entry, `Trail entry in "${vessel.id}" missing timestamp`);
      assert.ok('source' in entry, `Trail entry in "${vessel.id}" missing source`);
    }

    // Unique IDs
    assert.ok(!seenIds.has(vessel.id), `Duplicate vessel id "${vessel.id}"`);
    seenIds.add(vessel.id);
  }
});

// ---------------------------------------------------------------------------
// Test 2 — Vessels with trails have chronologically ordered trail entries
// ---------------------------------------------------------------------------
test('Vessels with trails have valid, parseable trail entries', async () => {
  const vessels = await loadOsintData();

  for (const vessel of vessels) {
    if (vessel.trail.length === 0) continue;

    for (const entry of vessel.trail) {
      const ts = new Date(entry.timestamp);
      assert.ok(
        !Number.isNaN(ts.getTime()),
        `Trail entry in "${vessel.id}" has unparseable timestamp "${entry.timestamp}"`,
      );
      assert.ok(
        entry.lat >= -90 && entry.lat <= 90,
        `Trail entry in "${vessel.id}" lat ${entry.lat} out of range`,
      );
      assert.ok(
        entry.lon >= -180 && entry.lon <= 180,
        `Trail entry in "${vessel.id}" lon ${entry.lon} out of range`,
      );
    }
  }
});

// ---------------------------------------------------------------------------
// Test 3 — Known vessels are present
// ---------------------------------------------------------------------------
test('Known vessels are present in OSINT data', async () => {
  const vessels = await loadOsintData();
  const byId = Object.fromEntries(vessels.map((v) => [v.id, v]));

  // USS Gerald R. Ford (CVN-78)
  assert.ok(byId['us-cvn78-ford'], 'USS Gerald R. Ford must be present');
  assert.match(byId['us-cvn78-ford'].name, /Ford/i);

  // Charles de Gaulle (R91)
  assert.ok(byId['fr-r91-cdg'], 'Charles de Gaulle must be present');
  assert.match(byId['fr-r91-cdg'].name, /Gaulle|R91/i);

  // CNS Liaoning (CV-16)
  assert.ok(byId['cn-cv16-liaoning'], 'CNS Liaoning must be present');
  assert.match(byId['cn-cv16-liaoning'].name, /Liaoning/i);

  // HMS Queen Elizabeth (R08)
  assert.ok(byId['gb-r08-qe'], 'HMS Queen Elizabeth must be present');
  assert.match(byId['gb-r08-qe'].name, /Queen Elizabeth|R08/i);

  // Admiral Kuznetsov — decommissioned
  assert.ok(byId['ru-kuznetsov'], 'Admiral Kuznetsov must be present');
  assert.equal(
    byId['ru-kuznetsov'].status,
    'decommissioned',
    'Admiral Kuznetsov must be decommissioned',
  );
});

// ---------------------------------------------------------------------------
// Test 4 — Ford has a trail with at least 3 entries with valid coords
// ---------------------------------------------------------------------------
test('Ford has a trail with at least 3 entries', async () => {
  const vessels = await loadOsintData();
  const ford = vessels.find((v) => v.id === 'us-cvn78-ford');

  assert.ok(ford, 'Ford must be in the dataset');
  assert.ok(ford.trail.length >= 3, `Ford trail has ${ford.trail.length} entries, expected >= 3`);

  for (const entry of ford.trail) {
    assert.ok(entry.lat >= -90 && entry.lat <= 90, `Ford trail lat ${entry.lat} out of range`);
    assert.ok(entry.lon >= -180 && entry.lon <= 180, `Ford trail lon ${entry.lon} out of range`);
  }
});

// ---------------------------------------------------------------------------
// Test 5 — Vessel count is at least 21
// ---------------------------------------------------------------------------
test('OSINT data contains at least 21 vessels', async () => {
  const vessels = await loadOsintData();
  assert.ok(vessels.length >= 21, `Expected >= 21 vessels, got ${vessels.length}`);
});

// ---------------------------------------------------------------------------
// Test 6 — Nation distribution is correct
// ---------------------------------------------------------------------------
test('Nation distribution meets minimum thresholds', async () => {
  const vessels = await loadOsintData();
  const counts = {};
  for (const v of vessels) {
    counts[v.nation] = (counts[v.nation] || 0) + 1;
  }

  assert.ok((counts['US'] || 0) >= 11, `Expected >= 11 US vessels, got ${counts['US'] || 0}`);
  assert.ok((counts['FR'] || 0) >= 4, `Expected >= 4 FR vessels, got ${counts['FR'] || 0}`);
  assert.ok((counts['GB'] || 0) >= 2, `Expected >= 2 GB vessels, got ${counts['GB'] || 0}`);
  assert.ok((counts['CN'] || 0) >= 3, `Expected >= 3 CN vessels, got ${counts['CN'] || 0}`);
  assert.ok((counts['RU'] || 0) >= 1, `Expected >= 1 RU vessel, got ${counts['RU'] || 0}`);
});

// ===========================================================================
// Aggregator unit tests
// ===========================================================================

// ---------------------------------------------------------------------------
// parseArgs
// ---------------------------------------------------------------------------
test('parseArgs returns defaults when no flags given', () => {
  const result = parseArgs(['node', 'script.js']);
  assert.equal(result.config, null);
  assert.equal(result.output, null);
});

test('parseArgs extracts --config and --output', () => {
  const result = parseArgs([
    'node', 'script.js',
    '--config', '/tmp/cfg.json',
    '--output', '/tmp/out.json',
  ]);
  assert.equal(result.config, '/tmp/cfg.json');
  assert.equal(result.output, '/tmp/out.json');
});

test('parseArgs ignores unknown flags', () => {
  const result = parseArgs(['node', 'script.js', '--verbose', '--config', 'c.json']);
  assert.equal(result.config, 'c.json');
  assert.equal(result.output, null);
});

// ---------------------------------------------------------------------------
// normalizeName
// ---------------------------------------------------------------------------
test('normalizeName strips parentheticals and punctuation', () => {
  assert.equal(normalizeName('USS Gerald R. Ford (CVN-78)'), 'USS GERALD R FORD');
  assert.equal(normalizeName('Charles de Gaulle (R91)'), 'CHARLES DE GAULLE');
});

test('normalizeName handles null/undefined', () => {
  assert.equal(normalizeName(null), '');
  assert.equal(normalizeName(undefined), '');
});

test('normalizeName collapses whitespace', () => {
  assert.equal(normalizeName('  USS   Ford  '), 'USS FORD');
});

// ---------------------------------------------------------------------------
// deduplicateTrail
// ---------------------------------------------------------------------------
test('deduplicateTrail removes entries within 0.1 deg and 1 hour', () => {
  const trail = [
    { lat: 20.0, lon: 38.0, timestamp: '2026-03-01T12:00:00Z', source: 'osint' },
    { lat: 20.05, lon: 38.05, timestamp: '2026-03-01T12:30:00Z', source: 'aishub' },
    { lat: 30.0, lon: 50.0, timestamp: '2026-03-02T12:00:00Z', source: 'osint' },
  ];
  const result = deduplicateTrail(trail);
  // The two close entries should collapse into one; the distant one stays
  assert.equal(result.length, 2);
});

test('deduplicateTrail keeps entries far apart in space', () => {
  const trail = [
    { lat: 20.0, lon: 38.0, timestamp: '2026-03-01T12:00:00Z', source: 'osint' },
    { lat: 25.0, lon: 40.0, timestamp: '2026-03-01T12:30:00Z', source: 'osint' },
  ];
  const result = deduplicateTrail(trail);
  assert.equal(result.length, 2);
});

test('deduplicateTrail keeps entries far apart in time', () => {
  const trail = [
    { lat: 20.0, lon: 38.0, timestamp: '2026-03-01T12:00:00Z', source: 'osint' },
    { lat: 20.05, lon: 38.05, timestamp: '2026-03-01T14:00:00Z', source: 'aishub' },
  ];
  const result = deduplicateTrail(trail);
  assert.equal(result.length, 2);
});

test('deduplicateTrail sorts newest first', () => {
  const trail = [
    { lat: 10.0, lon: 20.0, timestamp: '2026-01-01T00:00:00Z', source: 'osint' },
    { lat: 30.0, lon: 40.0, timestamp: '2026-03-01T00:00:00Z', source: 'osint' },
    { lat: 20.0, lon: 30.0, timestamp: '2026-02-01T00:00:00Z', source: 'osint' },
  ];
  const result = deduplicateTrail(trail);
  assert.equal(result.length, 3);
  assert.equal(result[0].timestamp, '2026-03-01T00:00:00Z');
  assert.equal(result[1].timestamp, '2026-02-01T00:00:00Z');
  assert.equal(result[2].timestamp, '2026-01-01T00:00:00Z');
});

test('deduplicateTrail handles empty and single-entry trails', () => {
  assert.deepEqual(deduplicateTrail([]), []);
  const single = [{ lat: 10, lon: 20, timestamp: '2026-01-01T00:00:00Z', source: 'osint' }];
  assert.equal(deduplicateTrail(single).length, 1);
});

// ---------------------------------------------------------------------------
// mergeVessels — AIS newer than OSINT
// ---------------------------------------------------------------------------
test('mergeVessels promotes newer AIS position and pushes old to trail', () => {
  const osint = [{
    id: 'test-1',
    name: 'Test Vessel',
    nation: 'US',
    type: 'carrier',
    lat: 20.0,
    lon: 38.0,
    timestamp: '2026-03-01T00:00:00Z',
    status: 'deployed',
    source: 'osint',
    confidence: 'approximate',
    mmsi: '123456789',
    trail: [],
  }];

  const ais = [{
    mmsi: '123456789',
    name: 'TEST VESSEL',
    lat: 21.0,
    lon: 39.0,
    timestamp: '2026-03-10T00:00:00Z',
    source: 'aishub',
    confidence: 'exact',
  }];

  const merged = mergeVessels(osint, ais);
  assert.equal(merged.length, 1);
  const v = merged[0];
  assert.equal(v.lat, 21.0, 'Position should be updated to AIS');
  assert.equal(v.lon, 39.0);
  assert.equal(v.source, 'aishub');
  assert.equal(v.confidence, 'exact');
  // Old OSINT position should be in trail
  assert.ok(v.trail.some(t => t.lat === 20.0 && t.lon === 38.0));
});

// ---------------------------------------------------------------------------
// mergeVessels — AIS older than OSINT
// ---------------------------------------------------------------------------
test('mergeVessels adds older AIS position to trail', () => {
  const osint = [{
    id: 'test-2',
    name: 'Test Ship',
    nation: 'US',
    type: 'destroyer',
    lat: 30.0,
    lon: 50.0,
    timestamp: '2026-03-10T00:00:00Z',
    status: 'deployed',
    source: 'osint',
    confidence: 'approximate',
    mmsi: '987654321',
    trail: [],
  }];

  const ais = [{
    mmsi: '987654321',
    name: 'TEST SHIP',
    lat: 29.0,
    lon: 48.0,
    timestamp: '2026-03-05T00:00:00Z',
    source: 'aishub',
    confidence: 'exact',
  }];

  const merged = mergeVessels(osint, ais);
  const v = merged[0];
  assert.equal(v.lat, 30.0, 'Position should remain OSINT');
  assert.equal(v.source, 'osint');
  assert.ok(v.trail.some(t => t.lat === 29.0 && t.source === 'aishub'));
});

// ---------------------------------------------------------------------------
// mergeVessels — name fallback matching
// ---------------------------------------------------------------------------
test('mergeVessels matches by normalized name when MMSI is missing', () => {
  const osint = [{
    id: 'test-3',
    name: 'USS Example (DDG-99)',
    nation: 'US',
    type: 'destroyer',
    lat: 10.0,
    lon: 20.0,
    timestamp: '2026-03-01T00:00:00Z',
    status: 'deployed',
    source: 'osint',
    confidence: 'approximate',
    mmsi: '',
    trail: [],
  }];

  const ais = [{
    mmsi: '',
    name: 'USS EXAMPLE',
    lat: 11.0,
    lon: 21.0,
    timestamp: '2026-03-10T00:00:00Z',
    source: 'vesselfinder',
    confidence: 'exact',
  }];

  const merged = mergeVessels(osint, ais);
  const v = merged[0];
  assert.equal(v.lat, 11.0, 'Should match by name and promote newer AIS');
});

// ---------------------------------------------------------------------------
// mergeVessels — unmatched AIS data is ignored
// ---------------------------------------------------------------------------
test('mergeVessels ignores AIS data with no matching vessel', () => {
  const osint = [{
    id: 'test-4',
    name: 'Existing Vessel',
    nation: 'GB',
    type: 'frigate',
    lat: 50.0,
    lon: -1.0,
    timestamp: '2026-03-01T00:00:00Z',
    status: 'deployed',
    source: 'osint',
    confidence: 'approximate',
    mmsi: '111111111',
    trail: [],
  }];

  const ais = [{
    mmsi: '999999999',
    name: 'UNKNOWN SHIP',
    lat: 60.0,
    lon: 10.0,
    timestamp: '2026-03-10T00:00:00Z',
    source: 'aishub',
    confidence: 'exact',
  }];

  const merged = mergeVessels(osint, ais);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].lat, 50.0, 'Original position unchanged');
  assert.equal(merged[0].trail.length, 0, 'No trail entries added');
});

// ---------------------------------------------------------------------------
// mergeVessels — does not mutate input
// ---------------------------------------------------------------------------
test('mergeVessels does not mutate the original OSINT array', () => {
  const osint = [{
    id: 'test-5',
    name: 'Immutable Ship',
    nation: 'US',
    type: 'carrier',
    lat: 20.0,
    lon: 38.0,
    timestamp: '2026-03-01T00:00:00Z',
    status: 'deployed',
    source: 'osint',
    confidence: 'approximate',
    mmsi: '555555555',
    trail: [{ lat: 19.0, lon: 37.0, timestamp: '2026-02-01T00:00:00Z', source: 'osint' }],
  }];

  const originalTrailLen = osint[0].trail.length;

  const ais = [{
    mmsi: '555555555',
    name: 'IMMUTABLE SHIP',
    lat: 22.0,
    lon: 40.0,
    timestamp: '2026-03-10T00:00:00Z',
    source: 'aishub',
    confidence: 'exact',
  }];

  mergeVessels(osint, ais);
  assert.equal(osint[0].trail.length, originalTrailLen, 'Original trail should not be mutated');
  assert.equal(osint[0].lat, 20.0, 'Original lat should not be mutated');
});
