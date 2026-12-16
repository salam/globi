import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The page at /editor/ is called "Example Playground". Its address stays /editor/ so old links keep
// working, and the name must differ from the "Example Gallery" at /examples/.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const NAME = 'Example Playground';
const LINK = /<a\s+href="\.\.\/editor\/index\.html"[^>]*>([^<]*)<\/a>/g;

test('the playground page shows its name in the tab and the heading', () => {
  const html = read('editor/index.html');
  assert.match(html, new RegExp(`<title>[^<]*${NAME}</title>`));
  assert.match(html, new RegExp(`<h1>[^<]*${NAME}</h1>`));
});

test('the playground and the example gallery have different names', () => {
  const title = (html) => html.match(/<title>([^<]*)<\/title>/)[1];
  assert.notEqual(title(read('editor/index.html')), title(read('examples/index.html')));
});

const pages = readdirSync(new URL('../examples/', import.meta.url))
  .filter((file) => file.endsWith('.html'))
  .map((file) => `examples/${file}`);

for (const page of [...pages, 'globi.world/index.html']) {
  test(`links to the playground use its new name: ${page}`, () => {
    for (const [, label] of read(page).matchAll(LINK)) assert.match(label, /playground/i);
  });
}

test('homepage link texts use the new name in every language', () => {
  const table = read('globi.world/app.js').match(/^const T = (\{[\s\S]*?^\});/m)[1];
  const T = new Function(`return ${table}`)();
  const oldName = /edit(or|eur)|éditeur|编辑器|محرر/i;
  for (const [lang, texts] of Object.entries(T)) {
    // The main button is not checked: it opens Studio, which is the editor
    assert.doesNotMatch(texts['footer.editor'], oldName, lang);
  }
  assert.equal(T.en['footer.editor'], NAME);
});

test('llms.txt lists the playground under its new name and old address', () => {
  assert.ok(read('globi.world/llms.txt').includes(`- ${NAME}: https://globi.world/editor/`));
});
