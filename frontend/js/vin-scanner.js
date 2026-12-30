const BARCODE_WASM_CDN_URL = "https://cdn.jsdelivr.net/npm/barcode-detector@3.0.4/dist/iife/ponyfill.js";
const JSQR_CDN_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
const ORT_CDN_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js";
const ORT_WASM_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
const PPOCR_DET_URL = "https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets/ch_PP-OCRv4_det_infer.onnx";
const PPOCR_REC_URL = "https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets/ch_PP-OCRv4_rec_infer.onnx";
const PPOCR_KEYS_URL = "https://cdn.jsdelivr.net/npm/@gutenye/ocr-models@1.4.2/assets/ppocr_keys_v1.txt";

const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const VIN_TRANSLIT = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
    J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
    S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const VALID_VIN_CHARS = "0123456789ABCDEFGHJKLMNPRSTUVWXYZ";
const OCR_SINGLE_CONFUSIONS = {
    "0": ["D", "O"],
    "1": ["L", "7", "T"],
    "2": ["Z"],
    "4": ["A"],
    "5": ["S"],
    "6": ["G"],
    "7": ["1", "Z"],
    "8": ["B"],
    A: ["4"],
    B: ["8"],
    D: ["0"],
    G: ["6", "C"],
    L: ["1"],
    S: ["5"],
    V: ["Y"],
    Y: ["V"],
    Z: ["2", "7"],
};

const SCRIPT_INTEGRITY = {
    [BARCODE_WASM_CDN_URL]: "sha384-NJ/tt7VHYe3w9BNWoWuvXHqSpXRLg0sY0fY483xyAuWDIhG39pJ9XvyBlQxU4NYC",
    [JSQR_CDN_URL]: "sha384-b5Ya4Bq3qCyz39m2ISh+4DxjAIljdeFwK/BsXLuj9gugaNwAcj/ia15fxNZL9Nlx",
    [ORT_CDN_URL]: "sha384-RPL/K8tc0JVaNWsunkEmCzLeieefvFX2UCRLKLmLVChCI6P+CTKhzqF7VIeCc3Zp",
};

const scriptPromises = new Map();

function loadScriptOnce(url, integrity = SCRIPT_INTEGRITY[url] || "") {
    if (scriptPromises.has(url)) return scriptPromises.get(url);
    const p = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = url;
        s.async = true;
        s.crossOrigin = "anonymous";
        if (integrity) s.integrity = integrity;
        s.onload = () => resolve();
        s.onerror = () => {
            scriptPromises.delete(url);
            reject(new Error(`Failed to load ${url}`));
        };
        document.head.appendChild(s);
    });
    scriptPromises.set(url, p);
    return p;
}

export function isValidVinCheckDigit(vin) {
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return false;
    let sum = 0;
    for (let i = 0; i < 17; i += 1) {
        const ch = vin[i];
        const val = /\d/.test(ch) ? Number(ch) : VIN_TRANSLIT[ch];
        if (val === undefined) return false;
        sum += val * VIN_WEIGHTS[i];
    }
    const rem = sum % 11;
    const expected = rem === 10 ? "X" : String(rem);
    return vin[8] === expected;
}

function normalizeIllegalVinChars(token) {
    return token
        .replace(/[OQ]/g, "0")
        .replace(/I/g, "1");
}

function looksPlausibleVin(vin) {
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return false;
    const digitCount = (vin.match(/\d/g) || []).length;
    if (digitCount < 3) return false;
    if (/[0UZ]/.test(vin[9])) return false;
    return true;
}

function scoreVinCandidate(vin, { nearVinLabel = false, normalized = false, checkDigitOk = false } = {}) {
    let score = 0;
    if (checkDigitOk) score += 100;
    if (nearVinLabel) score += 25;
    if (!normalized) score += 10;
    const tailDigits = (vin.slice(11).match(/\d/g) || []).length;
    score += tailDigits * 3;
    if (/^[1-7JKLSTVWYZ]/.test(vin[0])) score += 5;
    return score;
}

function slidingSlices17(compact) {
    const out = [];
    if (compact.length < 17) return out;
    for (let i = 0; i <= compact.length - 17; i += 1) {
        out.push(compact.slice(i, i + 17));
    }
    return out;
}

function trySingleCharCheckDigitRepair(vin) {
    const candidates = [];
    for (let i = 0; i < 17; i += 1) {
        const ch = vin[i];
        const swaps = OCR_SINGLE_CONFUSIONS[ch];
        if (!swaps) continue;
        for (const rep of swaps) {
            if (!VALID_VIN_CHARS.includes(rep)) continue;
            const variant = vin.slice(0, i) + rep + vin.slice(i + 1);
            if (looksPlausibleVin(variant) && isValidVinCheckDigit(variant)) {
                candidates.push(variant);
            }
        }
    }
    return candidates;
}

/**
 * Extract a 17-character VIN from barcode/QR payloads or mixed multi-line sticker text.
 * Uses sliding windows so prefixed/suffixed lines (e.g. 'UIN:1C4RJFCT7JC147686NE') match cleanly.
 */
