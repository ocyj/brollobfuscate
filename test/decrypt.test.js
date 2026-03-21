/**
 * decrypt.test.js
 *
 * The browser module (decrypt.js) relies on DOM APIs and cannot run directly
 * in Node's test runner without a DOM environment (e.g. jsdom/happy-dom).
 *
 * These tests cover the crypto logic shared with crypto.js (already tested)
 * and serve as a placeholder for integration tests once a DOM environment
 * is wired up (e.g. via Playwright or a jsdom test harness).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../src/crypto.js';

describe('decrypt.js integration stubs', () => {
  it('correct password decrypts URL then data in sequence', async () => {
    const password = 'correct';
    const url = 'https://example.com/secret-data.json';
    const data = { name: 'Alice', balance: '$100' };

    const urlEnvelope  = await encrypt(url, password);
    const dataEnvelope = await encrypt(JSON.stringify(data), password);

    const decryptedUrl  = await decrypt(urlEnvelope, password);
    const decryptedData = JSON.parse(await decrypt(dataEnvelope, password));

    assert.equal(decryptedUrl, url);
    assert.deepEqual(decryptedData, data);
  });

  it('wrong password fails at URL decryption step', async () => {
    const urlEnvelope = await encrypt('https://example.com/data.json', 'correct');
    await assert.rejects(() => decrypt(urlEnvelope, 'wrong'));
  });

  it('tampered data.json envelope is rejected', async () => {
    const envelope = await encrypt('{"key":"val"}', 'pw');
    const tampered = { ...envelope, ciphertext: envelope.ciphertext.slice(0, -4) + 'AAAA' };
    await assert.rejects(() => decrypt(tampered, 'pw'));
  });

  // TODO: add DOM-based tests for populatePage, form submit, fetch error handling
  //       once a jsdom / Playwright harness is set up.
});
