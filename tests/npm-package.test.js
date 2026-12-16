// BUG53: files the built viewer loads at runtime must be part of the npm package
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PACKAGE_URL = 'https://cdn.example/globi-viewer@1.0.0/';
const BORDERS = 'assets/ne_110m_countries.geojson';

// Every `new URL('../…', import.meta.url)` in a file, as a URL seen from where that file is served
function assetUrls(file) {
  const source = readFileSync(`${ROOT}${file}`, 'utf8');
  return [...source.matchAll(/new URL\(\s*["'`](\.[^"'`]+)["'`]\s*,\s*import\.meta\.url\s*\)/g)]
    .map(([, path]) => new URL(path, PACKAGE_URL + file).href);
}

describe('npm package (BUG53)', () => {
  let packed;

  before(() => {
    execFileSync(process.execPath, ['tools/build.mjs'], { cwd: ROOT });
    const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32',
    });
    packed = new Set(JSON.parse(out)[0].files.map((f) => f.path));
  });

  for (const file of [
    'dist/globi.js',
    'dist/globi.min.js',
    'src/renderer/threeGlobeRenderer.js',
    'src/renderer/flatMapRenderer.js',
  ]) {
    it(`${file} finds the country borders inside the package`, () => {
      const urls = assetUrls(file);
      assert.ok(urls.includes(PACKAGE_URL + BORDERS), `asks for ${urls.join(', ') || 'nothing'}`);
      for (const url of urls) {
        assert.ok(url.startsWith(PACKAGE_URL), `${url} is outside the package`);
        assert.ok(packed.has(url.slice(PACKAGE_URL.length)), `${url} is not in the package`);
      }
    });
  }

  it('does not pack large textures or secrets', () => {
    for (const path of packed) {
      assert.doesNotMatch(path, /^assets\/(textures|screenshots)\/|(^|\/)\.env|\.db$/);
    }
  });
});
