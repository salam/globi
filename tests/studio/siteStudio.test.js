// BUG36e: the website build must contain Studio, or "Open Studio" ends on a missing page
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildStudio } from '../../tools/build-site-studio.mjs';

describe('Studio on the website (BUG36e)', () => {
  let out;
  before(async () => {
    out = mkdtempSync(join(tmpdir(), 'globi-site-'));
    await buildStudio(out);
  });
  after(() => rmSync(out, { recursive: true, force: true }));

  it('has every file the viewer and the Studio page load', () => {
    for (const file of ['studioOverlay.js', 'app.js', 'styles.css', 'index.html', '.htaccess']) {
      assert.ok(existsSync(join(out, 'studio', file)), file);
    }
  });

  it('needs nothing from node_modules or src', () => {
    for (const file of ['studioOverlay.js', 'app.js']) {
      const source = readFileSync(join(out, 'studio', file), 'utf8');
      assert.doesNotMatch(source, /^import\b|(?:from|import)\s*["'](?:\.\.?\/|three|earcut)/m, file);
    }
    assert.doesNotMatch(readFileSync(join(out, 'studio/index.html'), 'utf8'), /importmap|node_modules/);
  });

  it('is part of the website build', () => {
    const script = readFileSync(new URL('../../tools/build-site.mjs', import.meta.url), 'utf8');
    assert.match(script, /await buildStudio\(OUT\)/);
  });
});
