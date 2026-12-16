// Labels that wait for the pointer ("hover") or a click ("click"), on the real globe
// and the real flat map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';

const { window } = globalThis;
const PROJECTIONS = ['globe', 'equirectangular'];
const CENTER = [400, 300];

const marker = (id, lat, lon, more) => ({ id, name: { en: id }, lat, lon, ...more });
const HOVER = marker('Hover', 0, 0, { calloutMode: 'hover', category: 'a' });
const HOVER_2 = marker('Hover2', 20, 20, { calloutMode: 'hover', category: 'a' });
const CLICK = marker('Click', 0, 30, { calloutMode: 'click', category: 'b' });
const CLICK_2 = marker('Click2', 0, -30, { calloutMode: 'click', category: 'b' });
const ALWAYS = marker('Always', -30, 0, { calloutMode: 'always', category: 'a' });
const NONE = marker('None', 30, 0, { calloutMode: 'none', category: 'a' });
const FILTERS = [{ id: 'f', label: 'Show', options: [{ value: 'a', label: 'A', categories: ['a'] }, { value: 'b', label: 'B', categories: ['b'] }] }];

function open(t, projection, { markers = [HOVER, HOVER_2, CLICK, CLICK_2, ALWAYS, NONE], ...scene } = {}) {
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  viewer.setScene({ version: 1, planet: { id: 'earth', rotationSpeed: 0 }, projection, filters: FILTERS, markers, ...scene });
  const stage = viewer.shadowRoot.querySelector('.stage');
  const draw = () => { runFrame(); runFrame(); };
  viewer.flyTo({ lat: 0, lon: 0 }, { zoom: 1 });
  draw();

  // On the flat map a label stands 16 px above its marker; "Always" is 30 degrees south
  const perDegree = (Number.parseFloat(label(viewer, 'Always')?.style.top) + 16 - CENTER[1]) / 30;

  const send = (type, [clientX, clientY], { button = 0, ...more } = {}, target = stage) => {
    const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY, button });
    target.dispatchEvent(Object.assign(event, { pointerId: 1, pointerType: 'mouse', ...more }));
  };
  const at = ({ lat, lon }) => {
    if (projection === 'globe') {
      const { clientX, clientY } = viewer.projectPointToClient({ lat, lon });
      return [clientX, clientY];
    }
    const { centerLat, centerLon } = viewer.getCameraState();
    return [CENTER[0] + (lon - centerLon) * perDegree, CENTER[1] - (lat - centerLat) * perDegree];
  };
  const press = (place, more, target) => {
    send('pointerdown', place, more, target);
    send('pointerup', place, more);
    draw();
  };
  return {
    viewer,
    draw,
    at,
    send,
    moveTo: (place) => { send('mousemove', place); draw(); },
    click: (place, more) => press(place, more),
    tap: (place, pointerType = 'touch') => press(place, { pointerType }),
    // Labels and group buttons
    clickLabel: (text, place = [5, 5]) => {
      press(place, {}, label(viewer, text));
      label(viewer, text)?.click();
      draw();
    },
    leave: () => { stage.dispatchEvent(new window.MouseEvent('mouseleave')); draw(); },
    shown: () => texts(viewer).filter(isSeen).map((div) => div.textContent).sort(),
  };
}

const texts = (viewer) => [...viewer.shadowRoot.querySelectorAll('.stage div')].filter((div) => div.children.length === 0 && div.textContent);
const label = (viewer, id) => texts(viewer).find((div) => div.textContent === id);
const isSeen = ({ style }) => style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
const SEA = [400, 120]; // on the planet, far from every marker