export function extractVinFromText(rawText, { isOcr = false } = {}) {
    if (!rawText) return null;
    const upper = String(rawText).toUpperCase();
    const candidates = new Map();

    const recordCandidate = (raw17, nearVinLabel) => {
        const strict = /^[A-HJ-NPR-Z0-9]{17}$/.test(raw17);
        if (strict && (!isOcr || looksPlausibleVin(raw17))) {
            const checkDigitOk = isValidVinCheckDigit(raw17);
            const score = scoreVinCandidate(raw17, { nearVinLabel, normalized: false, checkDigitOk });
            const prev = candidates.get(raw17);
            if (!prev || score > prev.score) {
                candidates.set(raw17, { vin: raw17, verified: checkDigitOk, repaired: false, score });
            }
        }

        if (isOcr) {
            const norm = normalizeIllegalVinChars(raw17);
            if (norm !== raw17 && looksPlausibleVin(norm)) {
                const checkDigitOk = isValidVinCheckDigit(norm);
                const digitCount = (norm.match(/\d/g) || []).length;
                const tailDigits = (norm.slice(11).match(/\d/g) || []).length;
                if (checkDigitOk || nearVinLabel || (digitCount >= 6 && tailDigits >= 4)) {
                    const score = scoreVinCandidate(norm, { nearVinLabel, normalized: true, checkDigitOk });
                    const prev = candidates.get(norm);
                    if (!prev || score > prev.score) {
                        candidates.set(norm, { vin: norm, verified: checkDigitOk, repaired: false, score });
                    }
                }
            }
        }
    };

    const scanBlock = (text, nearVinLabel = false) => {
        const segments = text.split(/[\s,;:|/\\=\n\r()[\]]+/).filter(Boolean);
        for (const seg of segments) {
            const compact = seg.replace(/[^A-Z0-9]/g, "");
            if (compact.length === 18 && compact.startsWith("I")) {
                recordCandidate(compact.slice(1), nearVinLabel);
            }
            for (const slice of slidingSlices17(compact)) {
                recordCandidate(slice, nearVinLabel);
            }
        }
        const lineCompact = text.replace(/[^A-Z0-9]/g, "");
        if (lineCompact.length >= 17 && lineCompact.length <= 64) {
            for (const slice of slidingSlices17(lineCompact)) {
                recordCandidate(slice, nearVinLabel);
            }
        }
    };

    const labelRegex = /[VU]\.?\s*[I1]\.?\s*N\.?[\s:#=\-]*([A-Z0-9\s\-/]{17,32})/g;
    let m;
    while ((m = labelRegex.exec(upper)) !== null) {
        scanBlock(m[1], true);
    }

    for (const line of upper.split(/[\r\n]+/)) {
        const hasLabel = /[VU]\.?\s*[I1]\.?\s*N\.?|CHASSIS|SERIAL/.test(line);
        scanBlock(line, hasLabel);
    }
    scanBlock(upper, false);

    const ranked = [...candidates.values()].sort((a, b) => b.score - a.score);
    if (ranked.length > 0 && (ranked[0].verified || !isOcr)) {
        return ranked[0];
    }

    if (isOcr) {
        const rawWindows = [];
        for (const line of upper.split(/[\r\n]+/)) {
            const c = normalizeIllegalVinChars(line.replace(/[^A-Z0-9]/g, ""));
            for (const sl of slidingSlices17(c)) rawWindows.push({ sl, labeled: /[VU][I1]?N/.test(line) });
        }
        for (const { sl, labeled } of rawWindows) {
            const tailDigits = (sl.slice(11).match(/\d/g) || []).length;
            if (!labeled && tailDigits < 4) continue;
            for (const repairedVin of trySingleCharCheckDigitRepair(sl)) {
                const score = scoreVinCandidate(repairedVin, { nearVinLabel: labeled, normalized: true, checkDigitOk: true }) - 30;
                const prev = candidates.get(repairedVin);
                if (!prev || score > prev.score) {
                    candidates.set(repairedVin, { vin: repairedVin, verified: false, repaired: true, score });
                }
            }
        }
        const retryRanked = [...candidates.values()].sort((a, b) => b.score - a.score);
        if (retryRanked.length > 0) return retryRanked[0];
    }

    return ranked[0] || null;
}

// --- Zero-OpenCV Pure-JS PP-OCRv4 Helpers ---
function imageToDetTensor(canvas, targetMaxSide = 960) {
    const sw = canvas.width;
    const sh = canvas.height;
    const scale = targetMaxSide / Math.max(sw, sh);
    const dw = Math.max(32, Math.round((sw * scale) / 32) * 32);
    const dh = Math.max(32, Math.round((sh * scale) / 32) * 32);
    const c = document.createElement("canvas");
    c.width = dw;
    c.height = dh;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, dw, dh);
    const { data } = ctx.getImageData(0, 0, dw, dh);
    const plane = dw * dh;
    const arr = new Float32Array(3 * plane);
    const mean = [0.485, 0.456, 0.406];
    const std = [0.229, 0.224, 0.225];
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
        arr[p] = (data[i] / 255 - mean[0]) / std[0];
        arr[plane + p] = (data[i + 1] / 255 - mean[1]) / std[1];
        arr[2 * plane + p] = (data[i + 2] / 255 - mean[2]) / std[2];
    }
    return { tensor: new window.ort.Tensor("float32", arr, [1, 3, dh, dw]), dw, dh, sw, sh };
}

