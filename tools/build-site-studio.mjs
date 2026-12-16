import { build } from 'esbuild';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const STUDIO = resolve(dirname(fileURLToPath(import.meta.url)), '../studio');

/** Strip the <script type="importmap">…</script> block from HTML. */
export function stripImportmap(html) {
  return html.replace(/<script\s+type="importmap"[\s\S]*?<\/script>\s*/i, '');
}

/** Builds <siteDir>/studio/, which viewers on the site load for "Open Studio". */
export async function buildStudio(siteDir) {
  const out = resolve(siteDir, 'studio');

  // Two separate files: the overlay imports app.js by its address at runtime
  await build({
    entryPoints: [resolve(STUDIO, 'studioOverlay.js'), resolve(STUDIO, 'app.js')],
    bundle: true,
    format: 'esm',
    target: ['es2022'],
    outdir: out,
    minify: true,
  });

  for (const file of ['styles.css', '.htaccess']) {
    cpSync(resolve(STUDIO, file), resolve(out, file));
  }
  const html = readFileSync(resolve(STUDIO, 'index.html'), 'utf8');
  writeFileSync(resolve(out, 'index.html'), stripImportmap(html));
}