for (const projection of PROJECTIONS) {
  const name = (text) => `${text} (${projection})`;

  // BUG96 (globe) and BUG96b (flat map)
  test(name('a hover label shows while the pointer is on its marker'), (t) => {
    const { shown, moveTo, leave, at } = open(t, projection);
    assert.deepEqual(shown(), ['Always']);
    moveTo(at(HOVER));
    assert.deepEqual(shown(), ['Always', 'Hover']);
    moveTo(at(HOVER_2));
    assert.deepEqual(shown(), ['Always', 'Hover2']);
    moveTo(at(CLICK));
    assert.deepEqual(shown(), ['Always']);
    moveTo(at(HOVER));
    moveTo(at(NONE));
    assert.deepEqual(shown(), ['Always']);
    moveTo(at(HOVER));
    leave();
    assert.deepEqual(shown(), ['Always']);
  });

  test(name('pointing next to a small marker is enough'), (t) => {
    const { shown, moveTo, at } = open(t, projection);
    const [x, y] = at(HOVER);
    moveTo([x + 9, y]);
    assert.deepEqual(shown(), ['Always', 'Hover']);
    moveTo([x + 20, y]);
    assert.deepEqual(shown(), ['Always']);
  });

  // BUG96 and BUG96b
  test(name('a click label stays until another marker or an empty place is clicked'), (t) => {
    const { shown, click, moveTo, at } = open(t, projection);
    click(at(CLICK));
    moveTo(SEA);
    assert.deepEqual(shown(), ['Always', 'Click']);
    click(at(CLICK));
    assert.deepEqual(shown(), ['Always', 'Click'], 'a second click changes nothing');
    click(at(CLICK_2));
    assert.deepEqual(shown(), ['Always', 'Click2']);
    click(at(ALWAYS));
    assert.deepEqual(shown(), ['Always']);
    click(at(CLICK));
    click(SEA);
    assert.deepEqual(shown(), ['Always']);
  });

  test(name('turning the map neither opens nor closes a label'), (t) => {
    const { viewer, shown, click, send, draw, at } = open(t, projection);
    const drag = (from) => {
      send('pointerdown', from);
      send('pointermove', [from[0] + 15, from[1]]);
      send('pointerup', [from[0] + 15, from[1]]);
      draw();
    };
    drag(at(CLICK));
    assert.deepEqual(shown(), ['Always']);
    click(at(CLICK));
    const { centerLon } = viewer.getCameraState();
    drag(SEA);
    assert.notEqual(viewer.getCameraState().centerLon, centerLon);
    assert.deepEqual(shown(), ['Always', 'Click']);
  });

  test(name('a touch that the browser takes over opens nothing'), (t) => {
    const { shown, send, draw, at } = open(t, projection);
    send('pointerdown', at(CLICK), { pointerType: 'touch' });
    send('pointercancel', at(CLICK), { pointerType: 'touch' });
    draw();
    assert.deepEqual(shown(), ['Always']);
  });

  test(name('with a finger, a tap opens hover labels like click labels'), (t) => {
    const { shown, tap, click, at } = open(t, projection);
    tap(at(HOVER));
    assert.deepEqual(shown(), ['Always', 'Hover']);
    tap(at(CLICK));
    assert.deepEqual(shown(), ['Always', 'Click']);
    tap(at(HOVER));
    tap(SEA);
    assert.deepEqual(shown(), ['Always']);
    click(at(HOVER));
    assert.deepEqual(shown(), ['Always'], 'with a mouse it only shows while pointing');
  });

  test(name('a pen opens hover labels as a finger does, and the right button opens nothing'), (t) => {
    const { shown, tap, click, at } = open(t, projection);
    tap(at(HOVER), 'pen');
    assert.deepEqual(shown(), ['Always', 'Hover']);
    tap(SEA, 'pen');
    assert.deepEqual(shown(), ['Always']);
    click(at(CLICK), { button: 2 });
    assert.deepEqual(shown(), ['Always']);
    click(at(CLICK));
    click(SEA, { button: 2 });
    assert.deepEqual(shown(), ['Always', 'Click'], 'nor does it close one');
  });

  test(name('filters and searches open no labels, and a hidden marker has none'), (t) => {
    const { viewer, shown, click, moveTo, at, draw } = open(t, projection);
    const $ = (selector) => viewer.shadowRoot.querySelector(selector);
    const choose = (value) => {
      $('.marker-filter').value = value;
      $('.marker-filter').dispatchEvent(new window.Event('change'));
      draw();
    };
    click(at(CLICK));
    choose('b');
    assert.ok(shown().includes('Click') && !shown().some((id) => /Hover|Click2/.test(id)), String(shown()));
    moveTo(at(HOVER));
    assert.ok(!shown().includes('Hover'), 'its marker is hidden');
    choose('a');
    assert.ok(!shown().includes('Click'), 'its marker is hidden now');
    moveTo(at(HOVER));
    assert.deepEqual(shown(), ['Always', 'Hover']);
    choose('all');
    assert.ok(!shown().some((id) => /Hover2|Click2/.test(id)), String(shown()));

    moveTo(SEA);
    click(SEA);
    viewer.flyTo({ lat: 0, lon: 0 }, { zoom: 1 });
    $('.search-input').value = 'hover';
    $('.search-input').dispatchEvent(new window.Event('input'));
    draw();
    assert.ok(!shown().some((id) => /Hover|Click/.test(id)), String(shown()));
    click(at(CLICK));
    assert.ok(shown().includes('Click'));
    assert.equal(label(viewer, 'Click').style.opacity || '1', '1', 'not faded, as somebody asked for it');
  });

  test(name('an open label stays when the map is drawn again'), (t) => {
    const { viewer, shown, click, at, draw } = open(t, projection);
    click(at(CLICK));
    viewer.flyTo({ lat: 0, lon: 0 }, { zoom: 1.8 });
    draw();
    assert.deepEqual(shown(), ['Always', 'Click'], 'after a zoom');
    viewer.setScene({ ...viewer.exportScene(), theme: 'grayscale' });
    draw();
    assert.deepEqual(shown(), ['Always', 'Click'], 'after a change');
  });

  test(name('an open label stays when the viewer changes between globe and flat map'), (t) => {
    const { viewer, click, at, draw } = open(t, projection);
    click(at(CLICK));
    const other = PROJECTIONS.find((item) => item !== projection);
    viewer.setProjection(other);
    draw();
    const isOnGlobe = (div) => div.classList.contains('globe-callout-label');
    const seen = texts(viewer).filter((div) => isOnGlobe(div) === (other === 'globe') && isSeen(div));
    assert.deepEqual(seen.map((div) => div.textContent).sort(), ['Always', 'Click']);
  });
}

