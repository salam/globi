import test from 'node:test';
import assert from 'node:assert/strict';

import { mountViewer } from './helpers/mountViewer.js';

// jsdom has no layout, so this only checks what the layout rests on. Measured in a real
// browser: at 390 px all controls lie inside, with the dates below them.
test('BUG91 – the controls go on in a second line when the viewer is narrow', () => {
  const { shadowRoot } = mountViewer();
  const css = shadowRoot.querySelector('style').textContent;
  const rule = (selector) => css.match(new RegExp(`\\n\\s*${selector} \\{([^}]*)\\}`))?.[1] ?? '';
  assert.match(rule('\\.controls'), /flex-wrap: wrap/);
  assert.match(rule('\\.toolbar'), /max-width: calc\(100% - 24px\)/);
  const toolbar = shadowRoot.querySelector('.toolbar');
  assert.deepEqual([...toolbar.children].map((el) => el.classList[0]), ['controls', 'time-filter'],
    'the dates move down with the controls');
});
