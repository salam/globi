import test from 'node:test';
import assert from 'node:assert/strict';

import { mountViewer } from './helpers/mountViewer.js';

// jsdom has no layout. Measured in a real browser: at 390 px, the search stays inside next
// to a filter name with 98 characters; without the rule, the row starts 204 px outside.
test('BUG91 – long names in the filter menu do not make the controls wider than the viewer', () => {
  const css = mountViewer().shadowRoot.querySelector('style').textContent;
  assert.match(css.match(/\n\s*\.controls \{([^}]*)\}/)[1], /max-width: 100%/);
});
