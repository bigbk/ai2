# LinksAI v2 Frontend

Static zero-build ES6+ Progressive Web App (PWA) for automotive VIN decoding, camera/OCR VIN capture, window sticker option highlighting, auction scanning, session timing, and research workflows.

## Frontend Architecture (`frontend/`)

- **`index.html`**, **`auction-scanner.html`**, **`pdf-viewer.html`**, **`photos.html`**, **`photos-wholesale.html`**, **`styleguide.html`**: Static HTML entry points loading native `<script type="module">` modules.
- **`css/theme.css`**: Midnight Telemetry CSS custom properties (`:root`) and responsive HUD layout across all six views.
- **`js/config.js`**: Environment-aware API base URL and NHTSA vPIC endpoint constant.
- **`js/api.js`**: Normalized `fetch()` helper, browser client ID (`X-Client-Id`), session token header handling, token-safe action redirects, and non-blocking `keepalive` client telemetry reporting.
- **`js/vin-decoder.js`**: Local 3-character WMI-to-make lookup table (`WMI_TO_MAKE`), brand family grouping, and timeout-guarded NHTSA vPIC batch VIN decoder client.
- **`js/vin-scanner.js`**: In-browser camera, image-upload, and clipboard (`Ctrl+V`) VIN scanner combining multi-format WASM barcode/QR decoding (`BarcodeDetector` / ZXing-C++ + `jsQR`) with ONNX Runtime Web `PP-OCRv4` OCR fallback and ISO 3779 check-digit validation.
- **`js/vehicle-search.js`**: Shared 1-click inventory search URL builders, definitive trim extraction, CarMax option filter taxonomy, and dealer listing summary renderer.
- **`js/sticker-presets.js`** & **`js/pdf-viewer.js`**: PDF.js document viewer with 1-to-1 Unicode-normalized 23-preset CarMax option scanner, colorblind-safe yellow highlighter, 1-click OCR trigger, and synced tab timer.
- **`js/auction-scanner.js`**: Mobile-first standalone Auction Scanner workflow with auto-verified stickers/trims, Lot Vision locator, and Manheim OneSearch / Simulcast Lane & Run helpers.
- **`js/timer.js`**: Cross-tab synchronized `6:30` countdown backed by an inline Web Worker + Web Lock + `BroadcastChannel` and a two-note Web Audio expiration chime.
- **`js/v2-app.js`**: Main workspace state coordination, modular sidebar/matrix rendering from `data/links.json`, contextual toolbars, +/-10s timer controls, and a 5-item Recent VINs strip.
- **`manifest.webmanifest`**, **`auction-scanner.webmanifest`** & **`sw.js`**: Installable mobile/desktop PWA manifests (including `share_target` into `pdf-viewer.html`) and timeout-resilient app-shell service worker.

## Local Preview & Checks

```bash
# Serve static frontend locally
python3 -m http.server 5500 -d frontend

# Validate JS syntax and JSON files
for f in frontend/js/*.js frontend/sw.js; do node --check "$f"; done
for j in frontend/data/links.json frontend/updates.json frontend/manifest.webmanifest frontend/auction-scanner.webmanifest; do
  python3 -m json.tool "$j" >/dev/null
done
```

## Deployment
Push to `main` triggers `.github/workflows/deploy-pages.yml` (with automated JS/JSON/`APP_SHELL` pre-deploy validation) to publish `frontend/` to GitHub Pages.
