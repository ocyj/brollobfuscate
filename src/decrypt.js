/**
 * decrypt.js — browser-side runtime for brollobfuscate.
 *
 * Inlined into the static page by build.js. Zero dependencies.
 *
 * Flow:
 *   1. Read the URL envelope from the embedded <script id="url-envelope"> tag.
 *   2. Prompt the user for their password.
 *   3. Decrypt the URL envelope → data endpoint URL.
 *   4. Fetch data.json from the decrypted URL.
 *   5. Decrypt the data payload → JSON object.
 *   6. Call populatePage(data) to fill in sensitive content slots.
 */

// ---------------------------------------------------------------------------
// Crypto (mirrors crypto.js — kept inline so no module bundler is needed)
// ---------------------------------------------------------------------------

const PBKDF2_ITERATIONS = 600_000;

const DEFAULT_MESSAGES = {
  deriving: 'Deriving key\u2026',
  fetching: 'Fetching data\u2026',
  decrypting: 'Decrypting data\u2026',
  wrongPassword: 'Incorrect password. Please try again.',
  fetchError: 'Could not load data: ',
  decryptError: 'Data decryption failed \u2014 the file may be corrupted.',
};

function loadMessages() {
  const el = document.getElementById('brob-messages');
  if (!el) return { ...DEFAULT_MESSAGES };
  try {
    return { ...DEFAULT_MESSAGES, ...JSON.parse(el.textContent) };
  } catch {
    return { ...DEFAULT_MESSAGES };
  }
}

const msg = loadMessages();

function fromBase64(str) {
  return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
}

async function deriveKey(password, salt) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
}

async function decryptEnvelope(envelope, password) {
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ciphertext = fromBase64(envelope.ciphertext);
  const key = await deriveKey(password, salt);
  try {
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(buf);
  } catch {
    throw new Error('wrong-password');
  }
}

// ---------------------------------------------------------------------------
// UI helpers — replace these with real DOM work in template.html
// ---------------------------------------------------------------------------

function showStatus(msg) {
  const el = document.getElementById('brob-status');
  if (el) el.textContent = msg;
}

function showError(msg) {
  const el = document.getElementById('brob-error');
  if (el) el.textContent = msg;
}

/**
 * Fill in sensitive content slots.
 * The template.html should contain elements with data-brob="key" attributes.
 * Each matching element's textContent is set from data[key].
 *
 * Elements with data-brob-href="key" get their href attribute set from data[key].
 * Both attributes can be combined on a single element.
 *
 * @param {object} data — decrypted JSON object from data.json
 */
function populatePage(data) {
  document.querySelectorAll('[data-brob], [data-brob-href]').forEach((el) => {
    const key = el.dataset.brob;
    if (key && key in data) {
      el.textContent = data[key];
    }
    const hrefKey = el.dataset.brobHref;
    if (hrefKey && hrefKey in data) {
      el.setAttribute('href', data[hrefKey]);
    }
  });
  document.getElementById('brob-locked')?.remove();
  document.getElementById('brob-unlocked')?.removeAttribute('hidden');
}

// ---------------------------------------------------------------------------
// Main unlock flow
// ---------------------------------------------------------------------------

async function unlock(password) {
  showStatus(msg.deriving);
  showError('');

  // Step 1: read embedded URL envelope
  const envelopeEl = document.getElementById('url-envelope');
  if (!envelopeEl) throw new Error('Missing url-envelope element in page.');
  const urlEnvelope = JSON.parse(envelopeEl.textContent);

  // Step 2: decrypt URL
  let dataUrl;
  try {
    dataUrl = await decryptEnvelope(urlEnvelope, password);
  } catch (e) {
    if (e.message === 'wrong-password') {
      showStatus('');
      showError(msg.wrongPassword);
      return;
    }
    throw e;
  }

  // Step 3: fetch data.json
  showStatus(msg.fetching);
  let dataEnvelope;
  try {
    const res = await fetch(dataUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    dataEnvelope = await res.json();
  } catch (e) {
    showStatus('');
    showError(`${msg.fetchError}${e.message}`);
    return;
  }

  // Step 4: decrypt data payload
  showStatus(msg.decrypting);
  let data;
  try {
    const plaintext = await decryptEnvelope(dataEnvelope, password);
    data = JSON.parse(plaintext);
  } catch (e) {
    showStatus('');
    showError(msg.decryptError);
    return;
  }

  // Step 5: populate page
  showStatus('');
  populatePage(data);
}

// ---------------------------------------------------------------------------
// Wire up the password form
// ---------------------------------------------------------------------------

document.getElementById('brob-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = document.getElementById('brob-password')?.value ?? '';
  if (!password) return;
  document.getElementById('brob-submit')?.setAttribute('disabled', '');
  try {
    await unlock(password);
  } finally {
    document.getElementById('brob-submit')?.removeAttribute('disabled');
  }
});
