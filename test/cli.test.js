import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { decrypt } from '../src/crypto.js';

const exec = promisify(execFile);
const cli = (args) => exec('node', ['src/cli.js', ...args]);

describe('encrypt-all', () => {
  let dir;
  const password = 'testpassword';
  const url = 'https://example.com/data.json';
  const payload = { greeting: 'hello', accountNumber: '1234' };

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'brob-all-'));
    const dataPath = join(dir, 'input.json');
    await writeFile(dataPath, JSON.stringify(payload));
    await cli(['encrypt-all', '--password', password, '--url', url, '--data', dataPath, '--out', dir]);
  });

  after(() => rm(dir, { recursive: true }));

  it('produces url-envelope.json that decrypts to the original URL', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'url-envelope.json'), 'utf8'));
    assert.equal(await decrypt(envelope, password), url);
  });

  it('produces data.json that decrypts to the original payload', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'data.json'), 'utf8'));
    assert.deepEqual(JSON.parse(await decrypt(envelope, password)), payload);
  });

  it('url-envelope and data.json use independent salts', async () => {
    const urlEnv  = JSON.parse(await readFile(join(dir, 'url-envelope.json'), 'utf8'));
    const dataEnv = JSON.parse(await readFile(join(dir, 'data.json'), 'utf8'));
    assert.notEqual(urlEnv.salt, dataEnv.salt);
  });
});

describe('encrypt-url (standalone)', () => {
  let dir;
  const password = 'urlonly';
  const url = 'https://example.com/secret.json';

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'brob-url-'));
    await cli(['encrypt-url', '--password', password, '--url', url, '--out', dir]);
  });

  after(() => rm(dir, { recursive: true }));

  it('produces url-envelope.json and no data.json', async () => {
    const files = await readFile(join(dir, 'url-envelope.json'), 'utf8');
    assert.ok(files); // url-envelope.json exists
    await assert.rejects(() => readFile(join(dir, 'data.json'), 'utf8'));
  });

  it('decrypts to the original URL', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'url-envelope.json'), 'utf8'));
    assert.equal(await decrypt(envelope, password), url);
  });

  it('wrong password fails', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'url-envelope.json'), 'utf8'));
    await assert.rejects(() => decrypt(envelope, 'wrongpassword'));
  });
});

describe('encrypt-data (standalone)', () => {
  let dir, dataPath;
  const password = 'dataonly';
  const payload = { secret: 'shhh' };

  before(async () => {
    dir = await mkdtemp(join(tmpdir(), 'brob-data-'));
    dataPath = join(dir, 'input.json');
    await writeFile(dataPath, JSON.stringify(payload));
    await cli(['encrypt-data', '--password', password, '--data', dataPath, '--out', dir]);
  });

  after(() => rm(dir, { recursive: true }));

  it('produces data.json and no url-envelope.json', async () => {
    const files = await readFile(join(dir, 'data.json'), 'utf8');
    assert.ok(files); // data.json exists
    await assert.rejects(() => readFile(join(dir, 'url-envelope.json'), 'utf8'));
  });

  it('decrypts to the original payload', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'data.json'), 'utf8'));
    assert.deepEqual(JSON.parse(await decrypt(envelope, password)), payload);
  });

  it('wrong password fails', async () => {
    const envelope = JSON.parse(await readFile(join(dir, 'data.json'), 'utf8'));
    await assert.rejects(() => decrypt(envelope, 'wrongpassword'));
  });
});

describe('cli argument validation', () => {
  it('exits non-zero with no subcommand', async () => {
    await assert.rejects(() => cli([]), { code: 1 });
  });

  it('encrypt-url requires --url', async () => {
    await assert.rejects(() => cli(['encrypt-url', '--password', 'pw']), { code: 1 });
  });

  it('encrypt-data requires --data', async () => {
    await assert.rejects(() => cli(['encrypt-data', '--password', 'pw']), { code: 1 });
  });

  it('encrypt-all requires --url and --data', async () => {
    await assert.rejects(() => cli(['encrypt-all', '--password', 'pw', '--url', 'http://x.com']), { code: 1 });
  });
});
