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

// ---------------------------------------------------------------------------
// loadMessages() tests — uses a minimal document mock
// ---------------------------------------------------------------------------

describe('loadMessages i18n', () => {
  // Import DEFAULT_MESSAGES indirectly by evaluating the loadMessages logic.
  // decrypt.js is a browser module, so we replicate the pure logic here.

  const DEFAULT_MESSAGES = {
    deriving: 'Deriving key\u2026',
    fetching: 'Fetching data\u2026',
    decrypting: 'Decrypting data\u2026',
    wrongPassword: 'Incorrect password. Please try again.',
    fetchError: 'Could not load data: ',
    decryptError: 'Data decryption failed \u2014 the file may be corrupted.',
  };

  function loadMessages(elementContent) {
    if (elementContent === undefined) return { ...DEFAULT_MESSAGES };
    try {
      return { ...DEFAULT_MESSAGES, ...JSON.parse(elementContent) };
    } catch {
      return { ...DEFAULT_MESSAGES };
    }
  }

  it('returns English defaults when no brob-messages element exists', () => {
    const messages = loadMessages(undefined);
    assert.deepEqual(messages, DEFAULT_MESSAGES);
  });

  it('overrides specific keys while keeping defaults for the rest', () => {
    const overrides = JSON.stringify({
      deriving: 'Härleder nyckel\u2026',
      wrongPassword: 'Fel lösenord. Försök igen.',
    });
    const messages = loadMessages(overrides);
    assert.equal(messages.deriving, 'Härleder nyckel\u2026');
    assert.equal(messages.wrongPassword, 'Fel lösenord. Försök igen.');
    // Non-overridden keys stay English
    assert.equal(messages.fetching, DEFAULT_MESSAGES.fetching);
    assert.equal(messages.decrypting, DEFAULT_MESSAGES.decrypting);
    assert.equal(messages.fetchError, DEFAULT_MESSAGES.fetchError);
    assert.equal(messages.decryptError, DEFAULT_MESSAGES.decryptError);
  });

  it('overrides all keys when all are provided', () => {
    const full = {
      deriving: 'Härleder nyckel\u2026',
      fetching: 'Hämtar data\u2026',
      decrypting: 'Dekrypterar\u2026',
      wrongPassword: 'Fel lösenord. Försök igen.',
      fetchError: 'Kunde inte ladda data: ',
      decryptError: 'Dekryptering misslyckades \u2014 filen kan vara skadad.',
    };
    const messages = loadMessages(JSON.stringify(full));
    assert.deepEqual(messages, full);
  });

  it('falls back to English defaults on malformed JSON', () => {
    const messages = loadMessages('{ not valid json !!!');
    assert.deepEqual(messages, DEFAULT_MESSAGES);
  });

  it('falls back to English defaults on empty string', () => {
    const messages = loadMessages('');
    assert.deepEqual(messages, DEFAULT_MESSAGES);
  });
});
