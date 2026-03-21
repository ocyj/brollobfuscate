/**
 * build.js — injects the encrypted URL envelope into template.html.
 *
 * Reads:
 *   src/template.html          — HTML shell with placeholder comment
 *   dist/url-envelope.json     — produced by cli.js
 *
 * Writes:
 *   dist/index.html            — ready-to-deploy static page
 *
 * Usage:
 *   node src/build.js [--template src/template.html] [--envelope dist/url-envelope.json] [--out dist/index.html]
 */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    template: { type: 'string', default: 'src/template.html' },
    envelope: { type: 'string', default: 'dist/url-envelope.json' },
    decrypt:  { type: 'string', default: 'src/decrypt.js' },
    out:      { type: 'string', default: 'dist/index.html' },
  },
});

const template    = await readFile(resolve(args.template), 'utf8');
const envelope    = await readFile(resolve(args.envelope), 'utf8');
const decryptCode = await readFile(resolve(args.decrypt),  'utf8');

const URL_PLACEHOLDER     = '/* BROB_URL_ENVELOPE */';
const SCRIPT_PLACEHOLDER  = '/* BROB_DECRYPT_SCRIPT */';

for (const p of [URL_PLACEHOLDER, SCRIPT_PLACEHOLDER]) {
  if (!template.includes(p)) {
    console.error(`Placeholder "${p}" not found in template.`);
    process.exit(1);
  }
}

const output = template
  .replace(URL_PLACEHOLDER, envelope)
  .replace(SCRIPT_PLACEHOLDER, decryptCode);

await writeFile(resolve(args.out), output);
console.log(`Built ${args.out}`);
