import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(`../globi.world/${file}`, import.meta.url), 'utf8');
const html = read('index.html');
const appJs = read('app.js');

// app.js runs against the live DOM on import, so only its translation table is evaluated here
const tableSource = appJs.match(/^const T = (\{[\s\S]*?^\});/m)[1];
const T = new Function(`return ${tableSource}`)();

const LANGUAGES = ['en', 'de', 'fr', 'es', 'it', 'zh', 'ar'];
const SPONSOR_URL = 'https://github.com/sponsors/salam';
const usedKeys = [...new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
const htmlKeys = new Set([...html.matchAll(/data-i18n="([^"]+)"\s+data-i18n-html/g)].map((m) => m[1]));

test('homepage offers all seven languages', () => {
  assert.deepEqual(Object.keys(T).sort(), [...LANGUAGES].sort());
});

for (const lang of LANGUAGES) {
  test(`homepage text is fully translated: ${lang}`, () => {
    const missing = usedKeys.filter((key) => !T[lang][key]);
    assert.deepEqual(missing, []);
  });

  test(`homepage sponsor answer links to GitHub Sponsors: ${lang}`, () => {
    assert.ok(T[lang]['faq.a11'].includes(`href="${SPONSOR_URL}"`));
  });

  test(`only texts marked data-i18n-html contain links: ${lang}`, () => {
    const unmarked = Object.keys(T[lang]).filter((key) => T[lang][key].includes('<a ') && !htmlKeys.has(key));
    assert.deepEqual(unmarked, []);
  });
}

test('language switch keeps links in texts marked data-i18n-html', () => {
  assert.match(appJs, /hasAttribute\('data-i18n-html'\)[\s\S]{0,40}innerHTML = text/);
});

test('llms.txt mentions pricing and sponsoring', () => {
  const llms = read('llms.txt');
  assert.match(llms, /^## Pricing$/m);
  assert.ok(llms.includes(`- Sponsor: ${SPONSOR_URL}`));
});

test('install snippets fit on small screens', () => {
  const css = read('styles.css');
  assert.match(css, /\.hero-embed code \{ font-size: 11px; \}/);
  assert.match(css, /\.hero-install \{ flex-wrap: wrap;/);
});
