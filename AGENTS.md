# brollobfuscate

## Purpose

A lightweight Node/JS component that protects sensitive data on a static web page using a password delivered out-of-band (e.g. shared via SMS, email, or verbally). The page itself is non-secret — only the sensitive data is protected.

## How it works (intended design)

1. **Build time** — a CLI/script takes a URL and a password, encrypts the URL (AES-GCM via WebCrypto), and embeds the resulting ciphertext into the static HTML page.
2. **Runtime — step 1: URL decryption** — the static page prompts for the password, derives a key (PBKDF2), and decrypts the embedded URL ciphertext to recover the data endpoint.
3. **Runtime — step 2: fetch** — the decrypted URL is used to `fetch` a `data.json` file hosted separately. That file contains base64-encoded, encrypted JSON.
4. **Runtime — step 3: data decryption** — the fetched payload is base64-decoded, decrypted (same key or a derived variant — TBD), and the resulting JSON is used to populate the sensitive parts of the page.
5. **Out-of-band** — the password is never in the static file, the URL, or `data.json`; it travels separately.

## What is and isn't protected

- The static HTML page structure is **public** — anyone can view it.
- The **URL** of the data endpoint is encrypted in the page; without the password it is not recoverable from the page source.
- The **data.json** content is encrypted at rest; even if someone discovers the URL, the payload is opaque without the key.

## Project layout (planned)

```
brollobfuscate/
  src/
    cli.js           # Single Node CLI entry point — given a password, a URL, and a data payload,
                     #   produces both the encrypted URL blob (for embedding) and data.json in one step
    crypto.js        # Shared crypto primitives: deriveKey, encrypt, decrypt (used by CLI and browser)
    build.js         # Injects the encrypted URL blob into template.html, writes output HTML to dist/
    decrypt.js       # Browser module — password prompt, key derivation, URL decrypt, fetch, data decrypt
    template.html    # Shell HTML page with placeholders for the URL ciphertext and sensitive content slots
  dist/              # Build output (gitignored)
  test/
    crypto.test.js
    cli.test.js
    decrypt.test.js
  package.json
  AGENTS.md
```

## Key technical decisions

- **Crypto**: WebCrypto API only — no third-party crypto libs. AES-256-GCM for encryption; PBKDF2-SHA-256 for key derivation.
- **Single password, two derived keys**: the URL and `data.json` are encrypted with the same password but each uses its own randomly generated PBKDF2 salt, yielding two independent AES keys. Neither salt is secret; each travels alongside its ciphertext.
- **PBKDF2 iteration count**: minimum 600,000 rounds (PBKDF2-HMAC-SHA256). This is the OWASP-recommended floor and deliberately makes brute-force attacks expensive. Do not lower this value.
  - Embedded in the static page: `{ salt, iv, ciphertext }` for the URL (all base64).
  - Embedded in `data.json`: `{ salt, iv, ciphertext }` for the payload (all base64).
- **No dependencies** for the runtime browser bundle (zero-dep). Build tooling may use Node built-ins only.
- **Modern JS**: ES modules throughout (`type: "module"` in package.json), no transpilation step.
- **data.json transport**: base64-encoded ciphertext envelope; the server/CDN hosting it need not do anything special.
- **Static page compatibility**: the HTML shell must work when opened directly (`file://`) up until the fetch step, which requires a real URL.

## Constraints and non-goals

- Not meant for high-stakes secrets — this is "keep casual snoopers out", not enterprise DRM.
- No key storage or session persistence (intentional — page re-prompts on reload).
- No framework dependencies; vanilla JS in the browser module.
- The data endpoint URL itself is considered sensitive and must not appear in page source.

## Agent guidance

- Prefer small, focused functions with clear inputs/outputs.
- Crypto operations must use the native `crypto.subtle` API (Node 19+ / all modern browsers).
- Keep the browser-side code minimal — it will be inlined into the template.
- `template.html` + `build.js` are an optional convenience path. The primary outputs of this package are `cli.js` (authoring) and `decrypt.js` (browser runtime). Users with their own static site do not use `build.js` at all — they embed the URL envelope manually and include `decrypt.js` directly. Do not make `build.js` a required step in any flow.
- Tests should cover: correct password recovers the URL, wrong password fails gracefully, tampered URL ciphertext is rejected, correct password decrypts data.json payload, tampered data.json payload is rejected, CLI produces valid output consumable by the browser module.
- The two-step decrypt (URL → fetch → decrypt data) should be clearly separated in code; do not conflate them.
- When the fetch fails (bad URL, network error, 404), surface a clear error distinct from a wrong-password error.
- The CLI (`cli.js`) is the single human-facing authoring tool. Its output is two artifacts: the URL ciphertext blob (to be embedded in the page) and the ready-to-host `data.json`. Operators should not need to run separate commands.
