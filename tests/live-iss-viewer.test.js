// The viewer with a live map: real globe and flat map, only WebGL, the clock and the
// service are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';
import { MINUTE, T0, issService, lonAt, settle } from './helpers/issService.js';
import { normalizeScene } from '../src/scene/schema.js';
import { shownEntities } from '../src/scene/visibility.js';

const { window } = globalThis;

const CITY = { id: 'zrh', name: { en: 'Zurich' }, lat: 47, lon: 8, category: 'city' };
const SHIP = { id: 'ship', name: { en: 'Ship' }, lat: 0, lon: 100, category: 'ship' };
const RECORDED = { id: 'iss-current', name: { en: 'International Space Station' }, description: { en: 'Recorded' }, lat: 10, lon: 20, alt: 0.06, category: 'iss', color: '#f5d547' };
const ORBIT = { id: 'iss-recent-orbit', name: { en: 'Orbit' }, points: [{ lat: 0, lon: 0 }, { lat: 10, lon: 20 }] };
const FILTERS = [{ id: 'f', label: 'Show', options: [{ value: 'city', label: 'Cities', categories: ['city'] }, { value: 'ship', label: 'Ships', categories: ['ship'] }] }];
const MAP = { version: 1, live: 'iss', planet: { id: 'earth', rotationSpeed: 0 }, markers: [CITY, SHIP], paths: [], filters: FILTERS };
const RECORDED_MAP = { ...MAP, markers: [CITY, SHIP, RECORDED], paths: [ORBIT] };

function setUp(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 });
  const service = issService();
  const { fetch } = globalThis;
  globalThis.fetch = service.fetch;
  const viewer = mountViewer();
  t.after(() => {
    viewer.remove();
    globalThis.fetch = fetch;
  });
  const pass = async (ms) => {
    t.mock.timers.tick(ms);
    await settle();
    runFrame(); // moves the station
    runFrame(); // draws it there
  };
  const $ = (selector) => viewer.shadowRoot.querySelector(selector);
  const label = (id) => [...viewer.shadowRoot.querySelectorAll('.globe-callout-label')].find((div) => div.dataset.markerId === id);
  const station = () => viewer.exportScene().markers.find(({ id }) => id === 'iss-current');
  return { viewer, service, pass, $, label, station };
}

const choose = (select, value) => {
  select.value = value;
  select.dispatchEvent(new window.Event('change'));
};

test('a live map gets station, orbit and source, and keeps everything else', async (t) => {
  const { viewer, pass, $, station } = setUp(t);
  viewer.setScene({ ...MAP, viewerUi: { showLegendButton: true } });
  $('.legend-toggle').click();
  viewer.flyTo({ lat: 12, lon: 34 }, { zoom: 1.5 });
  const camera = viewer.getCameraState();
  choose($('.marker-filter'), 'city');
  const before = viewer.exportScene();
  const events = [];
  viewer.addEventListener('sceneChange', () => events.push('sceneChange'));
  viewer.addEventListener('sceneEdit', () => events.push('sceneEdit'));
  await pass(0);

  const scene = viewer.exportScene();
  assert.equal(station().lon, 170);
  assert.match(station().description.en, /^Position on 16 Dec 2026, 10:42 UTC\./);
  assert.deepEqual(scene.markers.slice(0, 2), before.markers);
  assert.deepEqual(scene.markers.length, 3);
  assert.deepEqual(scene.paths.map(({ id }) => id), ['iss-recent-orbit']);
  assert.deepEqual(scene.dataSources.map(({ id }) => id), ['wheretheiss']);
  for (const key of ['live', 'projection', 'theme', 'filters', 'viewerUi', 'regions', 'arcs']) assert.deepEqual(scene[key], before[key], key);
  assert.deepEqual(events, [], 'nobody edited the map');

  assert.deepEqual(viewer.getCameraState(), camera);
  assert.equal($('.marker-filter').value, 'city');
  assert.ok($('.legend').classList.contains('visible'));
  assert.deepEqual([...$('.legend').querySelectorAll('.legend-item')].map((row) => [row.textContent, row.style.opacity]), [
    ['Zurich', '1'], ['Ship', '0.2'], ['International Space Station', '1'],
  ]);

  await pass(5 * MINUTE);
  assert.deepEqual(viewer.exportScene().markers.length, 3);
  assert.deepEqual(viewer.exportScene().dataSources.length, 1);
});

