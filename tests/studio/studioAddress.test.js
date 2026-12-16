// The page address says which globe is open in Studio: #!studio=<id of the globe>
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { clearStudioAddress, setStudioAddress, studioName, studioTarget } from '../../src/components/studioAddress.js';

let window;
beforeEach(() => {
  ({ window } = new JSDOM('<globi-viewer></globi-viewer><globi-viewer id="map é"></globi-viewer><globi-viewer></globi-viewer>', { url: 'http://localhost/page?lang=de#faq' }));
  globalThis.window = window;
  globalThis.document = window.document;
});

describe('Studio address', () => {
  it('names a globe by its id, or by its place on the page', () => {
    const names = [...window.document.querySelectorAll('globi-viewer')].map(studioName);
    assert.deepEqual(names, ['1', 'map é', '3']);
  });

  it('can be set, read and removed without adding to the browser history', () => {
    const entries = window.history.length;
    const before = setStudioAddress('map é');
    assert.equal(window.location.href, 'http://localhost/page?lang=de#!studio=map%20%C3%A9');
    assert.equal(studioTarget(), 'map é');
    clearStudioAddress(before);
    assert.equal(window.location.href, 'http://localhost/page?lang=de#faq', 'brings back the earlier hash');
    assert.equal(studioTarget(), null);
    assert.equal(window.history.length, entries);
  });

  it('keeps the data a router stored with the address', () => {
    window.history.replaceState({ key: 'r1' }, '');
    clearStudioAddress(setStudioAddress('1'));
    assert.deepEqual(window.history.state, { key: 'r1' });
  });

  it('leaves the routes of a website alone', () => {
    for (const route of ['#/maps/5', '#!/maps/5']) {
      window.history.replaceState(null, '', route);
      clearStudioAddress(setStudioAddress('1'));
      setStudioAddress('1');
      assert.equal(window.location.hash, route);
    }
  });

  it('removes the hash completely if there was none', () => {
    window.history.replaceState(null, '', '/page#!studio=1');
    clearStudioAddress(setStudioAddress('1'));
    assert.equal(window.location.href, 'http://localhost/page');
  });

  for (const hash of ['', '#faq', '#!studio', '#!studio=', '#!studio/draft/abc/key', '#!studio=%E0%A4%A']) {
    it(`names no globe: "${hash}"`, () => {
      window.history.replaceState(null, '', `/page${hash}`);
      assert.equal(studioTarget(), null);
    });
  }
});
