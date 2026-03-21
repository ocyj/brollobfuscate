#!/usr/bin/env node
/**
 * cli.js — brollobfuscate authoring tool.
 *
 * Subcommands:
 *   encrypt-data  --password <pw> --data <file> [--out <dir>]
 *     Encrypts a JSON data file → dist/data.json
 *
 *   encrypt-url   --password <pw> --url <url> [--out <dir>]
 *     Encrypts a data endpoint URL → dist/url-envelope.json
 *
 *   encrypt-all   --password <pw> --url <url> --data <file> [--out <dir>]
 *     Both of the above in one step.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';
import { encrypt } from './crypto.js';

const [,, subcommand, ...argv] = process.argv;

const USAGE = `Usage:
  brollobfuscate encrypt-data --password <pw> --data <file> [--out <dir>]
  brollobfuscate encrypt-url  --password <pw> --url <url>   [--out <dir>]
  brollobfuscate encrypt-all  --password <pw> --url <url> --data <file> [--out <dir>]`;

if (!['encrypt-data', 'encrypt-url', 'encrypt-all'].includes(subcommand)) {
  console.error(USAGE);
  process.exit(1);
}

const { values: args } = parseArgs({
  args: argv,
  options: {
    password: { type: 'string', short: 'p' },
    url:      { type: 'string', short: 'u' },
    data:     { type: 'string', short: 'd' },
    out:      { type: 'string', short: 'o', default: 'dist' },
  },
});

if (!args.password) {
  console.error('--password is required.\n' + USAGE);
  process.exit(1);
}

if ((subcommand === 'encrypt-url' || subcommand === 'encrypt-all') && !args.url) {
  console.error('--url is required for ' + subcommand + '.\n' + USAGE);
  process.exit(1);
}

if ((subcommand === 'encrypt-data' || subcommand === 'encrypt-all') && !args.data) {
  console.error('--data is required for ' + subcommand + '.\n' + USAGE);
  process.exit(1);
}

const outDir = resolve(args.out);
await mkdir(outDir, { recursive: true });

if (subcommand === 'encrypt-url' || subcommand === 'encrypt-all') {
  const urlEnvelope = await encrypt(args.url, args.password);
  const outPath = join(outDir, 'url-envelope.json');
  await writeFile(outPath, JSON.stringify(urlEnvelope, null, 2));
  console.log(`[url] URL envelope written to ${outPath}`);
}

if (subcommand === 'encrypt-data' || subcommand === 'encrypt-all') {
  const rawData = await readFile(resolve(args.data), 'utf8');
  JSON.parse(rawData); // validate JSON before encrypting
  const dataEnvelope = await encrypt(rawData, args.password);
  const outPath = join(outDir, 'data.json');
  await writeFile(outPath, JSON.stringify(dataEnvelope, null, 2));
  console.log(`[data] Encrypted data.json written to ${outPath}`);
}
