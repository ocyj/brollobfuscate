import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../src/crypto.js';

describe('encrypt / decrypt', () => {
  it('round-trips plaintext with the correct password', async () => {
    const envelope = await encrypt('hello world', 'hunter2');
    const result = await decrypt(envelope, 'hunter2');
    assert.equal(result, 'hello world');
  });

  it('throws on wrong password', async () => {
    const envelope = await encrypt('secret', 'correctpassword');
    await assert.rejects(() => decrypt(envelope, 'wrongpassword'));
  });

  it('throws on tampered ciphertext', async () => {
    const envelope = await encrypt('secret', 'pw');
    // Flip a byte in the ciphertext
    const raw = atob(envelope.ciphertext);
    const tampered = raw.slice(0, -1) + String.fromCharCode(raw.charCodeAt(raw.length - 1) ^ 0xff);
    const bad = { ...envelope, ciphertext: btoa(tampered) };
    await assert.rejects(() => decrypt(bad, 'pw'));
  });

  it('uses independent salts for two encryptions of the same plaintext', async () => {
    const a = await encrypt('same', 'pw');
    const b = await encrypt('same', 'pw');
    assert.notEqual(a.salt, b.salt);
    assert.notEqual(a.iv, b.iv);
    assert.notEqual(a.ciphertext, b.ciphertext);
  });
});