function findOrientedTextBoxes(probData, mw, mh, sw, sh, thresh = 0.17, dilateR = 2) {
    const rawBin = new Uint8Array(mw * mh);
    for (let i = 0; i < probData.length; i += 1) {
        if (probData[i] > thresh) rawBin[i] = 1;
    }
    const bin = new Uint8Array(mw * mh);
    for (let y = 0; y < mh; y += 1) {
        for (let x = 0; x < mw; x += 1) {
            if (!rawBin[y * mw + x]) continue;
            for (let dy = -1; dy <= 1; dy += 1) {
                const ny = y + dy;
                if (ny < 0 || ny >= mh) continue;
                for (let dx = -dilateR; dx <= dilateR; dx += 1) {
                    const nx = x + dx;
                    if (nx < 0 || nx >= mw) continue;
                    bin[ny * mw + nx] = 1;
                }
            }
        }
    }

    const seen = new Uint8Array(mw * mh);
    const boxes = [];
    const qx = new Int32Array(mw * mh);
    const qy = new Int32Array(mw * mh);
    const sx = sw / mw;
    const sy = sh / mh;

    for (let y0 = 0; y0 < mh; y0 += 1) {
        for (let x0 = 0; x0 < mw; x0 += 1) {
            const idx0 = y0 * mw + x0;
            if (!bin[idx0] || seen[idx0]) continue;
            let head = 0;
            let tail = 0;
            qx[tail] = x0;
            qy[tail] = y0;
            tail += 1;
            seen[idx0] = 1;

            let sumX = 0, sumY = 0, sumXX = 0, sumYY = 0, sumXY = 0, cnt = 0;
            while (head < tail) {
                const x = qx[head];
                const y = qy[head];
                head += 1;
                const px = x * sx;
                const py = y * sy;
                sumX += px;
                sumY += py;
                sumXX += px * px;
                sumYY += py * py;
                sumXY += px * py;
                cnt += 1;

                for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                    if (nx < 0 || nx >= mw || ny < 0 || ny >= mh) continue;
                    const ni = ny * mw + nx;
                    if (bin[ni] && !seen[ni]) {
                        seen[ni] = 1;
                        qx[tail] = nx;
                        qy[tail] = ny;
                        tail += 1;
                    }
                }
            }
            if (cnt < 10) continue;

            const mx = sumX / cnt;
            const my = sumY / cnt;
            const cxx = sumXX / cnt - mx * mx;
            const cyy = sumYY / cnt - my * my;
            const cxy = sumXY / cnt - mx * my;
            let angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
            const ca = Math.cos(angle);
            const sa = Math.sin(angle);
            let minU = 1e9, maxU = -1e9, minV = 1e9, maxV = -1e9;
            for (let i = 0; i < tail; i += 1) {
                const px = qx[i] * sx - mx;
                const py = qy[i] * sy - my;
                const u = px * ca + py * sa;
                const v = -px * sa + py * ca;
                if (u < minU) minU = u;
                if (u > maxU) maxU = u;
                if (v < minV) minV = v;
                if (v > maxV) maxV = v;
            }
            let w = maxU - minU + sx * 2;
            let h = maxV - minV + sy * 2;
            if (h > w * 1.4) {
                angle += Math.PI / 2;
                [w, h] = [h, w];
            }
            while (angle > Math.PI / 2) angle -= Math.PI;
            while (angle < -Math.PI / 2) angle += Math.PI;

            const pad = Math.min(24, h * 0.35);
            w += pad * 2.0;
            h += pad * 1.1;
            if (w < 16 || h < 8) continue;

            const cu = (minU + maxU) / 2;
            const cv = (minV + maxV) / 2;
            boxes.push({
                cx: mx + cu * Math.cos(angle) - cv * Math.sin(angle),
                cy: my + cu * Math.sin(angle) + cv * Math.cos(angle),
                w,
                h,
                angle,
                cnt,
            });
        }
    }
    return boxes.sort((a, b) => b.w - a.w);
}

async function recognizeOrientedBox(srcCanvas, box, recSess, keys) {
    const outH = 48;
    const outW = Math.max(32, Math.min(640, Math.round(outH * (box.w / box.h))));
    const c = document.createElement("canvas");
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.translate(outW / 2, outH / 2);
    ctx.scale(outW / box.w, outH / box.h);
    ctx.rotate(-box.angle);
    ctx.drawImage(srcCanvas, -box.cx, -box.cy);

    const { data } = ctx.getImageData(0, 0, outW, outH);
    const plane = outW * outH;
    const arr = new Float32Array(3 * plane);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
        arr[p] = (data[i] / 255 - 0.5) / 0.5;
        arr[plane + p] = (data[i + 1] / 255 - 0.5) / 0.5;
        arr[2 * plane + p] = (data[i + 2] / 255 - 0.5) / 0.5;
    }
    const t = new window.ort.Tensor("float32", arr, [1, 3, outH, outW]);
    let out = null;
    try {
        out = (await recSess.run({ [recSess.inputNames[0]]: t }))[recSess.outputNames[0]];
        const T = out.dims[1];
        const V = out.dims[2];
        let last = 0;
        let txt = "";
        for (let ti = 0; ti < T; ti += 1) {
            let bestK = 0;
            let bestP = -1e9;
            const base = ti * V;
            for (let k = 0; k < V; k += 1) {
                if (out.data[base + k] > bestP) {
                    bestP = out.data[base + k];
                    bestK = k;
                }
            }
            if (bestK > 0 && bestK !== last) txt += (keys[bestK - 1] || "");
            last = bestK;
        }
        return txt.trim();
    } finally {
        c.width = 0;
        c.height = 0;
        t.dispose?.();
        out?.dispose?.();
    }
}

function makeMaxRgbCanvas(srcCanvas) {
    const out = document.createElement("canvas");
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0);
    const id = ctx.getImageData(0, 0, out.width, out.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
        const m = Math.max(d[i], d[i + 1], d[i + 2]);
        d[i] = m;
        d[i + 1] = m;
        d[i + 2] = m;
    }
    ctx.putImageData(id, 0, 0);
    return out;
}

/**
 * Initialize camera + photo VIN Scanner (QR, all 1D/2D barcodes, and angled/screen PP-OCRv4 OCR).
 */