test('the chosen filter still hides its markers on the globe after an update', async (t) => {
  const { viewer, pass, $, label } = setUp(t);
  for (const map of [MAP, RECORDED_MAP]) {
    viewer.setScene(map);
    viewer.flyTo({ lat: 20, lon: 54 });
    choose($('.marker-filter'), 'city');
    await pass(0);
    assert.equal(label('ship').style.opacity, '0.2');
    assert.equal(label('zrh').style.opacity, '1');
    await pass(5 * MINUTE);
    assert.equal(label('ship').style.opacity, '0.2');
  }
});

const DATED_MAP = {
  ...MAP,
  timeRange: { min: '2026-01-01T00:00:00Z', max: '2026-12-31T00:00:00Z' },
  markers: [{ ...CITY, timestamp: '2026-02-01T00:00:00Z' }, { ...SHIP, timestamp: '2026-08-01T00:00:00Z' }],
};
const opacities = ($) => [...$('.legend').querySelectorAll('.legend-item')].slice(0, 2).map((row) => row.style.opacity);

test('a chosen category stays on a map with dates and times', async (t) => {
  const { viewer, pass, $, label } = setUp(t);
  viewer.setScene(DATED_MAP);
  viewer.flyTo({ lat: 20, lon: 50 }, { zoom: 1 });
  choose($('.marker-filter'), 'city');
  await pass(0);
  assert.equal(viewer.exportScene().markers.length, 3);
  assert.deepEqual(opacities($), ['1', '0.2']);
  assert.deepEqual([label('zrh').style.opacity, label('ship').style.opacity], ['1', '0.2']);
});

test('the filter used last stays when the station arrives', async (t) => {
  const { viewer, pass, $ } = setUp(t);
  const onlyLate = () => choose($('.time-from'), '2026-06-01');
  const onlyCities = () => choose($('.marker-filter'), 'city');
  for (const [steps, expected] of [[[onlyLate, onlyCities], ['1', '0.2']], [[onlyCities, onlyLate], ['0.2', '1']]]) {
    viewer.setScene(DATED_MAP);
    steps.forEach((step) => step());
    assert.deepEqual(opacities($), expected);
    await pass(0);
    assert.equal(viewer.exportScene().markers.length, 3);
    assert.deepEqual(opacities($), expected);
  }
  viewer.setScene(DATED_MAP);
  await pass(0);
  assert.deepEqual(opacities($), ['', ''], 'a new map starts without filters');
});

for (const projection of ['globe', 'equirectangular']) {
  test(`a station without a recorded position shows only when its position is known (${projection})`, async (t) => {
    const { viewer, pass, $, station, service } = setUp(t);
    service.down = true;
    const names = () => [...viewer.shadowRoot.querySelectorAll('.stage div')].map((div) => div.textContent);
    const legend = () => [...$('.legend').querySelectorAll('.legend-item')].map((row) => row.textContent);
    viewer.setScene({ ...MAP, projection, markers: [CITY, { id: 'iss-current', name: { en: 'ISS' }, category: 'iss', color: '#123456' }] });
    viewer.flyTo({ lat: 0, lon: 0 }, { zoom: 1 });
    await pass(0);
    assert.equal(names().includes('ISS'), false);
    assert.deepEqual(legend(), ['Zurich']);
    assert.equal('visible' in station(), false, 'nobody hid it');

    service.down = false;
    await pass(MINUTE);
    viewer.flyTo({ lat: 0, lon: 170 }, { zoom: 1 });
    await pass(0);
    assert.equal(names().includes('ISS'), true);
    assert.deepEqual(legend(), ['Zurich', 'ISS']);
    assert.equal(station().color, '#123456');
  });
}

for (const projection of ['globe', 'equirectangular']) {
  test(`a label with the date of the recorded position goes once the station is live (${projection})`, async (t) => {
    const { viewer, pass, service, station } = setUp(t);
    const DATED = 'ISS on 16 Dec 2026, 10:48 UTC';
    const labels = () => [...viewer.shadowRoot.querySelectorAll('.stage div')]
      .filter((div) => !div.children.length && /ISS|Station/.test(div.textContent) && div.style.display !== 'none');
    const texts = () => labels().map((div) => div.textContent);
    service.down = true;
    viewer.setScene({ ...RECORDED_MAP, projection, markers: [CITY, SHIP, { ...RECORDED, lat: 0, lon: 170, calloutLabel: { en: DATED, de: 'ISS am 16. Dez. 2026' } }] });
    viewer.flyTo({ lat: 0, lon: 160 }, { zoom: 1 });
    await pass(0);
    assert.deepEqual(texts(), [DATED], 'while the service can not be reached');

    service.down = false;
    await pass(MINUTE);
    assert.deepEqual(texts(), ['International Space Station']);
    assert.ok(!JSON.stringify(station()).includes('Dez'), 'nor in a copy of the map');
    const [div] = labels();
    await pass(1000);
    if (projection === 'globe') assert.equal(labels()[0], div, 'the map is drawn again only once');
  });
}

