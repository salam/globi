// "Try the Editor" on the homepage opens Studio with the first globe on the page
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { connectStudioButton } from '../globi.world/studio-button.js';

const read = (file) => readFileSync(new URL(`../globi.world/${file}`, import.meta.url), 'utf8');
const { window } = new JSDOM(read('index.html'));
const button = window.document.getElementById('open-studio');

describe('homepage "Try the Editor" button', () => {
  it('is the main button and no longer a link to the playground', () => {
    assert.equal(button.tagName, 'BUTTON');
    assert.ok(button.matches('.hero-actions > .btn-primary'));
    assert.equal(button.textContent, 'Try the Editor');
    assert.equal(window.document.querySelector('.hero-actions a[href*="editor/"]'), null);
  });

  it('is wired to the first globe on the page', () => {
    assert.equal(window.document.querySelector('globi-viewer').id, 'viewer-hormuz');
    assert.match(read('app.js'), /connectStudioButton\(\s*document\.getElementById\('open-studio'\),\s*document\.getElementById\('viewer-hormuz'\)/);
  });

  it('shows the map first, then opens Studio once per click', async () => {
    const calls = [];
    let finish;
    const viewer = { openStudio: () => { calls.push('studio'); return new Promise((resolve) => { finish = resolve; }); } };
    connectStudioButton(button, viewer, () => calls.push('map'));

    button.click();
    button.click(); // impatient second click while Studio loads
    assert.deepEqual(calls, ['map', 'studio']);
    assert.equal(button.disabled, true);

    finish();
    await new Promise((resolve) => setTimeout(resolve));
    assert.equal(button.disabled, false);
    button.click();
    assert.equal(calls.length, 4);
  });
});
