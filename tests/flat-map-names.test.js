// BUG101: names of markers on the flat map, readable on every theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mountViewer, runFrame } from './helpers/mountRealGlobe.js';
import { contrast, readableColor } from '../src/renderer/readableColor.js';

const MARKER = { id: 'm', name: { en: 'Name' }, lat: 0, lon: 0 };
const COLORS = ['#f5d547', '#d95f02', '#0072b2', '#000000', '#ffffff'];

function nameOf(t, { theme, marker = {}, ...scene }) {
  const viewer = mountViewer();
  t.after(() => viewer.remove());
  viewer.setScene({ version: 1, projection: 'equirectangular', planet: { id: 'earth' }, theme, markers: [{ ...MARKER, ...marker }], ...scene });
  viewer.flyTo({ lat: 0, lon: 0 }, {});
  runFrame();
  return [...viewer.shadowRoot.querySelectorAll('.stage div')].find((div) => div.textContent === 'Name' && !div.children.length).style;
}
const toHex = (rgb) => `#${rgb.match(/\d+/g).slice(0, 3).map((value) => Number(value).toString(16).padStart(2, '0')).join('')}`;

for (const [theme, background] of [['photo', '#0a0e1a'], ['wireframe-flat', '#ffffff'], ['wireframe-shaded', '#ffffff'], ['grayscale-shaded', '#ffffff'], ['grayscale-flat', '#ffffff']]) {
  test(`names stand out from their outline, which has the colour of the background (${theme})`, (t) => {
    for (const color of COLORS) {
      const style = nameOf(t, { theme, marker: { color } });
      assert.ok(style.textShadow.includes(background), style.textShadow);
      assert.ok(contrast(toHex(style.color), background) >= 4.5, `${color} became ${style.color}`);
    }
  });
}

test('the outline follows a tinted background', (t) => {
  const { textShadow } = nameOf(t, { theme: 'wireframe-flat', surfaceTint: '#00aa66' });
  assert.ok(!textShadow.includes('#ffffff') && /#[0-9a-f]{6}/.test(textShadow), textShadow);
});

test('a name stands above its marker, whatever its size', (t) => {
  // The marker is at 400/300; the name ends where its box ends
  for (const [marker, radius] of [[{}, 6], [{ visualType: 'image', assetUri: 'a.png', markerScale: 0.05 }, 40]]) {
    const { top, transform } = nameOf(t, { marker });
    assert.equal(transform, 'translate(-50%, -100%)');
    assert.equal(Number.parseFloat(top), 300 - radius - 1);
  }
});

test('readableColor changes a colour only as much as needed', () => {
  assert.equal(readableColor('#0072b2', '#ffffff'), '#0072b2');
  assert.equal(readableColor('#abc', '#000000'), '#aabbcc');
  const yellow = readableColor('#f5d547', '#ffffff');
  assert.ok(contrast(yellow, '#ffffff') >= 4.5 && contrast(yellow, '#ffffff') < 6, yellow);
  assert.equal(readableColor('tomato', '#ffffff'), '#000000', 'colours by name become neutral');
  assert.equal(readableColor('', '#0a0e1a'), '#ffffff');
});