test('a station that the author hid stays hidden, and the map is not drawn again for it', async (t) => {
  const { viewer, pass, label } = setUp(t);
  viewer.setScene({ ...MAP, markers: [CITY, { ...RECORDED, visible: false }], paths: [ORBIT] });
  viewer.flyTo({ lat: 47, lon: 8 }, { zoom: 1 });
  await pass(0);
  const div = label('zrh');
  assert.ok(div);
  await pass(MINUTE);
  assert.equal(label('zrh'), div);
  assert.equal(label('iss-current'), undefined);
});

test('the page does not scroll when the station arrives', async (t) => {
  const { viewer, pass, $ } = setUp(t);
  const { scrollIntoView } = window.HTMLElement.prototype;
  let scrolled = 0;
  window.HTMLElement.prototype.scrollIntoView = () => { scrolled += 1; };
  t.after(() => { window.HTMLElement.prototype.scrollIntoView = scrollIntoView; });
  viewer.setScene(MAP);
  $('.legend-toggle').click();
  choose($('.marker-filter'), 'ship');
  assert.equal(scrolled, 1, 'only for the reader');
  await pass(0);
  assert.equal(viewer.exportScene().markers.length, 3);
  assert.equal(scrolled, 1);
});

test('a search stays, and does not move the globe when the station arrives', async (t) => {
  const { viewer, pass, $, label, service } = setUp(t);
  viewer.setScene(MAP);
  viewer.flyTo({ lat: 20, lon: 54 });
  $('.search-input').value = 'ship';
  $('.search-input').dispatchEvent(new window.Event('input'));
  service.down = true;
  await pass(200);
  runFrame(performance.now() + 5000); // the flight to the only match
  viewer.flyTo({ lat: 20, lon: 54 });
  const camera = viewer.getCameraState();
  service.down = false;
  await pass(MINUTE);
  assert.equal(viewer.exportScene().markers.length, 3);
  assert.equal(label('zrh').style.opacity, '0.2');
  assert.equal(label('ship').style.opacity, '1');
  assert.deepEqual(viewer.getCameraState(), camera);
});

// BUG96
test('a label opened by a click goes along with the station', async (t) => {
  const { viewer, pass, $, label } = setUp(t);
  viewer.setScene({ ...RECORDED_MAP, markers: [{ ...RECORDED, calloutMode: 'click' }] });
  await pass(0);
  viewer.flyTo({ lat: 0, lon: 170 }, { zoom: 1 });
  await pass(0);
  assert.equal(label('iss-current'), undefined, 'closed at first');
  const { lat, lon } = viewer.exportScene().markers[0];
  const { clientX, clientY } = viewer.projectPointToClient({ lat, lon, alt: RECORDED.alt });
  for (const type of ['pointerdown', 'pointerup']) {
    $('.stage').dispatchEvent(Object.assign(new window.MouseEvent(type, { clientX, clientY }), { pointerId: 1 }));
  }
  const transforms = new Set();
  for (let i = 0; i < 3; i++) {
    await pass(MINUTE);
    assert.equal(label('iss-current').style.display, '');
    transforms.add(label('iss-current').style.transform);
  }
  assert.equal(transforms.size, 3);
});

test('between requests the station moves on the globe, with its name', async (t) => {
  const { viewer, pass, label, station, service } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  assert.equal(station().description.en, 'Recorded');
  viewer.flyTo({ lat: 0, lon: 60 }, {});
  runFrame();
  const div = label('iss-current');
  viewer.flyTo({ lat: 0, lon: 178 }, {});
  await pass(0);
  const places = [];
  const transforms = [];
  for (let i = 0; i < 4; i++) {
    places.push(station().lon);
    transforms.push(div.style.transform);
    await pass(MINUTE);
  }
  assert.deepEqual(places.map(Math.round), [170, 174, 178, -178]);
  assert.equal(new Set(transforms).size, 4, 'the label moves');
  assert.equal(label('iss-current'), div, 'nothing is built again');
  assert.equal(service.requests.length, 1);
});

test('between requests the station moves on the flat map, with its name', async (t) => {
  const { viewer, pass, station } = setUp(t);
  viewer.setScene({ ...RECORDED_MAP, projection: 'equirectangular' });
  await pass(0);
  const name = () => [...viewer.shadowRoot.querySelectorAll('.stage div')].filter((div) => div.childElementCount === 0 && div.style.left && div.textContent.startsWith('International'));
  const first = parseFloat(name()[0].style.left);
  await pass(MINUTE);
  assert.equal(name().length, 1);
  assert.notEqual(parseFloat(name()[0].style.left), first);
  assert.equal(viewer.exportScene().projection, 'equirectangular');
  assert.equal(Math.round(station().lon), 174);
});

