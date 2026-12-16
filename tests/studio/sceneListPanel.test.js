// Opening and closing the scene list on the left side of Studio
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { SceneGraph } from '../../studio/components/sceneGraph.js';

const css = readFileSync(new URL('../../studio/styles.css', import.meta.url), 'utf8');
let window, dock, list;

beforeEach(() => {
  ({ window } = new JSDOM(`<style>${css}</style><div class="main">
    <div id="tool-strip" class="tool-strip"></div>
    <div id="scene-graph-dock" class="scene-graph-dock"></div></div>`));
  globalThis.document = window.document;
  dock = document.getElementById('scene-graph-dock');
  list = new SceneGraph(dock);
  list.render({ markers: [{ id: 'm1', name: { en: 'Berlin' } }] }, []);
});

const isOpen = () => dock.classList.contains('open');

// BUG90: the closed list lay on top of the tool buttons and caught their clicks
describe('closed scene list (BUG90)', () => {
  it('cannot be seen, clicked or reached with the keyboard', () => {
    assert.equal(window.getComputedStyle(dock).visibility, 'hidden');
    list.show();
    assert.equal(window.getComputedStyle(dock).visibility, 'visible');
    list.hide();
    assert.equal(window.getComputedStyle(dock).visibility, 'hidden');
  });

  it('slides out from behind the tool buttons, with their labels still below the menus', () => {
    const strip = window.getComputedStyle(document.getElementById('tool-strip'));
    assert.equal(strip.position, 'relative');
    assert.ok(Number(strip.zIndex) > 0 && Number(strip.zIndex) < 100, strip.zIndex);
  });
});

// BUG90b: pressing G a second time left the list open
describe('unpinning the scene list (BUG90b)', () => {
  it('closes the list', () => {
    list.setPinned(true);
    assert.ok(isOpen());
    list.setPinned(false);
    assert.ok(!isOpen());
  });

  it('keeps it open while the mouse is on it', () => {
    list.setPinned(true);
    list.setHovered(true);
    list.setPinned(false);
    assert.ok(isOpen());
  });

  // app.js calls setPinned() after every change, not only when the pin changes
  it('does not cut short the list shown after selecting an item', () => {
    list.autoShow(10_000);
    list.setPinned(false);
    assert.ok(isOpen());
    list.destroy();
  });
});
