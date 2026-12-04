# LinksAI v2 Frontend

Static zero-build ES6+ Progressive Web App (PWA) for automotive VIN decoding, camera/OCR VIN capture, session timing, and research workflows.

## Frontend Architecture (`frontend/`)

- **`index.html`**, **`photos.html`**, **`photos-wholesale.html`**, **`styleguide.html`**: Static HTML entry points loading native `<script type="module">` modules.
- **`css/theme.css`**, **`css/style.css`**: CSS custom properties and responsive HUD styling.
- **`js/config.js`**: Environment-aware API base URL and NHTSA vPIC endpoint constant.
- **`js/api.js`**: Normalized `fetch()` helper, browser client ID (`X-Client-Id`), optional session token header handling, and non-blocking `keepalive` client event reporting.
- **`js/vin-decoder.js`**: Local 3-character WMI-to-make lookup table (`WMI_TO_MAKE`), brand family grouping, and NHTSA vPIC batch VIN decoder client.
- **`js/vin-scanner.js`**: In-browser camera, image-upload, and clipboard (`Ctrl+V`) VIN scanner combining multi-format WASM barcode/QR decoding (`BarcodeDetector` / ZXing-C++ + `jsQR`) with ONNX Runtime Web `PP-OCRv4` OCR fallback and ISO 3779 check-digit validation.
- **`js/timer.js`**: Web Worker + Web Lock countdown ticker (`6:30`) that keeps tab titles updating in background tabs, plus a two-note Web Audio expiration chime.
- **`js/v2-app.js`**: Application state coordination, `extractDefinitiveTrim` normalization, modular sidebar/matrix rendering from `data/links.json`, contextual toolbars, +/-10s timer controls, and a 5-item Recent VINs strip.
- **`manifest.webmanifest`** & **`sw.js`**: Installable mobile/desktop PWA manifest and app-shell service worker.

## Local Preview & Checks

```bash
# Serve static frontend locally
python3 -m http.server 5500 -d frontend

# Validate JS syntax and JSON files
node --check frontend/js/api.js
node --check frontend/js/v2-app.js
node --check frontend/js/vin-decoder.js
node --check frontend/js/vin-scanner.js
node --check frontend/js/timer.js
node --check frontend/sw.js
python3 -m json.tool frontend/data/links.json >/dev/null
python3 -m json.tool frontend/updates.json >/dev/null
```

## Deployment
Push to `main` triggers `.github/workflows/deploy-pages.yml` to publish `frontend/` to GitHub Pages.
