// BUG130: "Try the Editor" opened Studio too far out when the homepage's opening zoom started late
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { startIntro } from '../globi.world/intro.js';

const VIEW = { lat: 26.56, lon: 56.25 };
const skipped = { target: VIEW, options: { zoom: 2.7, durationMs: 0 } };
let now, moves, viewer, intro;

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  now = 0;
  mock.method(performance, 'now', () => now);
  moves = [];
  viewer = { flyTo: (target, options) => moves.push({ target, options }) };
  intro = startIntro(viewer, VIEW, { fromZoom: 0.8, toZoom: 2.7 });
});
afterEach(() => { mock.timers.reset(); mock.restoreAll(); });

describe('homepage intro', () => {
  it('shows the wide view, then zooms in', () => {
    mock.timers.tick(1000);
    assert.deepEqual(moves.map((m) => m.options), [{ zoom: 0.8, durationMs: 0 }, { zoom: 2.7, durationMs: 3000 }]);
  });

  it('can be skipped before it starts', () => {
    intro.skip();
    mock.timers.tick(5000);
    assert.deepEqual(moves.slice(1), [skipped]);
  });

  it('can be skipped while it runs, also when it started late (BUG130)', () => {
    now = 2500; // the page was busy, so the timer fires 1.5 s late
    mock.timers.tick(1000);
    now = 5000;
    intro.skip();
    assert.deepEqual(moves.at(-1), skipped);
  });

  it('leaves the view alone once it is over', () => {
    now = 1000;
    mock.timers.tick(1000);
    now = 4500;
    intro.skip();
    assert.equal(moves.length, 2);
  });
});