test('on the globe, only markers on the near side react', (t) => {
  const { shown, moveTo, click, viewer, draw } = open(t, 'globe', {
    markers: [marker('Behind', 0, 180, { calloutMode: 'hover' }), marker('Behind2', 1, 179, { calloutMode: 'click' }), marker('Edge', 0, 80, { calloutMode: 'click' })],
  });
  moveTo(CENTER);
  click(CENTER);
  assert.deepEqual(shown(), []);
  const { clientX, clientY } = viewer.projectPointToClient({ lat: 0, lon: 80 });
  click([clientX, clientY]);
  assert.deepEqual(shown(), [], 'just behind the horizon');
  viewer.flyTo({ lat: 0, lon: 60 }, {});
  draw();
  const now = viewer.projectPointToClient({ lat: 0, lon: 80 });
  click([now.clientX, now.clientY]);
  assert.deepEqual(shown(), ['Edge']);
  viewer.flyTo({ lat: 0, lon: -100 }, {});
  draw();
  assert.deepEqual(shown(), [], 'the label goes behind the planet with its marker');
});

test('on the globe, markers in a group have their labels too', (t) => {
  for (const count of [2, 5]) {
    const markers = Array.from({ length: count }, (_, i) => marker(`M${i}`, 0, i * 0.5, { calloutMode: i % 2 ? 'click' : 'hover' }));
    const { shown, moveTo, click, at, viewer } = open(t, 'globe', { markers });
    const group = shown();
    assert.deepEqual(group, count > 3 ? ['5 markers'] : []);
    moveTo(at(markers[0]));
    assert.deepEqual(shown(), [...group, 'M0']);
    moveTo(SEA);
    click(at(markers[1]));
    assert.deepEqual(shown(), [...group, 'M1']);
    viewer.remove();
  }
});

test('on the globe, clicking an open label keeps it open', (t) => {
  const { shown, click, clickLabel, at } = open(t, 'globe');
  click(at(CLICK));
  clickLabel('Click');
  assert.deepEqual(shown(), ['Always', 'Click']);
  clickLabel('Always');
  assert.deepEqual(shown(), ['Always'], 'another marker');
});

test('on the globe, an open label stays while its group opens and closes', (t) => {
  const markers = Array.from({ length: 5 }, (_, i) => marker(`M${i}`, 0, i * 0.5, { calloutMode: 'click' }));
  const { shown, click, clickLabel, at, send, draw } = open(t, 'globe', { markers });
  click(at(markers[1]));
  assert.deepEqual(shown(), ['5 markers', 'M1']);
  clickLabel('5 markers', at(markers[4]));
  assert.deepEqual(shown(), ['M0', 'M1', 'M2', 'M3', 'M4'], 'the button is not a click on the marker behind it');
  send('pointerdown', SEA);
  draw();
  assert.deepEqual(shown(), ['5 markers', 'M1'], 'pressing the globe closes the group only');
  send('pointerup', SEA);
  draw();
  assert.deepEqual(shown(), ['5 markers']);
  click(at(markers[1]));
  click(at(markers[1]));
  assert.deepEqual(shown(), ['5 markers', 'M1']);
});

test('on the globe, labels that open under the pointer are not announced one by one', (t) => {
  const { viewer, click, moveTo, at } = open(t, 'globe');
  moveTo(at(HOVER));
  click(at(CLICK));
  const role = (id) => label(viewer, id).getAttribute('role');
  assert.deepEqual([role('Always'), role('Hover'), role('Click')], ['status', 'note', 'note']);
});

test('the flat map keeps waiting labels readable for screen readers', (t) => {
  const { viewer } = open(t, 'equirectangular');
  const { style } = label(viewer, 'Hover');
  assert.deepEqual([style.display, style.visibility, style.opacity], ['', '', '0']);
});