export function initVinScanner({ onVinDetected, onLog }) {
    const modal = document.getElementById("vinScannerModal");
    const btnOpen = document.getElementById("btnScanVin");
    const btnClose = document.getElementById("btnCloseScanner");
    const btnTorch = document.getElementById("btnScannerTorch");
    const btnZoom = document.getElementById("btnScannerZoom");
    const btnReadOcr = document.getElementById("btnScannerOcr");
    const btnAutoOcr = document.getElementById("btnScannerAutoOcr");
    const btnOrientLock = document.getElementById("btnScannerOrientLock");
    const btnReticle = document.getElementById("btnScannerReticle");
    const btnPhoto = document.getElementById("btnScannerPhoto");
    const fileInput = document.getElementById("scannerFileInput");
    const btnUseCandidate = document.getElementById("btnScannerUseVin");
    const stageEl = document.getElementById("scannerStage");
    const reticleEl = document.getElementById("scannerReticle");
    const videoEl = document.getElementById("scannerVideo");
    const statusEl = document.getElementById("scannerStatus");

    if (!btnOpen || !modal || !videoEl) return;

    let stream = null;
    let videoTrack = null;
    let torchOn = false;
    let zoomFactor = 1;
    let maxHwZoom = 1;
    let supportsHwZoom = false;
    let scanTimer = null;
    let autoOcrTimer = null;
    let autoOcrEnabled = true;
    let orientLockEnabled = true;
    let orientLockState = "off"; // "off" | "locked" | "unsupported"
    let verticalGuide = false;
    let running = false;
    let tickCount = 0;
    let nativeDetector = null;
    let wasmDetector = null;
    let ppocrState = null;
    let ppocrPromise = null;
    let ocrBusy = false;
    let scanSession = 0;
    let pendingCandidateVin = "";
    let lastSawCodeMsg = "";

    const barcodeCanvas = document.createElement("canvas");
    const barcodeCtx = barcodeCanvas.getContext("2d", { willReadFrequently: true });
    const rotatedCanvas = document.createElement("canvas");
    const rotatedCtx = rotatedCanvas.getContext("2d", { willReadFrequently: true });
    const ocrCanvas = document.createElement("canvas");
    const ocrCtx = ocrCanvas.getContext("2d", { willReadFrequently: true });

    function setStatus(text, isError = false) {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.classList.toggle("is-err", isError);
    }

    function clearPendingCandidate() {
        pendingCandidateVin = "";
        if (btnUseCandidate) {
            btnUseCandidate.classList.add("is-hidden");
            btnUseCandidate.textContent = "Use VIN";
        }
    }

    function syncAutoOcrButton() {
        if (!btnAutoOcr) return;
        btnAutoOcr.classList.toggle("is-active", autoOcrEnabled);
        btnAutoOcr.setAttribute("aria-pressed", String(autoOcrEnabled));
        btnAutoOcr.textContent = autoOcrEnabled ? "Auto OCR: ON" : "Auto OCR: OFF";
    }

    function syncOrientLockButton() {
        if (!btnOrientLock) return;
        const active = orientLockEnabled && orientLockState !== "unsupported";
        btnOrientLock.classList.toggle("is-active", active);
        btnOrientLock.setAttribute("aria-pressed", String(active));
        if (orientLockState === "unsupported") {
            btnOrientLock.textContent = "Lock Screen: OS";
            btnOrientLock.title = "Browser/iOS restricts JS screen lock — use Guide: Vertical for sideways barcodes or phone rotation lock";
        } else if (orientLockEnabled) {
            btnOrientLock.textContent = orientLockState === "locked" ? "Lock Screen: LOCKED" : "Lock Screen: ON";
            btnOrientLock.title = "Screen orientation locked while scanner is open — tap to unlock";
        } else {
            btnOrientLock.textContent = "Lock Screen: OFF";
            btnOrientLock.title = "Tap to lock orientation while scanning";
        }
    }

    function syncReticleGuide() {
        stageEl?.classList.toggle("is-vertical", verticalGuide);
        reticleEl?.classList.toggle("is-vertical", verticalGuide);
        if (btnReticle) {
            btnReticle.textContent = verticalGuide ? "Guide: Vertical" : "Guide: Horizontal";
            btnReticle.classList.toggle("is-active", verticalGuide);
            btnReticle.setAttribute("aria-pressed", String(verticalGuide));
        }
    }

    function isMobileScannerEnv() {
        const standalone = window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
        const coarse = window.matchMedia?.("(pointer: coarse)")?.matches || "ontouchstart" in window;
        return Boolean(standalone || coarse);
    }

    async function lockScannerOrientation({ allowFullscreenFallback = false } = {}) {
        if (!orientLockEnabled || !isMobileScannerEnv()) {
            orientLockState = orientLockEnabled ? "off" : "off";
            syncOrientLockButton();
            return;
        }
        const orient = window.screen?.orientation;
        if (!orient || typeof orient.lock !== "function") {
            orientLockState = "unsupported";
            syncOrientLockButton();
            return;
        }
        const target = orient.type || "portrait-primary";
        try {
            await orient.lock(target);
            orientLockState = "locked";
            syncOrientLockButton();
            return;
        } catch (err) {
            // Non-installed Android Chrome tabs require fullscreen for ScreenOrientation.lock().
            if (allowFullscreenFallback && err?.name === "SecurityError" && modal.requestFullscreen) {
                let enteredFullscreen = false;
                try {
                    if (!document.fullscreenElement) {
                        await modal.requestFullscreen({ navigationUI: "hide" });
                        enteredFullscreen = true;
                    }
                    await orient.lock(window.screen.orientation?.type || target);
                    orientLockState = "locked";
                    syncOrientLockButton();
                    return;
                } catch {
                    if (enteredFullscreen && document.fullscreenElement === modal && document.exitFullscreen) {
                        document.exitFullscreen().catch(() => {});
                    }
                }
            }
            orientLockState = err?.name === "NotSupportedError" ? "unsupported" : "off";
            syncOrientLockButton();
        }
    }

    function unlockScannerOrientation() {
        try {
            window.screen?.orientation?.unlock?.();
        } catch {
            // Ignore browsers without unlock support
        }
        if (document.fullscreenElement === modal && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
        }
        if (orientLockState === "locked") {
            orientLockState = "off";
        }
        syncOrientLockButton();
    }

    function acceptVin(vin, sourceLabel) {
        stopScanner();
        onVinDetected?.(vin, sourceLabel);
    }

    function applyVideoZoom(factor) {
        zoomFactor = factor;
        if (supportsHwZoom && videoTrack) {
            const target = Math.min(maxHwZoom, factor);
            videoTrack.applyConstraints({ advanced: [{ zoom: target }] }).catch(() => {});
            videoEl.style.transform = factor > target ? `scale(${(factor / target).toFixed(2)})` : "";
        } else {
            videoEl.style.transform = factor > 1 ? `scale(${factor})` : "";
        }
        if (btnZoom) {
            btnZoom.textContent = `Zoom: ${factor}x`;
        }
    }

    function captureFullFrameCanvas(targetCanvas = barcodeCanvas, targetCtx = barcodeCtx) {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        if (!vw || !vh || !targetCtx) return false;
        targetCanvas.width = vw;
        targetCanvas.height = vh;
        targetCtx.imageSmoothingEnabled = true;
        targetCtx.imageSmoothingQuality = "high";
        targetCtx.drawImage(videoEl, 0, 0, vw, vh);
        return true;
    }

    function captureReticleCanvas(targetCanvas, targetCtx, { targetWidth = 1440, minUpscale = 2, paddingV = 0.72, forceRotateCw = false } = {}) {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        if (!vw || !vh || !targetCtx) return false;

        const effectiveDigitalZoom = (!supportsHwZoom || zoomFactor > maxHwZoom)
            ? (supportsHwZoom ? zoomFactor / maxHwZoom : zoomFactor)
            : 1;
        const cropFracW = verticalGuide ? 0.56 : 0.92;
        const cropFracH = verticalGuide ? 0.88 : paddingV;
        const cropW = Math.floor((vw * cropFracW) / effectiveDigitalZoom);
        const cropH = Math.floor((vh * cropFracH) / effectiveDigitalZoom);
        const sx = Math.floor((vw - cropW) / 2);
        const sy = Math.floor((vh - cropH) / 2);

        const outW = Math.min(2200, Math.max(targetWidth, Math.round(cropW * minUpscale)));
        const outH = Math.max(200, Math.round((cropH / cropW) * outW));

        if (forceRotateCw || verticalGuide) {
            // Rotate cropped vertical barcode/sticker 90deg clockwise so horizontal OCR & 1D readers align upright.
            targetCanvas.width = outH;
            targetCanvas.height = outW;
            targetCtx.save();
            targetCtx.imageSmoothingEnabled = true;
            targetCtx.imageSmoothingQuality = "high";
            targetCtx.translate(outH, 0);
            targetCtx.rotate(Math.PI / 2);
            targetCtx.drawImage(videoEl, sx, sy, cropW, cropH, 0, 0, outW, outH);
            targetCtx.restore();
            return true;
        }

        targetCanvas.width = outW;
        targetCanvas.height = outH;
        targetCtx.imageSmoothingEnabled = true;
        targetCtx.imageSmoothingQuality = "high";
        targetCtx.drawImage(videoEl, sx, sy, cropW, cropH, 0, 0, outW, outH);
        return true;
    }

    function rotateCanvas90(srcCanvas, destCanvas, destCtx) {
        if (!destCtx || !srcCanvas.width || !srcCanvas.height) return false;
        destCanvas.width = srcCanvas.height;
        destCanvas.height = srcCanvas.width;
        destCtx.save();
        destCtx.translate(srcCanvas.height, 0);
        destCtx.rotate(Math.PI / 2);
        destCtx.drawImage(srcCanvas, 0, 0);
        destCtx.restore();
        return true;
    }

    async function ensureBarcodeEngines() {
        const activeEngines = [];

        if ("BarcodeDetector" in window) {
            try {
                const rawFormats = await window.BarcodeDetector.getSupportedFormats();
                const concrete = (rawFormats || []).filter((f) => !["unknown", "any", "linear_codes", "matrix_codes"].includes(f));
                if (concrete.length > 0) {
                    nativeDetector = new window.BarcodeDetector({ formats: concrete });
                    activeEngines.push("native");
                }
            } catch {
                // Continue
            }
        }

        if (!wasmDetector) {
            try {
                if (!window.BarcodeDetectionAPI?.BarcodeDetector) {
                    setStatus("Starting barcode & QR scanner...");
                    await loadScriptOnce(BARCODE_WASM_CDN_URL);
                }
                const Api = window.BarcodeDetectionAPI;
                if (Api?.BarcodeDetector) {
                    if (typeof Api.prepareZXingModule === "function") {
                        await Api.prepareZXingModule({ fireImmediately: true });
                    }
                    wasmDetector = new Api.BarcodeDetector();
                    activeEngines.push("wasm");
                }
            } catch (err) {
                onLog?.("warn", `WASM barcode init issue: ${err.message}`);
            }
        } else {
            activeEngines.push("wasm");
        }

        if (!window.jsQR) {
            if (activeEngines.length === 0) {
                await loadScriptOnce(JSQR_CDN_URL).catch(() => {});
            } else {
                loadScriptOnce(JSQR_CDN_URL).catch(() => {});
            }
        } else {
            activeEngines.push("jsqr");
        }
        if (window.jsQR && !activeEngines.includes("jsqr")) activeEngines.push("jsqr");

        return activeEngines;
    }

    function handleRawPayload(rawValue, sourceLabel) {
        if (!rawValue) return false;
        const hit = extractVinFromText(rawValue, { isOcr: false });
        if (hit) {
            acceptVin(hit.vin, sourceLabel);
            return true;
        }
        const preview = String(rawValue).replace(/\s+/g, " ").slice(0, 32);
        if (preview && preview !== lastSawCodeMsg) {
            lastSawCodeMsg = preview;
            setStatus(`Read ${sourceLabel} ("${preview}"), no 17-char VIN inside — trying OCR...`);
        }
        return false;
    }

    async function detectCodesOnCanvas(srcCanvas, engines) {
        const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
        if (wasmDetector) {
            const codes = await wasmDetector.detect(srcCanvas);
            for (const c of codes) {
                if (handleRawPayload(c.rawValue, "Barcode")) return true;
            }
        }
        if (window.jsQR && ctx) {
            const imgData = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
            const qr = window.jsQR(imgData.data, srcCanvas.width, srcCanvas.height, {
                inversionAttempts: "attemptBoth",
            });
            if (qr?.data && handleRawPayload(qr.data, "QR Code")) return true;
        }
        if (nativeDetector && engines.includes("native")) {
            const codes = await nativeDetector.detect(srcCanvas);
            for (const c of codes) {
                const isQr = /qr/i.test(c.format || "");
                if (handleRawPayload(c.rawValue, isQr ? "QR Code" : "Barcode")) return true;
            }
        }
        return false;
    }

    async function scanBarcodeOnce(engines) {
        if (!running || videoEl.readyState < 2) return;
        tickCount += 1;

        const phase = tickCount % 3;
        const drew = phase === 0
            ? captureReticleCanvas(barcodeCanvas, barcodeCtx, { targetWidth: 1440, minUpscale: 2, paddingV: 0.72 })
            : phase === 1
                ? captureFullFrameCanvas(barcodeCanvas, barcodeCtx)
                : captureReticleCanvas(barcodeCanvas, barcodeCtx, { targetWidth: 1440, minUpscale: 2, paddingV: 0.72, forceRotateCw: true });
        if (!drew) return;

        await detectCodesOnCanvas(barcodeCanvas, engines);
    }

    async function ensurePpocr() {
        if (ppocrState) return ppocrState;
        if (ppocrPromise) return ppocrPromise;

        ppocrPromise = (async () => {
            let loadTimer = null;
            const timeoutPromise = new Promise((_, reject) => {
                loadTimer = setTimeout(() => reject(new Error("OCR model download timed out")), 25000);
            });
            try {
                return await Promise.race([
                    (async () => {
                        if (!window.ort) {
                            setStatus("Starting VIN text reader (OCR)...");
                            await loadScriptOnce(ORT_CDN_URL);
                        }
                        window.ort.env.wasm.wasmPaths = ORT_WASM_BASE;
                        window.ort.env.wasm.numThreads = 1;

                        setStatus("Loading VIN OCR models (cached after first use)...");
                        const [detSess, recSess, dicTxt] = await Promise.all([
                            window.ort.InferenceSession.create(PPOCR_DET_URL),
                            window.ort.InferenceSession.create(PPOCR_REC_URL),
                            fetch(PPOCR_KEYS_URL).then((r) => {
                                if (!r.ok) throw new Error(`Dictionary HTTP ${r.status}`);
                                return r.text();
                            }),
                        ]);
                        ppocrState = { detSess, recSess, keys: dicTxt.split(/\r\n|\r|\n/) };
                        if (modal.classList.contains("is-open") && !pendingCandidateVin) {
                            setStatus("Scanning Barcodes, QR & VIN Text (OCR ready)...");
                        }
                        return ppocrState;
                    })(),
                    timeoutPromise,
                ]);
            } finally {
                if (loadTimer) clearTimeout(loadTimer);
            }
        })();

        try {
            return await ppocrPromise;
        } catch (err) {
            ppocrPromise = null;
            throw err;
        }
    }

    async function recognizeWithPpocr(canvas, { detMaxSide = 960, thresh = 0.17 } = {}) {
        const { detSess, recSess, keys } = await ensurePpocr();
        const { tensor, dw, dh, sw, sh } = imageToDetTensor(canvas, detMaxSide);
        let detOut = null;
        let boxes = [];
        try {
            detOut = (await detSess.run({ [detSess.inputNames[0]]: tensor }))[detSess.outputNames[0]];
            boxes = findOrientedTextBoxes(detOut.data, dw, dh, sw, sh, thresh, 2);
        } finally {
            tensor.dispose?.();
            detOut?.dispose?.();
        }

        const collectedLines = [];
        for (const box of boxes) {
            const txt = await recognizeOrientedBox(canvas, box, recSess, keys);
            if (!txt) continue;
            collectedLines.push(txt);

            const immediate = extractVinFromText(txt, { isOcr: true });
            if (immediate && immediate.verified) {
                return { hit: immediate, lines: collectedLines };
            }

            // If a short/partial box starts with a VIN/UIN label or WMI-like alphanumeric prefix, extend rightward along angle
            if (txt.length < 19 && (/[VU][I1]?N/i.test(txt) || /[1-7JKLSTVWYZ][A-Z0-9]{2,}/.test(txt))) {
                for (const mul of [2.6, 3.3]) {
                    const extW = Math.max(box.w * mul, box.h * 11);
                    const shift = (extW - box.w) * 0.45;
                    const extBox = {
                        ...box,
                        w: extW,
                        cx: box.cx + shift * Math.cos(box.angle),
                        cy: box.cy + shift * Math.sin(box.angle),
                    };
                    const extTxt = await recognizeOrientedBox(canvas, extBox, recSess, keys);
                    if (extTxt) {
                        collectedLines.push(extTxt);
                        const extHit = extractVinFromText(extTxt, { isOcr: true });
                        if (extHit && extHit.verified) {
                            return { hit: extHit, lines: collectedLines };
                        }
                    }
                }
            }
        }

        const combinedHit = extractVinFromText(collectedLines.join("\n"), { isOcr: true });
        return { hit: combinedHit, lines: collectedLines };
    }

    async function processCanvasForOcr(srcCanvas, { thorough = true, sourceName = "sticker OCR", session = scanSession } = {}) {
        const isStale = () => session !== scanSession || !modal.classList.contains("is-open");
        if (isStale()) return false;
        if (thorough) setStatus("Reading angled/printed sticker text...");
        let res = await recognizeWithPpocr(srcCanvas, { detMaxSide: 960, thresh: 0.17 });
        if (isStale()) return false;
        let hit = res.hit;
        let allLines = [...res.lines];

        if (hit && hit.verified) {
            acceptVin(hit.vin, sourceName);
            return true;
        }

        // If monitor stripes/glare split characters, retry with max(R,G,B) subpixel smoothing + lower det threshold
        if (thorough) {
            setStatus("Filtering glare / screen pixels and re-checking...");
            const demoire = makeMaxRgbCanvas(srcCanvas);
            const res2 = await recognizeWithPpocr(demoire, { detMaxSide: 1024, thresh: 0.13 });
            if (isStale()) return false;
            allLines.push(...res2.lines);
            const hit2 = res2.hit || extractVinFromText(allLines.join("\n"), { isOcr: true });
            if (hit2 && (!hit || hit2.score > hit.score)) {
                hit = hit2;
            }
            if (hit && hit.verified) {
                acceptVin(hit.vin, `${sourceName} (de-moired)`);
                return true;
            }
        }

        if (hit) {
            pendingCandidateVin = hit.vin;
            if (btnUseCandidate) {
                btnUseCandidate.textContent = `Use ${hit.vin}`;
                btnUseCandidate.classList.remove("is-hidden");
            }
            setStatus(
                hit.repaired
                    ? `Suggested VIN: ${hit.vin} — tap Use button to confirm.`
                    : `Detected VIN: ${hit.vin} — tap Use button or move slightly closer.`
            );
            return false;
        }

        if (thorough) {
            const snippet = allLines.join(" ").replace(/\s+/g, " ").trim().slice(0, 38);
            setStatus(
                snippet
                    ? `No 17-char VIN found yet (saw "${snippet}"). Zoom in or upload full-res photo.`
                    : "Could not spot VIN text. Fill the guide box, tap Zoom 2x, or upload photo."
            );
        }
        return false;
    }

    async function runLiveOcrCycle({ thorough = true } = {}) {
        if (!running || ocrBusy || videoEl.readyState < 2) return;
        const session = scanSession;
        ocrBusy = true;
        if (thorough && btnReadOcr) btnReadOcr.disabled = true;

        try {
            if (!captureReticleCanvas(ocrCanvas, ocrCtx, { targetWidth: 1280, minUpscale: 1.5, paddingV: 0.72 })) {
                return;
            }
            await processCanvasForOcr(ocrCanvas, { thorough, sourceName: "Camera OCR", session });
        } catch (err) {
            if (session === scanSession && modal.classList.contains("is-open")) {
                if (thorough) {
                    setStatus(`OCR error: ${err.message}`, true);
                    onLog?.("err", `VIN OCR error: ${err.message}`);
                } else {
                    // Pause auto-OCR retries on background load failure so status never gets stuck on loading
                    autoOcrEnabled = false;
                    syncAutoOcrButton();
                    setStatus("Scanning Barcodes & QR (Auto OCR paused — tap Read VIN Text to retry).");
                    onLog?.("warn", `Auto VIN OCR paused: ${err.message}`);
                }
            }
        } finally {
            ocrBusy = false;
            if (btnReadOcr) btnReadOcr.disabled = false;
        }
    }

    async function handleImageBlobOrFile(file) {
        if (!file) return;
        if (ocrBusy) {
            setStatus("Still reading previous image — please wait a moment...");
            return;
        }
        const session = scanSession;
        ocrBusy = true;
        if (btnReadOcr) btnReadOcr.disabled = true;
        if (btnPhoto) btnPhoto.disabled = true;
        clearPendingCandidate();
        if (!modal.classList.contains("is-open")) {
            modal.classList.add("is-open");
        }
        setStatus("Scanning uploaded / pasted photo (QR + Barcode + Text)...");

        try {
            const url = URL.createObjectURL(file);
            const img = new Image();
            try {
                img.src = url;
                await img.decode();
            } finally {
                URL.revokeObjectURL(url);
            }

            const MAX_PHOTO_SIDE = 2200;
            const natW = Math.max(1, img.naturalWidth || img.width || 1);
            const natH = Math.max(1, img.naturalHeight || img.height || 1);
            const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(natW, natH));
            const outW = Math.max(1, Math.round(natW * scale));
            const outH = Math.max(1, Math.round(natH * scale));

            const photoCanvas = document.createElement("canvas");
            photoCanvas.width = outW;
            photoCanvas.height = outH;
            const pctx = photoCanvas.getContext("2d", { willReadFrequently: true });
            pctx.imageSmoothingEnabled = true;
            pctx.imageSmoothingQuality = "high";
            pctx.drawImage(img, 0, 0, outW, outH);

            // First try QR + Barcodes at 1x and 2x (handles dense GM QR codes in screenshots/photos)
            const engines = await ensureBarcodeEngines();
            if (session !== scanSession || !modal.classList.contains("is-open")) return;
            if (await detectCodesOnCanvas(photoCanvas, engines)) return;
            if (session !== scanSession || !modal.classList.contains("is-open")) return;
            if (rotateCanvas90(photoCanvas, rotatedCanvas, rotatedCtx)) {
                if (await detectCodesOnCanvas(rotatedCanvas, engines)) return;
            }
            if (session !== scanSession || !modal.classList.contains("is-open")) return;
            if (Math.max(photoCanvas.width, photoCanvas.height) < 1600) {
                const upScale = Math.min(2, MAX_PHOTO_SIDE / Math.max(photoCanvas.width, photoCanvas.height));
                const up = document.createElement("canvas");
                up.width = Math.round(photoCanvas.width * upScale);
                up.height = Math.round(photoCanvas.height * upScale);
                const uctx = up.getContext("2d", { willReadFrequently: true });
                uctx.imageSmoothingEnabled = true;
                uctx.imageSmoothingQuality = "high";
                uctx.drawImage(photoCanvas, 0, 0, up.width, up.height);
                if (await detectCodesOnCanvas(up, engines)) return;
            }

            // Next run full PP-OCRv4 (natural + screen de-moired pass)
            if (session !== scanSession || !modal.classList.contains("is-open")) return;
            await processCanvasForOcr(photoCanvas, { thorough: true, sourceName: "Photo OCR", session });
        } catch (err) {
            if (session !== scanSession) return;
            setStatus(`Photo scan failed: ${err.message}`, true);
            onLog?.("err", `Photo scan failed: ${err.message}`);
        } finally {
            ocrBusy = false;
            if (btnReadOcr) btnReadOcr.disabled = false;
            if (btnPhoto) btnPhoto.disabled = false;
            if (fileInput) fileInput.value = "";
        }
    }

    function scheduleAutoOcr() {
        if (autoOcrTimer) {
            clearTimeout(autoOcrTimer);
            autoOcrTimer = null;
        }
        if (!running || !autoOcrEnabled) return;
        // Wait 4.5s before first PP-OCR download so quick barcode scans skip downloading ~25 MB of ONNX weights
        const delayMs = ppocrState ? 1800 : 4500;
        autoOcrTimer = setTimeout(async () => {
            if (!running || !autoOcrEnabled) return;
            await runLiveOcrCycle({ thorough: false });
            scheduleAutoOcr();
        }, delayMs);
    }

    function stopScanner() {
        scanSession += 1;
        running = false;
        if (scanTimer) {
            clearTimeout(scanTimer);
            scanTimer = null;
        }
        if (autoOcrTimer) {
            clearTimeout(autoOcrTimer);
            autoOcrTimer = null;
        }
        if (videoTrack && torchOn) {
            videoTrack.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
        }
        torchOn = false;
        zoomFactor = 1;
        supportsHwZoom = false;
        maxHwZoom = 1;
        lastSawCodeMsg = "";
        videoEl.style.transform = "";
        if (btnTorch) {
            btnTorch.classList.add("is-hidden");
            btnTorch.setAttribute("aria-pressed", "false");
            btnTorch.textContent = "Flash";
        }
        if (btnZoom) {
            btnZoom.textContent = "Zoom: 1x";
        }
        if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            stream = null;
        }
        videoTrack = null;
        videoEl.srcObject = null;
        barcodeCanvas.width = 0;
        barcodeCanvas.height = 0;
        rotatedCanvas.width = 0;
        rotatedCanvas.height = 0;
        ocrCanvas.width = 0;
        ocrCanvas.height = 0;
        unlockScannerOrientation();
        modal.classList.remove("is-open");
        clearPendingCandidate();
    }

    async function startScanner() {
        const session = ++scanSession;
        clearPendingCandidate();
        lastSawCodeMsg = "";
        syncAutoOcrButton();
        syncReticleGuide();
        modal.classList.add("is-open");
        // Attempt orientation lock directly in click gesture so app stays steady when tilting to match rotated barcodes.
        lockScannerOrientation({ allowFullscreenFallback: true });

        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
            setStatus("Live camera unavailable here — tap Upload Photo to scan a screenshot or photo.", true);
            return;
        }

        setStatus("Starting rear camera...");
        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: "environment" },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 },
                },
                audio: false,
            });
            if (session !== scanSession || !modal.classList.contains("is-open")) {
                mediaStream.getTracks().forEach((t) => t.stop());
                return;
            }
            stream = mediaStream;
            videoEl.srcObject = stream;
            await videoEl.play();
            if (session !== scanSession || !modal.classList.contains("is-open")) {
                stopScanner();
                return;
            }

            videoTrack = stream.getVideoTracks()[0] || null;
            if (videoTrack) {
                const caps = videoTrack.getCapabilities ? videoTrack.getCapabilities() : {};
                if (Array.isArray(caps.focusMode) && caps.focusMode.includes("continuous")) {
                    videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
                }
                if (caps.torch && btnTorch) {
                    btnTorch.classList.remove("is-hidden");
                }
                if (caps.zoom && typeof caps.zoom.max === "number" && caps.zoom.max > 1) {
                    supportsHwZoom = true;
                    maxHwZoom = caps.zoom.max;
                }
            }

            running = true;
            const engines = await ensureBarcodeEngines();
            if (session !== scanSession || !running || !modal.classList.contains("is-open")) {
                return;
            }
            setStatus("Point at VIN barcode, QR code, or printed VIN text (or tap Upload Photo)...");
            onLog?.("info", `VIN scanner active (${engines.join("+") || "ocr"}).`);

            const barcodeLoop = async () => {
                if (!running || session !== scanSession) return;
                try {
                    await scanBarcodeOnce(engines);
                } catch {
                    // Continue across frames
                }
                if (running && session === scanSession) {
                    scanTimer = setTimeout(barcodeLoop, 180);
                }
            };
            if (engines.length > 0) barcodeLoop();
            if (autoOcrEnabled) scheduleAutoOcr();
        } catch (err) {
            if (session !== scanSession) return;
            setStatus(`Camera unavailable (${err.message}) — tap Upload Photo instead.`, true);
            onLog?.("err", `Camera error: ${err.message}`);
        }
    }

    btnOpen.addEventListener("click", startScanner);
    btnClose?.addEventListener("click", stopScanner);
    modal.addEventListener("click", (e) => {
        if (e.target === modal) stopScanner();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && modal.classList.contains("is-open")) {
            stopScanner();
        }
    });
    document.addEventListener("fullscreenchange", () => {
        if (!document.fullscreenElement && orientLockState === "locked") {
            orientLockState = "off";
            syncOrientLockButton();
        }
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && running) {
            stopScanner();
        }
    });
    window.addEventListener("pagehide", () => {
        if (running || stream || modal.classList.contains("is-open")) {
            stopScanner();
        }
    });

    btnPhoto?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
        const f = fileInput.files?.[0];
        if (f) handleImageBlobOrFile(f);
    });
    document.addEventListener("paste", (e) => {
        if (!modal.classList.contains("is-open")) return;
        const item = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith("image/"));
        const blob = item?.getAsFile();
        if (blob) {
            e.preventDefault();
            handleImageBlobOrFile(blob);
        }
    });

    btnZoom?.addEventListener("click", () => {
        const next = zoomFactor === 1 ? 2 : zoomFactor === 2 ? 3 : 1;
        applyVideoZoom(next);
    });

    btnTorch?.addEventListener("click", async () => {
        if (!videoTrack) return;
        try {
            torchOn = !torchOn;
            await videoTrack.applyConstraints({ advanced: [{ torch: torchOn }] });
            btnTorch.setAttribute("aria-pressed", String(torchOn));
            btnTorch.textContent = torchOn ? "Flash: ON" : "Flash";
        } catch {
            torchOn = false;
        }
    });

    btnAutoOcr?.addEventListener("click", () => {
        autoOcrEnabled = !autoOcrEnabled;
        syncAutoOcrButton();
        if (running && autoOcrEnabled) {
            scheduleAutoOcr();
        } else if (autoOcrTimer) {
            clearTimeout(autoOcrTimer);
            autoOcrTimer = null;
        }
    });

    btnOrientLock?.addEventListener("click", () => {
        orientLockEnabled = !orientLockEnabled;
        if (orientLockEnabled && running) {
            lockScannerOrientation({ allowFullscreenFallback: true });
        } else {
            unlockScannerOrientation();
        }
    });

    btnReticle?.addEventListener("click", () => {
        verticalGuide = !verticalGuide;
        syncReticleGuide();
        setStatus(
            verticalGuide
                ? "Vertical guide active (auto-rotates 90° for sideways door-jamb stickers)."
                : "Horizontal guide active — scanning QR, barcodes & sticker text..."
        );
    });

    btnReadOcr?.addEventListener("click", () => runLiveOcrCycle({ thorough: true }));
    btnUseCandidate?.addEventListener("click", () => {
        if (pendingCandidateVin) {
            acceptVin(pendingCandidateVin, "Confirmed OCR");
        }
    });
}
