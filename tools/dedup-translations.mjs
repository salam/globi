#!/usr/bin/env node
/**
 * dedup-translations.mjs
 *
 * Removes duplicate keys from each language dict inside the `const T = { ... };`
 * block in globi.world/app.js.
 *
 * For each language, keeps the order of first occurrence of each key but uses
 * the value from the LAST occurrence (last-wins, matching JS object semantics).
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const filePath = resolve(__dirname, '..', 'globi.world', 'app.js');

const src = readFileSync(filePath, 'utf-8');
const lines = src.split('\n');

// --- Locate the T object (line indices are 0-based) ---
const tStartIdx = lines.findIndex(l => /^const T = \{/.test(l));
if (tStartIdx === -1) { console.error('Could not find "const T = {"'); process.exit(1); }

// Find matching closing `};` by brace counting
let depth = 0;
let tEndIdx = -1;
for (let i = tStartIdx; i < lines.length; i++) {
  for (const ch of lines[i]) {
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { tEndIdx = i; break; } }
  }
  if (tEndIdx !== -1) break;
}
if (tEndIdx === -1) { console.error('Could not find closing of T object'); process.exit(1); }

// --- Identify language blocks inside T ---
// Each language block starts with `  xx: {` and ends with `  },`
const langBlockRe = /^  (\w{2}): \{$/;
const langEndRe = /^  \},?$/;

const langBlocks = []; // { lang, startIdx, endIdx }
for (let i = tStartIdx + 1; i <= tEndIdx; i++) {
  const m = lines[i].match(langBlockRe);
  if (m) {
    const lang = m[1];
    // find ending `  },`
    for (let j = i + 1; j <= tEndIdx; j++) {
      if (langEndRe.test(lines[j])) {
        langBlocks.push({ lang, startIdx: i, endIdx: j });
        i = j; // skip ahead
        break;
      }
    }
  }
}

console.log(`Found ${langBlocks.length} language block(s): ${langBlocks.map(b => b.lang).join(', ')}`);

// --- Dedup each block ---
// A translation line looks like:  `    'some.key': 'some value',`
// We parse key from each line, track first-occurrence order and last-occurrence value.
const keyLineRe = /^(\s+)'([^']+)':\s*/;

let totalDuplicates = 0;

const newLines = [...lines];
// Process in reverse order so index shifts don't affect earlier blocks
for (const block of [...langBlocks].reverse()) {
  const entryLines = lines.slice(block.startIdx + 1, block.endIdx);

  // Collect: order of first occurrence, value of last occurrence
  const firstIndex = new Map(); // key -> index in entryLines
  const lastLine = new Map();   // key -> full line text

  for (let i = 0; i < entryLines.length; i++) {
    const m = entryLines[i].match(keyLineRe);
    if (m) {
      const key = m[2];
      if (!firstIndex.has(key)) {
        firstIndex.set(key, i);
      }
      lastLine.set(key, entryLines[i]);
    }
  }

  // Build deduped list: iterate in first-occurrence order
  const seen = new Set();
  const dedupedEntries = [];
  for (let i = 0; i < entryLines.length; i++) {
    const m = entryLines[i].match(keyLineRe);
    if (m) {
      const key = m[2];
      if (seen.has(key)) continue; // skip duplicate
      seen.add(key);
      dedupedEntries.push(lastLine.get(key)); // use last-occurrence value
    } else {
      // Non-key line (blank lines, comments) — preserve
      dedupedEntries.push(entryLines[i]);
    }
  }

  const dupCount = entryLines.length - dedupedEntries.length;
  totalDuplicates += dupCount;
  console.log(`  ${block.lang}: ${entryLines.length} lines -> ${dedupedEntries.length} lines (${dupCount} duplicates removed)`);

  // Splice into newLines
  newLines.splice(block.startIdx + 1, block.endIdx - block.startIdx - 1, ...dedupedEntries);
}

console.log(`\nTotal duplicates removed: ${totalDuplicates}`);

writeFileSync(filePath, newLines.join('\n'), 'utf-8');
console.log(`Written cleaned file to ${filePath}`);
