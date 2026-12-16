// Names on the flat map keep colours that aren't given as hex, such as "red" or "rgb(...)".
import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, readableColor } from '../src/renderer/readableColor.js';

const KNOWN = { red: [255, 0, 0, 255], navy: [0, 0, 128, 255], 'rgb(0, 114, 178)': [0, 114, 178, 255], 'hsl(120 100% 25%)': [0, 128, 0, 255], 'rgba(0, 0, 255, 0.5)': [0, 0, 255, 128], transparent: [0, 0, 0, 0], '#000': [0, 0, 0, 255], '#fff': [255, 255, 255, 255] };

/** A page whose canvas knows some colours and, like a real one, ignores others. */
function withCanvas(t) {
  const { document } = globalThis;
  let created = 0;
  let fill = '#000';
  let pixel = [0, 0, 0, 0];
  const context = {
    get fillStyle() { return fill; },
    set fillStyle(value) { if (KNOWN[value]) fill = value; },
    clearRect() { pixel = [0, 0, 0, 0]; },
    fillRect() { if (KNOWN[fill][3]) pixel = KNOWN[fill]; },
    getImageData: () => ({ data: pixel }),
  };
  globalThis.document = { createElement: () => { created += 1; return { getContext: () => context }; } };
  t.after(() => { globalThis.document = document; });
  return () => created;
}

test('without a canvas, other colours become black or white', () => {
  assert.equal(readableColor('red', '#0a0e1a'), '#ffffff');
  assert.equal(readableColor('rgb(0, 114, 178)', '#ffffff'), '#000000');
});

test('colours by name, rgb() and hsl() stay, and change only as much as needed', (t) => {
  const created = withCanvas(t);
  assert.equal(readableColor('navy', '#ffffff'), '#000080');
  assert.equal(readableColor('rgb(0, 114, 178)', '#ffffff'), '#0072b2');
  assert.equal(readableColor('hsl(120 100% 25%)', '#ffffff'), '#008000');
  assert.equal(readableColor('rgba(0, 0, 255, 0.5)', '#ffffff'), '#0000ff', 'the text is never see-through');
  const red = readableColor('red', '#ffffff');
  assert.ok(/^#[ef][0-9a-f]0000$/.test(red) && contrast(red, '#ffffff') >= 4.5, red);
  assert.equal(created(), 1, 'one canvas for all');
});

test('what is no colour, or can not be seen, becomes black or white', (t) => {
  withCanvas(t);
  for (const color of ['', 'no colour', 'transparent', '#12']) assert.equal(readableColor(color, '#ffffff'), '#000000', color);
});
