/**
 * crypto.js — shared crypto primitives for brollobfuscate.
 *
 * Works in both Node (via globalThis.crypto / node:crypto) and modern browsers.
 * All inputs/outputs use plain Uint8Arrays or base64 strings; no framework deps.
 */

const PBKDF2_ITERATIONS = 600_000;
const PBKDF2_HASH = 'SHA-256';
const AES_KEY_LENGTH = 256;

const subtle = globalThis.crypto.subtle;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function toBase64(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function fromBase64(str) {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Derive an AES-GCM key from a password and salt using PBKDF2-HMAC-SHA-256.
 *
 * @param {string} password
 * @param {Uint8Array} salt
 * @returns {Promise<CryptoKey>}
 */
export async function deriveKey(password, salt) {
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: PBKDF2_HASH },
    keyMaterial,
    { name: 'AES-GCM', length: AES_KEY_LENGTH },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypt a UTF-8 plaintext string.
 * Generates a fresh random salt (32 bytes) and IV (12 bytes).
 *
 * @param {string} plaintext
 * @param {string} password
 * @returns {Promise<{ salt: string, iv: string, ciphertext: string }>}
 *   All values are base64-encoded.
 */
export async function encrypt(plaintext, password) {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const enc = new TextEncoder();
  const cipherbuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext),
  );
  return {
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(cipherbuf),
  };
}

/**
 * Decrypt an envelope produced by `encrypt`.
 *
 * @param {{ salt: string, iv: string, ciphertext: string }} envelope
 * @param {string} password
 * @returns {Promise<string>} Plaintext string.
 * @throws If the password is wrong or the ciphertext has been tampered with.
 */
export async function decrypt(envelope, password) {
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const key = await deriveKey(password, salt);
  const dec = new TextDecoder();
  try {
    const plainbuf = await subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return dec.decode(plainbuf);
  } catch {
    throw new Error('Decryption failed — wrong password or corrupted data.');
  }
}
