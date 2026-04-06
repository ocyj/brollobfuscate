# brollobfuscate

Protect sensitive content on a static web page using a password shared out-of-band (SMS, email, verbally). No backend required.

The page itself is public. What's protected is a **data endpoint URL**, encrypted and embedded in the page. The correct password decrypts the URL, fetches an encrypted `data.json` from it, decrypts that too, and populates designated slots in the page.

---

## How it works

```
[password] + [url] + [data.json]
        │
        ▼
     cli.js
        │
        ├── url-envelope.json   ← embed in your page
        └── data.json           ← host at [url]

[visitor enters password in browser]
        │
        ├── decrypt url-envelope → recovers [url]
        ├── fetch [url] → downloads encrypted data.json
        └── decrypt data.json → populates page
```

Crypto: AES-256-GCM, PBKDF2-HMAC-SHA-256 at 600,000 iterations, independent salts per artifact. WebCrypto only — no third-party crypto libs.

---

## Requirements

- Node 19+ (for the CLI)
- A modern browser (for the runtime)

---

## Usage

### 1. Prepare your data

Create a JSON file with the sensitive values you want to protect:

```json
{
  "greeting": "Hi Alice",
  "accountNumber": "9876-5432"
}
```

### 2. Run the CLI

The CLI has three subcommands. You can run them together or separately — useful if you don't know the final URL until after uploading the data file.

**Encrypt everything at once:**
```sh
node src/cli.js encrypt-all \
  --password "your-out-of-band-password" \
  --url     "https://yourhost.com/path/to/data.json" \
  --data    "path/to/your/data.json" \
  --out     "dist"
```

**Encrypt only the data file** (e.g. before you know the URL):
```sh
node src/cli.js encrypt-data \
  --password "your-out-of-band-password" \
  --data    "path/to/your/data.json" \
  --out     "dist"
```

**Encrypt only the URL** (e.g. once you've uploaded the data file and have its URL):
```sh
node src/cli.js encrypt-url \
  --password "your-out-of-band-password" \
  --url     "https://yourhost.com/path/to/data.json" \
  --out     "dist"
```

Each subcommand writes only its own artifact to `--out` (default: `dist/`):

| File | Subcommand | What to do with it |
|---|---|---|
| `url-envelope.json` | `encrypt-url`, `encrypt-all` | Embed in your HTML page (see step 3) |
| `data.json` | `encrypt-data`, `encrypt-all` | Host at the URL you provided |

### 3. Embed the URL envelope in your page

Copy the contents of `url-envelope.json` into a script tag in your HTML:

```html
<script id="url-envelope" type="application/json">
  { "salt": "...", "iv": "...", "ciphertext": "..." }
</script>
```

### 4. Include the browser runtime

```html
<script src="path/to/decrypt.js"></script>
```

Or inline its contents into a `<script>` tag if you want a single self-contained file.

### 5. Add a password form

`decrypt.js` looks for these element IDs:

| ID | Role |
|---|---|
| `brob-form` | `<form>` — submit triggers unlock |
| `brob-password` | `<input type="password">` |
| `brob-submit` | Submit button (disabled during unlock) |
| `brob-status` | Status messages (e.g. "Deriving key…") |
| `brob-error` | Error messages (wrong password, fetch failure) |
| `brob-locked` | Container removed after unlock |
| `brob-unlocked` | Container with `hidden` attr, revealed after unlock |

Minimal example:

```html
<section id="brob-locked">
  <form id="brob-form">
    <input id="brob-password" type="password" required />
    <button id="brob-submit" type="submit">Unlock</button>
  </form>
  <p id="brob-status"></p>
  <p id="brob-error"></p>
</section>

<section id="brob-unlocked" hidden>
  <!-- sensitive content slots go here -->
</section>
```

### 6. Mark sensitive content slots

Add `data-brob="key"` to any element that should be populated from your data. The key must match a top-level property in your data JSON:

```html
<p data-brob="greeting"></p>
<span data-brob="accountNumber"></span>
```

#### Obfuscating links

To hide a URL from page source, use `data-brob-href="key"` on an `<a>` tag. The `href` attribute is set from decrypted data at runtime — no JS switch-and-bait needed:

```html
<a data-brob="linkLabel" data-brob-href="linkUrl">placeholder</a>
```

With data:
```json
{
  "linkLabel": "Secret Portal",
  "linkUrl": "https://example.com/secret"
}
```

Both attributes are optional and independent — use `data-brob-href` alone to protect only the URL, `data-brob` alone for text, or combine them on one element.

### 7. (Optional) Custom messages / localisation

By default, `decrypt.js` shows English status and error messages. To override them (e.g. for a Swedish site), add a `<script>` tag with id `brob-messages`:

```html
<script id="brob-messages" type="application/json">
{
  "deriving": "Härleder nyckel…",
  "fetching": "Hämtar data…",
  "decrypting": "Dekrypterar…",
  "wrongPassword": "Fel lösenord. Försök igen.",
  "fetchError": "Kunde inte ladda data: ",
  "decryptError": "Dekryptering misslyckades — filen kan vara skadad."
}
</script>
```

Any key you omit falls back to the English default. The available keys are:

| Key | Default (English) |
|---|---|
| `deriving` | Deriving key… |
| `fetching` | Fetching data… |
| `decrypting` | Decrypting data… |
| `wrongPassword` | Incorrect password. Please try again. |
| `fetchError` | Could not load data: |
| `decryptError` | Data decryption failed — the file may be corrupted. |

---

## Optional: turnkey page via build.js

If you don't have your own page and just want a ready-to-deploy HTML file:

```sh
# After running cli.js (step 2 above):
node src/build.js
# → dist/index.html (template + envelope + decrypt.js all inlined)
```

Customize `src/template.html` first to add your content and styling.

---

## Demo

Live at **https://ocyj.github.io/brollobfuscate/** — password: `valet`

A fictional private dinner club member portal is included under `demo/`.

**1. Start a local file server** in the project root (the built page will fetch `data.json` from it):

```sh
npx serve .
# serving at http://localhost:3000
```

**2. Encrypt the demo data:**

```sh
node src/cli.js encrypt-all \
  --password "velvet" \
  --url      "http://localhost:3000/dist/data.json" \
  --data     "demo/source-data.json" \
  --out      "dist"
```

**3. Build the demo page:**

```sh
node src/build.js \
  --template demo/demo.html \
  --envelope dist/url-envelope.json \
  --out      dist/index.html
```

**4. Open `http://localhost:3000/dist/index.html`** in a browser and enter the password `velvet`.

---

## Running tests

```sh
npm test
```

Note: tests that exercise key derivation will take a few seconds — 600,000 PBKDF2 rounds per key is intentional.

---

## Security notes

- **Not for high-stakes secrets.** This is "keep casual snoopers out", not enterprise DRM. A determined attacker with the page source can attempt offline brute-force.
- The 600k PBKDF2 iteration count makes brute-force expensive but does not make it impossible with a weak password. Use a strong password.
- The data endpoint URL is itself sensitive — don't reuse it as a public URL.
- No session persistence is intentional. The page re-prompts on reload.
