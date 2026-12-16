import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { loadAllCapitalsExample, loadWireframeEarthExample } from '../src/examples/loaders.js';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');

async function offlineFetch(url) {
  throw new TypeError(`Failed to fetch ${url}`);
}

// BUG51: the country service the example relied on was shut down
test('BUG51: All Capitals loads without any external service', async () => {
  const scene = await loadAllCapitalsExample({ fetchImpl: offlineFetch });
  assert.ok(scene.markers.length >= 240, `only ${scene.markers.length} capitals`);
});

test('BUG51: Wireframe Earth loads without any external service', async () => {
  const scene = await loadWireframeEarthExample({ fetchImpl: offlineFetch });
  assert.ok(scene.markers.length >= 240);
});

test('BUG51: every capital has a unique id, a name and a valid position', async () => {
  const { markers } = await loadAllCapitalsExample({ fetchImpl: offlineFetch });
  assert.equal(new Set(markers.map((m) => m.id)).size, markers.length);
  for (const m of markers) {
    assert.match(m.id, /^cap-[a-z]{3}$/);
    assert.ok(m.name.en.length > 0, m.id);
    assert.ok(Math.abs(m.lat) <= 90 && Math.abs(m.lon) <= 180, m.id);
  }
});

test('BUG51: UN and NATO filters cover all current members', async () => {
  const { markers, filters } = await loadAllCapitalsExample({ fetchImpl: offlineFetch });
  const count = (value) => {
    const { categories } = filters[0].options.find((o) => o.value === value);
    return markers.filter((m) => categories.includes(m.category)).length;
  };
  assert.equal(count('un'), 193);
  assert.equal(count('nato'), 32);
});

test('BUG51: capitals are where they should be', async () => {
  const { markers } = await loadAllCapitalsExample({ fetchImpl: offlineFetch });
  const expected = {
    che: ['Bern', 46.95, 7.45], usa: ['Washington, D.C.', 38.9, -77.04], aus: ['Canberra', -35.29, 149.13],
    jpn: ['Tokyo', 35.69, 139.69], bra: ['Brasília', -15.79, -47.88], grd: ['St. George\'s', 12.05, -61.75],
  };
  for (const [code, [name, lat, lon]] of Object.entries(expected)) {
    const marker = markers.find((m) => m.id === `cap-${code}`);
    assert.equal(marker.name.en, name);
    assert.ok(Math.abs(marker.lat - lat) < 0.1 && Math.abs(marker.lon - lon) < 0.1, code);
  }
});

test('BUG51: All Capitals opens over West Africa as before', async () => {
  const { camera } = await loadAllCapitalsExample({ fetchImpl: offlineFetch });
  assert.deepEqual(camera, { lat: 6.13, lon: 1.22 });
});

// BUG52: the rule protecting the newsletter database also blocked the vessel data
const htaccess = read('globi.world/data/.htaccess');
const allowed = [...htaccess.matchAll(/<FilesMatch "([^"]+)">/g)].map((m) => new RegExp(m[1]));
const isPublic = (file) => allowed.length > 0 && allowed.every((rule) => rule.test(file));

test('BUG52: data files used by the examples exist and are public', () => {
  const files = [...read('src/examples/loaders.js').matchAll(/'\/data\/([^']+)'/g)].map((m) => m[1]);
  assert.ok(files.length >= 3);
  for (const file of files) {
    assert.ok(existsSync(new URL(`data/${file}`, ROOT)), `${file} is missing`);
    assert.ok(isPublic(file), `${file} is blocked`);
  }
});

test('BUG52: everything else in the data folder stays blocked', () => {
  assert.match(htaccess, /^\s*Require all denied$/m);
  assert.match(htaccess, /^\s*Deny from all$/m);
  for (const file of ['subscribers.db', 'subscribers.db-wal', 'subscribers.db-shm', 'subscribers.json', 'vessels.json.bak', 'vessels.db', '.htaccess']) {
    assert.ok(!isPublic(file), `${file} must not be public`);
  }
});