test('a switch between globe and flat map keeps the station up to date', async (t) => {
  const { viewer, pass, station } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  await pass(0);
  viewer.setProjection('equirectangular');
  await pass(MINUTE);
  assert.equal(viewer.exportScene().projection, 'equirectangular');
  viewer.setProjection('globe');
  viewer.setTheme('grayscale-flat');
  await pass(MINUTE);
  assert.deepEqual([viewer.exportScene().projection, viewer.exportScene().theme], ['globe', 'grayscale-flat']);
  assert.equal(Math.round(station().lon), 178);
});

test('the legend flies to where the station is now', async (t) => {
  const { viewer, pass, $ } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  await pass(0);
  await pass(MINUTE);
  const clicked = [];
  viewer.addEventListener('markerClick', (event) => clicked.push(event.detail));
  [...$('.legend').querySelectorAll('.legend-item')].at(-1).click();
  runFrame(performance.now() + 5000);
  assert.equal(Math.round(viewer.getCameraState().centerLon), 174);
  assert.match(clicked[0].description.en, /10:43 UTC/);
});

test('without a connection the recorded position stays', async (t) => {
  const errors = ['log', 'warn', 'error'].map((name) => t.mock.method(console, name, () => {}));
  const { viewer, pass, service } = setUp(t);
  service.down = true;
  viewer.setScene(RECORDED_MAP);
  const before = viewer.exportScene();
  await pass(0);
  await pass(MINUTE);
  assert.equal(service.requests.length, 2);
  assert.deepEqual(viewer.exportScene(), before);
  assert.deepEqual(errors.map((log) => log.mock.callCount()), [0, 0, 0]);
});

test('another map without live and a refused map', async (t) => {
  const { viewer, pass, service, station } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  await pass(0);
  assert.throws(() => viewer.setScene({ live: 'mir' }), /live must be "iss"/);
  await pass(MINUTE);
  assert.equal(Math.round(station().lon), 174, 'the live map is still there and goes on');
  viewer.setScene({ ...MAP, live: undefined });
  await pass(10 * MINUTE);
  assert.equal(station(), undefined);
  assert.equal(service.requests.length, 1);
});

test('a removed viewer asks for nothing; put back, it goes on with its map and view', async (t) => {
  const { viewer, pass, service, station } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  await pass(0);
  viewer.flyTo({ lat: 5, lon: 6 }, { zoom: 2 });
  const camera = viewer.getCameraState();
  viewer.remove();
  await pass(20 * MINUTE);
  assert.equal(service.requests.length, 1);
  document.body.append(viewer);
  await pass(0);
  assert.equal(service.requests.length, 2);
  assert.ok(Math.abs(station().lon - lonAt(T0 + 20 * MINUTE)) < 1e-6);
  assert.deepEqual(viewer.getCameraState(), camera);
  assert.equal(viewer.exportScene().markers.length, 3);
});

test('Studio gets a still map, and closing it starts the station again', async (t) => {
  globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.confirm = () => true;
  const { StudioOverlay } = await import('../studio/studioOverlay.js');
  const { viewer, pass, service, station } = setUp(t);
  viewer.setScene(RECORDED_MAP);
  await pass(0);
  const overlay = new StudioOverlay(viewer, { studioBase: new URL('../studio/', import.meta.url).href });
  await overlay.open();
  const still = station();
  await pass(10 * MINUTE);
  assert.deepEqual(station(), still);
  assert.equal(service.requests.length, 1);
  assert.equal(overlay.isDirty, false);
  assert.equal(viewer.exportScene().live, 'iss');

  overlay.close();
  await pass(0);
  assert.equal(service.requests.length, 2);
  assert.ok(Math.abs(station().lon - lonAt(T0 + 10 * MINUTE)) < 1e-6);
});

test('only a station waits for its position, not a path, an arc or a region with its id', () => {
  const id = 'iss-current';
  const scene = normalizeScene({
    markers: [{ id }],
    arcs: [{ id, start: { lat: 1, lon: 1 }, end: { lat: 2, lon: 2 } }],
    paths: [{ id, points: [{ lat: 1, lon: 1 }, { lat: 2, lon: 2 }] }],
    regions: [{ id, geojson: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }],
  });
  assert.deepEqual(['markers', 'arcs', 'paths', 'regions'].map((kind) => shownEntities(scene[kind]).length), [0, 1, 1, 1]);
});
