import { getActionUrl, getAuthToken, getClientId, getProxyOcrUrl, getProxyPdfUrl, getServiceUrl } from "./api.js";
import { attachSharedTabTimer } from "./timer.js";
import {
    OPTION_PRESETS,
    PRESET_BY_ID,
    findRawLineMatches,
    mergeSpanRanges,
    normalizeForMatch,
} from "./sticker-presets.js";

const PDFJS_CDN_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs";
const PDFJS_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
const FCA_MULTI_SERVER_ACTIONS = new Set([
    "chrysler_sticker",
    "chrysler_build_sheet",
    "jeep_build_sheet",
    "dodge_build_sheet",
]);

const params = new URLSearchParams(window.location.search);
const kind = params.get("kind") === "service" ? "service" : "action";
const targetId = params.get("id") || "";
const vin = (params.get("vin") || "").trim().toUpperCase();
const year = params.get("year") || "";
const make = params.get("make") || "";
const model = params.get("model") || "";
const trim = params.get("trim") || "";
function resolveInitialPdfUrl(searchParams) {
    const direct = (searchParams.get("pdf_url") || searchParams.get("url") || "").trim();
    if (direct) return direct;
    const sharedText = searchParams.get("text") || "";
    const match = sharedText.match(/https:\/\/[^\s<>"{}|\\^`[\]]+/i);
    return match ? match[0] : "";
}
const initialPdfUrl = resolveInitialPdfUrl(params);
const initialPdfOcr = params.get("ocr") === "1" || params.get("ocr") === "true";
const docTitle = params.get("title") || targetId.replace(/_/g, " ").toUpperCase() || "PDF Document";
let activeServer = (params.get("server") || "auto").toLowerCase();

const elTitle = document.getElementById("pdfDocTitle");
const elVinBadge = document.getElementById("pdfVinBadge");
const elTimerBadge = document.getElementById("pdfTimerBadge");
const elServerBadge = document.getElementById("pdfServerBadge");
const elCacheBadge = document.getElementById("pdfCacheBadge");
const elServerWrap = document.getElementById("pdfServerSwitchWrap");
const elServerSelect = document.getElementById("pdfServerSelect");
const elZoomLabel = document.getElementById("pdfZoomLabel");
const elPageCount = document.getElementById("pdfPageCount");
const elLoadingState = document.getElementById("pdfLoadingState");
const elLoadingMsg = document.getElementById("pdfLoadingMsg");
const elErrorState = document.getElementById("pdfErrorState");
const elErrorTitle = document.getElementById("pdfErrorTitle");
const elErrorDetail = document.getElementById("pdfErrorDetail");
const elErrorRawLink = document.getElementById("btnErrorRawLink");
const elErrorLocalPdf = document.getElementById("btnErrorLocalPdf");
const btnRetryPdf = document.getElementById("btnRetryPdf");
const elReadyState = document.getElementById("pdfReadyState");
const elDropOverlay = document.getElementById("pdfDropOverlay");
const elPagesContainer = document.getElementById("pdfPagesContainer");
const elShell = document.getElementById("pdfShell");
const elStage = document.getElementById("pdfStage");
const elInspector = document.getElementById("pdfInspector");
const elOptionInput = document.getElementById("pdfOptionInput");
const elPresetChips = document.getElementById("pdfPresetChips");
const elOptionResults = document.getElementById("pdfOptionResults");
const elExtractedText = document.getElementById("pdfExtractedText");
const elTextStats = document.getElementById("pdfTextStats");
const elInputLocalPdf = document.getElementById("inputLocalPdf");
const elFormLoadUrl = document.getElementById("formLoadPdfUrl");
const elInputPdfUrl = document.getElementById("inputPdfUrl");
const elChkUrlOcr = document.getElementById("chkUrlOcr");

const btnDownload = document.getElementById("btnDownloadPdf");
const btnPrint = document.getElementById("btnPrintPdf");
const btnRaw = document.getElementById("btnRawPdf");
const btnRunViewerOcr = document.getElementById("btnRunViewerOcr");
const btnMmrLink = document.getElementById("btnMmrLink");
const btnCopyText = document.getElementById("btnCopyPdfText");
const btnToggleInspector = document.getElementById("btnToggleInspector");
const btnHighlightAll = document.getElementById("btnHighlightAll");
const btnClearHighlights = document.getElementById("btnClearHighlights");

let currentPdfBytes = null;
let currentBlobUrl = null;
let currentPdfOcrApplied = false;
let isRunningViewerOcr = false;
let currentFilename = `${targetId || "document"}_${vin || "vin"}.pdf`;
let activeVin = /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : "";
let baseDocTitle = document.title;
let pdfDoc = null;
let zoomMode = "fit-width"; // "fit-width" | "fit-page" | "manual"
let currentScale = 1.2;
let rotationDeg = 0;
let extractedPages = []; // [{ pageNum, text, lines }]
let fullExtractedText = "";
let pdfjsLibPromise = null;
let renderGeneration = 0;
let highlightMode = "all"; // "all" | "solo" | "none"
let activeSoloPresetId = null;
let pageLineModels = []; // [{ pageNum, spans, lineText, charMap }]
let presetScanState = { totalHits: 0, matchedPresetCount: 0, countsById: {}, linesById: {} };
let sourceState = initialPdfUrl
    ? { mode: "url", url: initialPdfUrl, ocr: initialPdfOcr, localName: "", userTriggered: false }
    : { mode: targetId ? kind : "idle", url: "", ocr: false, localName: "", userTriggered: false };

if (elInputPdfUrl && initialPdfUrl) elInputPdfUrl.value = initialPdfUrl;
if (elChkUrlOcr && initialPdfOcr) elChkUrlOcr.checked = true;

function loadPdfJs() {
    if (!pdfjsLibPromise) {
        pdfjsLibPromise = import(PDFJS_CDN_URL).then((lib) => {
            lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
            return lib;
        });
    }
    return pdfjsLibPromise;
}

function buildBackendUrl(withWrapperFlag = false) {
    if (sourceState.mode === "url") {
        return getProxyPdfUrl(sourceState.url, sourceState.ocr);
    }
    const query = {
        vin,
        year,
        make,
        model,
        trim,
    };
    if (FCA_MULTI_SERVER_ACTIONS.has(targetId)) {
        query.server = activeServer;
    }
    if (withWrapperFlag) {
        query.wrap = "1";
    }
    if (sourceState.mode === "service") {
        const svcParams = {};
        if (targetId === "hyundai" && model) svcParams.model = model;
        if (withWrapperFlag) svcParams.wrap = "1";
        return getServiceUrl(targetId, vin, svcParams);
    }
    return getActionUrl(targetId, query);
}

const VIN_TRANSLIT = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
    J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
    S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

function isValidVinCheckDigit(candidate) {
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(candidate)) return false;
    let sum = 0;
    for (let i = 0; i < 17; i += 1) {
        const ch = candidate[i];
        const val = ch >= "0" && ch <= "9" ? Number(ch) : VIN_TRANSLIT[ch];
        if (val === undefined) return false;
        sum += val * VIN_WEIGHTS[i];
    }
    const rem = sum % 11;
    const expected = rem === 10 ? "X" : String(rem);
    return candidate[8] === expected;
}

export function detectVinFromPdf(text = "", filename = "") {
    if (filename) {
        const fnMatch = String(filename).toUpperCase().match(/(?:^|[^A-Z0-9])([A-HJ-NPR-Z0-9]{17})(?:[^A-Z0-9]|$)/);
        if (fnMatch?.[1] && /[A-Z]/.test(fnMatch[1]) && /\d/.test(fnMatch[1])) {
            return fnMatch[1];
        }
    }
    const upperText = String(text || "").toUpperCase();
    if (!upperText) return "";

    const labeledMatch = upperText.match(
        /(?:VIN|V\.I\.N\.|VEHICLE IDENTIFICATION(?:\s+NUMBER)?)\s*[:#-]?\s*([A-HJ-NPR-Z0-9]{17})\b/,
    );
    if (labeledMatch?.[1] && /[A-Z]/.test(labeledMatch[1]) && /\d/.test(labeledMatch[1])) {
        return labeledMatch[1];
    }

    const candidates = upperText.match(/\b[A-HJ-NPR-Z0-9]{17}\b/g) || [];
    let fallback = "";
    for (const cand of candidates) {
        if (!/[A-Z]/.test(cand) || !/\d/.test(cand)) continue;
        if (isValidVinCheckDigit(cand)) return cand;
        if (!fallback) fallback = cand;
    }
    return fallback;
}

function updateMmrLink(candidateVin) {
    const clean = String(candidateVin || "").trim().toUpperCase();
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(clean)) {
        activeVin = clean;
        elVinBadge.textContent = `VIN: ${activeVin}`;
        if (btnMmrLink) {
            btnMmrLink.href = getActionUrl("manheim_mmr", { vin: activeVin });
            btnMmrLink.title = `Open Manheim MMR lookup for ${activeVin}`;
            btnMmrLink.classList.remove("is-hidden");
        }
        return;
    }
    activeVin = "";
    if (btnMmrLink) {
        btnMmrLink.href = "#";
        btnMmrLink.classList.add("is-hidden");
    }
}

const sharedTabTimer = attachSharedTabTimer({
    getBaseTitle: () => baseDocTitle,
    onRender: ({ running, expired, hudStr }) => {
        if (!elTimerBadge) return;
        if (!running) {
            elTimerBadge.classList.add("is-hidden");
            elTimerBadge.classList.remove("hud-badge-warn");
            elTimerBadge.classList.add("hud-badge-info");
            elTimerBadge.textContent = "";
            return;
        }
        elTimerBadge.textContent = expired ? `🔔 +${hudStr}` : `⏱ ${hudStr}`;
        elTimerBadge.classList.remove("is-hidden");
        elTimerBadge.classList.toggle("hud-badge-warn", expired);
        elTimerBadge.classList.toggle("hud-badge-info", !expired);
    },
});

function setDocumentTitle(nextTitle) {
    baseDocTitle = String(nextTitle || "LINKS_AI // PDF Document Viewer");
    sharedTabTimer.refreshTitle();
}

function resolveDirectOpenUrl() {
    if (sourceState.mode === "url" && sourceState.url) return sourceState.url;
    if (sourceState.mode === "local") return currentBlobUrl || "#";
    return targetId ? buildBackendUrl(false) : "#";
}

function initHeader() {
    if (sourceState.mode === "local") {
        const name = sourceState.localName || "Local PDF";
        elTitle.textContent = name;
        setDocumentTitle(`${name} // LINKS_AI`);
        elVinBadge.textContent = "LOCAL PDF";
        updateMmrLink(detectVinFromPdf("", name));
        elServerWrap.classList.add("is-hidden");
        btnRaw.href = currentBlobUrl || "#";
        return;
    }
    if (sourceState.mode === "url") {
        let hostLabel = "DIRECT PDF URL";
        try {
            hostLabel = new URL(sourceState.url).hostname;
        } catch {
            // Keep default label
        }
        elTitle.textContent = `Direct PDF — ${hostLabel}`;
        setDocumentTitle(`${hostLabel} // LINKS_AI`);
        elVinBadge.textContent = sourceState.ocr ? "URL + OCR" : "DIRECT URL";
        updateMmrLink(detectVinFromPdf("", sourceState.url));
        elServerWrap.classList.add("is-hidden");
        btnRaw.href = sourceState.ocr ? buildBackendUrl(false) : sourceState.url;
        elErrorRawLink.href = sourceState.url;
        return;
    }

    const veh = [year, make, model].filter(Boolean).join(" ");
    elTitle.textContent = veh ? `${docTitle} — ${veh}` : docTitle;
    setDocumentTitle(vin ? `${docTitle} (${vin}) // LINKS_AI` : `${docTitle} // LINKS_AI`);
    elVinBadge.textContent = vin ? `VIN: ${vin}` : "PDF DOCUMENT";
    updateMmrLink(vin);

    if (FCA_MULTI_SERVER_ACTIONS.has(targetId)) {
        elServerWrap.classList.remove("is-hidden");
        if (elServerSelect) elServerSelect.value = activeServer;
        if (targetId !== "chrysler_sticker") {
            elServerSelect?.querySelector("option[value='alfa']")?.remove();
        }
    }

    const rawUrl = resolveDirectOpenUrl();
    btnRaw.href = rawUrl;
    elErrorRawLink.href = rawUrl;
}

function showReadyState() {
    elLoadingState.classList.add("is-hidden");
    elErrorState.classList.add("is-hidden");
    elReadyState?.classList.remove("is-hidden");
    elPagesContainer.replaceChildren();
    elTitle.textContent = "PDF & Option Analyzer";
    elVinBadge.textContent = vin ? `VIN: ${vin}` : "LOCAL / URL";
    updateMmrLink(vin);
}

function showLoading(msg) {
    elLoadingMsg.textContent = msg;
    elLoadingState.classList.remove("is-hidden");
    elErrorState.classList.add("is-hidden");
    elReadyState?.classList.add("is-hidden");
    elPagesContainer.replaceChildren();
}

function showError(title, detail, { blockedDirectUrl = false, hideRawLink = false } = {}) {
    elLoadingState.classList.add("is-hidden");
    elReadyState?.classList.add("is-hidden");
    elErrorTitle.textContent = title;
    elErrorDetail.textContent = detail;
    elErrorState.classList.remove("is-hidden");
    const directUrl = resolveDirectOpenUrl();
    btnRaw.href = sourceState.mode === "url" && sourceState.ocr ? buildBackendUrl(false) : directUrl;
    elErrorRawLink.href = directUrl;
    elErrorRawLink.classList.toggle("is-hidden", hideRawLink || directUrl === "#");

    if (blockedDirectUrl && sourceState.mode === "url" && sourceState.url) {
        elErrorRawLink.textContent = "1. Open / Save PDF ↗";
        elErrorRawLink.classList.add("hud-btn-primary");
        btnRetryPdf?.classList.remove("hud-btn-primary");
        elErrorLocalPdf?.classList.remove("is-hidden");
    } else {
        elErrorRawLink.textContent = "Open Direct URL";
        elErrorRawLink.classList.remove("hud-btn-primary");
        btnRetryPdf?.classList.add("hud-btn-primary");
        elErrorLocalPdf?.classList.add("is-hidden");
    }
}

function clearBlobUrl() {
    if (currentBlobUrl) {
        URL.revokeObjectURL(currentBlobUrl);
        currentBlobUrl = null;
    }
}

function parseFilename(disposition) {
    if (!disposition) return;
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^\";]+)/i);
    if (match?.[1]) {
        currentFilename = decodeURIComponent(match[1].replace(/\"/g, "").trim());
    }
}

function getAvailableStageSize() {
    const style = window.getComputedStyle(elStage);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padTop = parseFloat(style.paddingTop) || 0;
    const width = Math.max(280, elStage.clientWidth - padX - 4);
    const stageRect = elStage.getBoundingClientRect();
    // Account for toolbar/source bar above stage, stage top padding, page header bar (~28px), and bottom breathing room
    const visibleHeight = Math.max(240, window.innerHeight - Math.max(0, stageRect.top) - padTop - 44);
    return { width, height: visibleHeight };
}

function computeFitWidthScale(page) {
    const baseViewport = page.getViewport({ scale: 1, rotation: rotationDeg });
    const { width } = getAvailableStageSize();
    return Math.max(0.4, Math.min(4.5, width / baseViewport.width));
}

function computeFitPageScale(page) {
    const baseViewport = page.getViewport({ scale: 1, rotation: rotationDeg });
    const { width, height } = getAvailableStageSize();
    const fitScale = Math.min(width / baseViewport.width, height / baseViewport.height);
    return Math.max(0.3, Math.min(4.5, fitScale));
}

async function renderAllPages(pdfjsLib) {
    if (!pdfDoc) return;
    const gen = ++renderGeneration;
    elPagesContainer.replaceChildren();
    pageLineModels = [];

    const firstPage = await pdfDoc.getPage(1);
    if (gen !== renderGeneration) return;
    let scale = currentScale;
    if (zoomMode === "fit-width") {
        scale = computeFitWidthScale(firstPage);
    } else if (zoomMode === "fit-page") {
        scale = computeFitPageScale(firstPage);
    }
    currentScale = scale;
    const pct = Math.round(scale * 100);
    elZoomLabel.textContent =
        zoomMode === "fit-width" ? `WIDTH (${pct}%)`
            : zoomMode === "fit-page" ? `FIT (${pct}%)`
                : `${pct}%`;

    const baseDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const maxCanvasPixels = 16000000;

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
        if (gen !== renderGeneration) return;
        const page = pageNum === 1 ? firstPage : await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale, rotation: rotationDeg });
        const rawPixels = viewport.width * viewport.height * baseDpr * baseDpr;
        const dpr = rawPixels > maxCanvasPixels
            ? Math.max(1, baseDpr * Math.sqrt(maxCanvasPixels / rawPixels))
            : baseDpr;

        const card = document.createElement("div");
        card.className = "hud-pdf-page-card";
        card.dataset.page = String(pageNum);
        card.style.width = `${Math.floor(viewport.width)}px`;

        const pageHdr = document.createElement("div");
        pageHdr.className = "hud-pdf-page-hdr";
        pageHdr.textContent = `PAGE ${pageNum} / ${pdfDoc.numPages}`;

        const canvasWrap = document.createElement("div");
        canvasWrap.className = "hud-pdf-canvas-wrap";
        canvasWrap.style.width = `${Math.floor(viewport.width)}px`;
        canvasWrap.style.height = `${Math.floor(viewport.height)}px`;
        canvasWrap.style.setProperty("--scale-factor", String(scale));

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);

        const textLayerDiv = document.createElement("div");
        textLayerDiv.className = "textLayer";
        textLayerDiv.style.setProperty("--scale-factor", String(scale));

        canvasWrap.append(canvas, textLayerDiv);
        card.append(pageHdr, canvasWrap);
        elPagesContainer.appendChild(card);

        await page.render({ canvasContext: ctx, viewport }).promise;
        if (gen !== renderGeneration) return;

        // Build selectable + searchable PDF.js text layer
        const textContent = await page.getTextContent();
        if (pdfjsLib.TextLayer) {
            const tl = new pdfjsLib.TextLayer({
                textContentSource: textContent,
                container: textLayerDiv,
                viewport,
            });
            await tl.render();
        }
        pageLineModels.push(...buildPageLineModels(pageNum, textLayerDiv));
    }

    scanDocumentPresets();
    applyDocumentHighlights();
    renderPresetChips();
    renderOptionDrawer();
}

/**
 * Extract structured plain text from every page cleanly so Phase 2 option analysis
 * and instant keyword checks share a single normalized representation.
 */
async function extractAllText() {
    if (!pdfDoc) return;
    extractedPages = [];
    for (let p = 1; p <= pdfDoc.numPages; p += 1) {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const lines = [];
        let curLine = [];
        let lastY = null;
        for (const item of content.items) {
            const str = item.str || "";
            if (!str.trim()) {
                if (item.hasEOL && curLine.length) {
                    lines.push(curLine.join(" ").replace(/\s+/g, " ").trim());
                    curLine = [];
                }
                continue;
            }
            const y = item.transform?.[5];
            if (lastY !== null && typeof y === "number" && Math.abs(y - lastY) > 4 && curLine.length) {
                lines.push(curLine.join(" ").replace(/\s+/g, " ").trim());
                curLine = [];
            }
            curLine.push(str);
            lastY = y;
        }
        if (curLine.length) {
            lines.push(curLine.join(" ").replace(/\s+/g, " ").trim());
        }
        extractedPages.push({
            pageNum: p,
            lines: lines.filter(Boolean),
            text: lines.join("\n"),
        });
    }

    fullExtractedText = extractedPages
        .map((p) => (extractedPages.length > 1 ? `--- PAGE ${p.pageNum} ---\n${p.text}` : p.text))
        .join("\n\n");

    elExtractedText.value = fullExtractedText || "(No embedded text layer detected — image-only PDF)";
    elTextStats.textContent = `Extracted ${extractedPages.reduce((acc, p) => acc + p.lines.length, 0)} lines across ${extractedPages.length} page(s)`;
    btnCopyText.disabled = !fullExtractedText;
    syncViewerOcrButton();

    if (!activeVin) {
        const detected = detectVinFromPdf(fullExtractedText, currentFilename);
        if (detected) updateMmrLink(detected);
    }

    if (elOptionInput.value.trim()) {
        runOptionAnalysis(elOptionInput.value);
    }
}

function buildPageLineModels(pageNum, textLayerDiv) {
    const spans = Array.from(textLayerDiv.querySelectorAll("span")).filter(
        (sp) => !sp.querySelector("span") && (sp.textContent || "").length > 0,
    );
    if (!spans.length) return [];

    const layerRect = textLayerDiv.getBoundingClientRect();
    const measured = spans.map((sp) => {
        sp.dataset.rawText = sp.textContent || "";
        const rect = sp.getBoundingClientRect();
        const valid = rect.height > 0 && layerRect.width > 0;
        const left = valid ? rect.left - layerRect.left : parseFloat(sp.style.left || "0") * 10;
        const top = valid ? rect.top - layerRect.top : parseFloat(sp.style.top || "0") * 10;
        const height = valid ? rect.height : 12;
        const right = valid ? rect.right - layerRect.left : left + sp.dataset.rawText.length * 6;
        return { sp, left, top, right, height };
    });

    // Group spans into horizontal visual rows, then split multi-column gaps within each row
    measured.sort((a, b) => (Math.abs(a.top - b.top) <= 4 ? a.left - b.left : a.top - b.top));
    const rows = [];
    for (const item of measured) {
        const lastRow = rows[rows.length - 1];
        if (!lastRow) {
            rows.push([item]);
            continue;
        }
        const ref = lastRow[0];
        const tol = Math.max(4, Math.min(ref.height, item.height) * 0.48);
        if (Math.abs(item.top - ref.top) <= tol) {
            lastRow.push(item);
        } else {
            rows.push([item]);
        }
    }

    const models = [];
    for (const row of rows) {
        row.sort((a, b) => a.left - b.left);
        const colSegments = [];
        for (const item of row) {
            const curSeg = colSegments[colSegments.length - 1];
            if (!curSeg) {
                colSegments.push([item]);
                continue;
            }
            const prev = curSeg[curSeg.length - 1];
            const gap = item.left - prev.right;
            const colThreshold = Math.max(26, Math.min(prev.height, item.height) * 2.4);
            if (gap > colThreshold) {
                colSegments.push([item]);
            } else {
                curSeg.push(item);
            }
        }

        for (const seg of colSegments) {
            let lineText = "";
            const charMap = [];
            for (const item of seg) {
                const raw = item.sp.dataset.rawText || "";
                if (!raw) continue;
                if (
                    lineText.length > 0
                    && !/\s$/.test(lineText)
                    && !/^\s/.test(raw)
                ) {
                    lineText += " ";
                    charMap.push({ sp: null, localIdx: -1 });
                }
                for (let idx = 0; idx < raw.length; idx += 1) {
                    lineText += raw[idx];
                    charMap.push({ sp: item.sp, localIdx: idx });
                }
            }
            const cleanLine = lineText.replace(/\s+/g, " ").trim();
            if (cleanLine) {
                models.push({
                    pageNum,
                    spans: seg.map((s) => s.sp),
                    lineText,
                    cleanLine,
                    charMap,
                });
            }
        }
    }
    return models;
}

function scanDocumentPresets() {
    const countsById = {};
    const linesById = {};
    for (const preset of OPTION_PRESETS) {
        countsById[preset.id] = 0;
        linesById[preset.id] = [];
    }

    const allPresetIds = new Set(OPTION_PRESETS.map((p) => p.id));
    for (const model of pageLineModels) {
        const hits = findRawLineMatches(model.lineText, { activePresetIds: allPresetIds });
        if (!hits.length) continue;
        const perPresetSeenOnLine = new Map();
        for (const hit of hits) {
            if (!perPresetSeenOnLine.has(hit.presetId)) {
                perPresetSeenOnLine.set(hit.presetId, {
                    pageNum: model.pageNum,
                    lineText: model.cleanLine,
                    preferred: hit.preferred,
                    spans: model.spans,
                    anchorSpan: model.spans[0],
                    hitCount: 0,
                });
            }
            perPresetSeenOnLine.get(hit.presetId).hitCount += 1;
        }
        for (const [presetId, entry] of perPresetSeenOnLine.entries()) {
            countsById[presetId] += entry.hitCount;
            linesById[presetId].push(entry);
        }
    }

    // For Wheel Size, sort wheel-context lines (wheel/alloy/forged/etc.) first
    if (linesById.wheel_size?.length) {
        linesById.wheel_size.sort((a, b) => Number(b.preferred) - Number(a.preferred));
    }

    let totalHits = 0;
    let matchedPresetCount = 0;
    for (const preset of OPTION_PRESETS) {
        const count = countsById[preset.id] || 0;
        totalHits += count;
        if (count > 0) matchedPresetCount += 1;
    }

    presetScanState = { totalHits, matchedPresetCount, countsById, linesById };
    if (btnHighlightAll) {
        btnHighlightAll.textContent = `Highlight All (${totalHits})`;
    }
    if (btnToggleInspector) {
        btnToggleInspector.textContent = matchedPresetCount > 0
            ? `Search / Options (${matchedPresetCount})`
            : "Search / Options";
    }
}

function restoreSpanText(span) {
    if (!span.dataset.highlighted) return;
    span.textContent = span.dataset.rawText ?? span.textContent;
    delete span.dataset.highlighted;
}

function applyDocumentHighlights() {
    elPagesContainer.querySelectorAll(".textLayer span[data-highlighted='1']").forEach(restoreSpanText);

    let activePresetIds = new Set();
    if (highlightMode === "all") {
        activePresetIds = new Set(OPTION_PRESETS.map((p) => p.id));
    } else if (highlightMode === "solo" && activeSoloPresetId) {
        activePresetIds = new Set([activeSoloPresetId]);
    }
    const searchTerms = parseOptionTerms(elOptionInput.value);
    if (!activePresetIds.size && !searchTerms.length) return;

    const spanRanges = new Map();
    for (const model of pageLineModels) {
        const hits = findRawLineMatches(model.lineText, { activePresetIds, searchTerms });
        if (!hits.length) continue;

        for (const hit of hits) {
            let curSpan = null;
            let curStart = -1;
            let curEnd = -1;
            const flushRange = () => {
                if (!curSpan || curStart < 0 || curEnd <= curStart) return;
                let list = spanRanges.get(curSpan);
                if (!list) {
                    list = [];
                    spanRanges.set(curSpan, list);
                }
                list.push({
                    start: curStart,
                    end: curEnd,
                    label: hit.label,
                    category: hit.category,
                    priority: hit.priority,
                });
            };

            for (let i = hit.start; i < hit.end && i < model.charMap.length; i += 1) {
                const entry = model.charMap[i];
                if (!entry || !entry.sp) {
                    flushRange();
                    curSpan = null;
                    curStart = -1;
                    curEnd = -1;
                    continue;
                }
                if (entry.sp === curSpan && entry.localIdx === curEnd) {
                    curEnd += 1;
                } else {
                    flushRange();
                    curSpan = entry.sp;
                    curStart = entry.localIdx;
                    curEnd = entry.localIdx + 1;
                }
            }
            flushRange();
        }
    }

    for (const [span, rawRanges] of spanRanges.entries()) {
        const rawText = span.dataset.rawText ?? span.textContent ?? "";
        const merged = mergeSpanRanges(rawRanges);
        if (!merged.length) continue;

        const frag = document.createDocumentFragment();
        let cursor = 0;
        for (const seg of merged) {
            if (seg.start > cursor) {
                frag.appendChild(document.createTextNode(rawText.slice(cursor, seg.start)));
            }
            const mark = document.createElement("mark");
            mark.className = `hud-opt-mark hud-opt-cat-${seg.category}`;
            mark.title = seg.labels.join(" · ");
            mark.textContent = rawText.slice(seg.start, seg.end);
            frag.appendChild(mark);
            cursor = seg.end;
        }
        if (cursor < rawText.length) {
            frag.appendChild(document.createTextNode(rawText.slice(cursor)));
        }
        span.replaceChildren(frag);
        span.dataset.highlighted = "1";
    }
}

function renderPresetChips() {
    if (!elPresetChips) return;
    elPresetChips.replaceChildren();

    if (btnHighlightAll) {
        btnHighlightAll.classList.toggle("is-active", highlightMode === "all");
        btnHighlightAll.setAttribute("aria-pressed", String(highlightMode === "all"));
    }

    for (const preset of OPTION_PRESETS) {
        const count = presetScanState.countsById[preset.id] || 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hud-chip hud-chip-cat";
        if (count === 0) btn.classList.add("is-empty");
        if (highlightMode === "solo" && activeSoloPresetId === preset.id) {
            btn.classList.add("is-solo");
        }
        btn.dataset.presetId = preset.id;
        btn.setAttribute("aria-pressed", String(highlightMode === "solo" && activeSoloPresetId === preset.id));

        const dot = document.createElement("span");
        dot.className = "hud-chip-dot";
        dot.dataset.cat = preset.category;

        const labelEl = document.createElement("span");
        labelEl.textContent = preset.label;

        const countEl = document.createElement("span");
        countEl.className = "hud-chip-count";
        countEl.textContent = String(count);

        btn.append(dot, labelEl, countEl);
        elPresetChips.appendChild(btn);
    }
}

function jumpToPdfAnchor(entry) {
    if (!entry) return;
    const spans = entry.spans || (entry.anchorSpan ? [entry.anchorSpan] : []);
    const marks = spans.flatMap((sp) => Array.from(sp.querySelectorAll(".hud-opt-mark")));
    const targetEl = marks[0] || entry.anchorSpan || elPagesContainer.querySelector(`.hud-pdf-page-card[data-page="${entry.pageNum}"]`);
    targetEl?.scrollIntoView({ behavior: "smooth", block: "center" });
    marks.forEach((m) => {
        m.classList.remove("is-jump-pulse");
        void m.offsetWidth;
        m.classList.add("is-jump-pulse");
        setTimeout(() => m.classList.remove("is-jump-pulse"), 1400);
    });
}

function renderOptionDrawer() {
    elOptionResults.replaceChildren();
    const queryInput = elOptionInput.value;
    const searchResults = queryInput.trim() ? analyzePdfOptions(extractedPages, queryInput) : [];

    for (const res of searchResults) {
        const card = document.createElement("div");
        card.className = `hud-pdf-opt-item ${res.found ? "is-found" : "is-missing"}`;

        const head = document.createElement("div");
        head.className = "hud-pdf-opt-head";
        const name = document.createElement("span");
        name.textContent = `Search: ${res.term}`;
        const badge = document.createElement("span");
        badge.className = `hud-badge ${res.found ? "hud-badge-ok" : "hud-badge-muted"}`;
        badge.textContent = res.found ? `FOUND (${res.count})` : "NOT FOUND";
        head.append(name, badge);
        card.appendChild(head);

        res.matches.forEach((m) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "hud-pdf-opt-snippet";
            btn.textContent = `P.${m.pageNum}: ${m.line}`;
            btn.addEventListener("click", () => {
                const normTerm = normalizeForMatch(res.term).toLowerCase();
                const matchModel = pageLineModels.find(
                    (lm) => lm.pageNum === m.pageNum && normalizeForMatch(lm.cleanLine).toLowerCase().includes(normTerm),
                );
                jumpToPdfAnchor(matchModel ? { pageNum: m.pageNum, spans: matchModel.spans, anchorSpan: matchModel.spans[0] } : { pageNum: m.pageNum });
            });
            card.appendChild(btn);
        });
        elOptionResults.appendChild(card);
    }

    if (highlightMode === "solo" && activeSoloPresetId) {
        const preset = PRESET_BY_ID[activeSoloPresetId];
        const lines = presetScanState.linesById[activeSoloPresetId] || [];
        const card = document.createElement("div");
        card.className = `hud-pdf-opt-item ${lines.length ? "is-found" : "is-missing"}`;
        card.dataset.cat = preset.category;

        const head = document.createElement("div");
        head.className = "hud-pdf-opt-head";
        const titleEl = document.createElement("span");
        titleEl.textContent = `${preset.label} (Solo — click chip again for All)`;
        const badge = document.createElement("span");
        badge.className = `hud-badge ${lines.length ? "hud-badge-ok" : "hud-badge-muted"}`;
        badge.textContent = `${presetScanState.countsById[preset.id] || 0} HIT(S)`;
        head.append(titleEl, badge);
        card.appendChild(head);

        if (!lines.length) {
            const empty = document.createElement("div");
            empty.className = "text-muted-hud";
            empty.textContent = `No ${preset.label} mentions found on this PDF.`;
            card.appendChild(empty);
        } else {
            lines.forEach((entry) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "hud-pdf-opt-snippet";
                btn.textContent = `P.${entry.pageNum}: ${entry.lineText}`;
                btn.addEventListener("click", () => jumpToPdfAnchor(entry));
                card.appendChild(btn);
            });
        }
        elOptionResults.appendChild(card);
        return;
    }

    if (highlightMode === "all") {
        const detected = OPTION_PRESETS.filter((p) => (presetScanState.countsById[p.id] || 0) > 0);
        if (!detected.length && !searchResults.length) {
            const empty = document.createElement("div");
            empty.className = "text-muted-hud";
            empty.textContent = currentPdfOcrApplied
                ? "No standard vehicle options detected in this PDF's text layer."
                : "No standard vehicle options detected in this PDF's text layer (click Run OCR in the toolbar for scanned/image-only stickers).";
            elOptionResults.appendChild(empty);
            return;
        }
        for (const preset of detected) {
            const lines = presetScanState.linesById[preset.id] || [];
            const card = document.createElement("div");
            card.className = "hud-pdf-opt-item is-found";
            card.dataset.cat = preset.category;

            const head = document.createElement("div");
            head.className = "hud-pdf-opt-head";
            const name = document.createElement("span");
            name.textContent = preset.label;
            const badge = document.createElement("span");
            badge.className = "hud-badge hud-badge-ok";
            badge.textContent = `${presetScanState.countsById[preset.id]} HIT(S)`;
            head.append(name, badge);
            card.appendChild(head);

            lines.slice(0, 4).forEach((entry) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "hud-pdf-opt-snippet";
                btn.textContent = `P.${entry.pageNum}: ${entry.lineText}`;
                btn.addEventListener("click", () => jumpToPdfAnchor(entry));
                card.appendChild(btn);
            });
            elOptionResults.appendChild(card);
        }
        return;
    }

    if (!searchResults.length) {
        const empty = document.createElement("div");
        empty.className = "text-muted-hud";
        empty.textContent = "Highlights cleared. Click Highlight All, solo a preset chip, or type keywords above.";
        elOptionResults.appendChild(empty);
    }
}

function parseOptionTerms(raw) {
    return String(raw || "")
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
}

/**
 * Analyze extracted PDF lines against one or more free-text option/package keywords.
 */
export function analyzePdfOptions(pages, queryInput) {
    const terms = parseOptionTerms(queryInput);
    return terms.map((term) => {
        const needle = normalizeForMatch(term).toLowerCase();
        const matches = [];
        for (const page of pages) {
            for (const line of page.lines) {
                if (normalizeForMatch(line).toLowerCase().includes(needle)) {
                    matches.push({ pageNum: page.pageNum, line });
                }
            }
        }
        return {
            term,
            found: matches.length > 0,
            count: matches.length,
            matches: matches.slice(0, 8),
        };
    });
}

function runOptionAnalysis(queryInput) {
    applyDocumentHighlights();
    renderOptionDrawer();
}

function renderIframeFallback(blob) {
    clearBlobUrl();
    currentBlobUrl = URL.createObjectURL(blob);
    const frame = document.createElement("iframe");
    frame.src = `${currentBlobUrl}#toolbar=1`;
    frame.className = "hud-pdf-fallback-frame";
    frame.title = docTitle;
    elPagesContainer.replaceChildren(frame);
    elPageCount.textContent = "Native PDF View";
    elExtractedText.value = "PDF rendered via native browser fallback (text extractor unavailable).";
}

function syncViewerOcrButton() {
    if (!btnRunViewerOcr) return;
    const hasPdf = Boolean(currentPdfBytes && currentPdfBytes.length > 0);
    btnRunViewerOcr.disabled = !hasPdf || isRunningViewerOcr;
    if (isRunningViewerOcr) {
        btnRunViewerOcr.textContent = "OCR Running...";
        btnRunViewerOcr.classList.remove("hud-btn-secondary");
        return;
    }
    if (currentPdfOcrApplied) {
        btnRunViewerOcr.textContent = "OCR Applied ✓";
        btnRunViewerOcr.classList.remove("hud-btn-secondary");
        btnRunViewerOcr.title = "OCR already applied to this PDF — click to run again";
        return;
    }
    const sparseText = hasPdf && fullExtractedText.trim().length < 250;
    btnRunViewerOcr.textContent = sparseText ? "Run OCR ⚡" : "Run OCR";
    btnRunViewerOcr.classList.toggle("hud-btn-secondary", sparseText);
    btnRunViewerOcr.title = sparseText
        ? "Low or no searchable text detected — click to run OCR and auto-highlight vehicle options"
        : "Run server-side OCR on the currently open PDF to enable text selection & option highlighting";
}

async function runOcrOnCurrentPdf() {
    if (!currentPdfBytes || isRunningViewerOcr) return;
    isRunningViewerOcr = true;
    syncViewerOcrButton();

    const prevTitle = elTitle.textContent;
    const prevBytes = currentPdfBytes;
    showLoading("Running Tesseract OCR on current PDF (up to ~15s)...");
    btnDownload.disabled = true;
    btnPrint.disabled = true;

    const ocrUrl = getProxyOcrUrl(currentFilename || "document.pdf");
    const headers = {
        "Content-Type": "application/pdf",
        "X-Client-Id": getClientId(),
    };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
        const resp = await fetch(ocrUrl, {
            method: "POST",
            headers,
            body: prevBytes,
        });
        const contentType = (resp.headers.get("content-type") || "").toLowerCase();
        if (!resp.ok) {
            let detail = `OCR request returned HTTP ${resp.status}.`;
            if (contentType.includes("application/json")) {
                const payload = await resp.json().catch(() => null);
                if (payload?.detail) detail = payload.detail;
            }
            throw new Error(detail);
        }

        const cacheState = resp.headers.get("x-cache");
        if (cacheState) {
            elCacheBadge.textContent = `CACHE: ${cacheState}`;
            elCacheBadge.classList.remove("is-hidden");
        }
        elServerBadge.textContent = "SERVER: OCR";
        elServerBadge.classList.remove("is-hidden");

        const buffer = await resp.arrayBuffer();
        const ocrBytes = new Uint8Array(buffer);
        currentPdfOcrApplied = true;
        isRunningViewerOcr = false;
        await renderPdfBuffer(ocrBytes);
        if (sourceState.mode !== "local") {
            btnRaw.href = currentBlobUrl || btnRaw.href;
        }
        syncViewerOcrButton();
    } catch (err) {
        isRunningViewerOcr = false;
        elTitle.textContent = prevTitle;
        await renderPdfBuffer(prevBytes);
        syncViewerOcrButton();
        elTextStats.textContent = `OCR failed: ${err?.message || "unable to process PDF"}`;
    }
}

async function renderPdfBuffer(bytes) {
    currentPdfBytes = bytes;
    const blob = new Blob([currentPdfBytes], { type: "application/pdf" });
    clearBlobUrl();
    currentBlobUrl = URL.createObjectURL(blob);
    if (sourceState.mode === "local") {
        btnRaw.href = currentBlobUrl;
    }
    btnDownload.disabled = false;
    btnPrint.disabled = false;
    syncViewerOcrButton();

    try {
        showLoading("Rendering PDF & auto-highlighting vehicle options...");
        const pdfjsLib = await loadPdfJs();
        // Pass a copy because PDF.js transfers the buffer to its Web Worker
        pdfDoc = await pdfjsLib.getDocument({ data: currentPdfBytes.slice() }).promise;
        elPageCount.textContent = `Pages: ${pdfDoc.numPages}`;
        elLoadingState.classList.add("is-hidden");
        elReadyState?.classList.add("is-hidden");
        await renderAllPages(pdfjsLib);
        await extractAllText();
    } catch (renderErr) {
        console.warn("PDF.js canvas render fell back to native viewer:", renderErr);
        elLoadingState.classList.add("is-hidden");
        renderIframeFallback(blob);
    }
}

async function loadLocalPdfFile(file) {
    if (!file) return;
    const isPdfExt = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    if (!isPdfExt && file.type) {
        showError("Unsupported File", `"${file.name}" does not look like a PDF file.`);
        return;
    }

    sourceState = { mode: "local", url: "", ocr: false, localName: file.name || "local.pdf" };
    currentFilename = file.name || "local.pdf";
    currentPdfOcrApplied = false;
    rotationDeg = 0;
    zoomMode = "fit-width";
    elServerBadge.classList.add("is-hidden");
    elCacheBadge.classList.add("is-hidden");
    initHeader();
    showLoading(`Reading ${currentFilename}...`);

    try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const headerText = new TextDecoder("ascii").decode(bytes.subarray(0, 16)).trimStart();
        if (!headerText.startsWith("%PDF-")) {
            showError("Invalid PDF File", `"${file.name}" is missing a valid %PDF- file header.`);
            return;
        }
        await renderPdfBuffer(bytes);
    } catch (err) {
        showError("Local File Error", err?.message || "Could not read the selected PDF file.");
    }
}

async function fetchAndRenderPdf() {
    if (sourceState.mode === "idle" || (!targetId && sourceState.mode !== "url")) {
        showReadyState();
        return;
    }
    if (sourceState.mode === "local") return;

    initHeader();
    const runningOcr = sourceState.mode === "url" ? sourceState.ocr : targetId.endsWith("_ocr");
    currentPdfOcrApplied = runningOcr;
    showLoading(
        runningOcr
            ? "Fetching PDF & running OCR (up to ~15s on first lookup)..."
            : "Fetching PDF document...",
    );
    btnDownload.disabled = true;
    btnPrint.disabled = true;
    elServerBadge.classList.add("is-hidden");
    elCacheBadge.classList.add("is-hidden");

    const fetchUrl = buildBackendUrl(true);
    const headers = {
        "X-Client-Id": getClientId(),
        "X-Pdf-Wrapper": "1",
    };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
        const resp = await fetch(fetchUrl, { method: "GET", headers });
        const contentType = (resp.headers.get("content-type") || "").toLowerCase();

        const serverUsed = resp.headers.get("x-provider-server");
        if (serverUsed) {
            elServerBadge.textContent = `SERVER: ${serverUsed.toUpperCase()}`;
            elServerBadge.classList.remove("is-hidden");
        }
        const cacheState = resp.headers.get("x-cache");
        if (cacheState) {
            elCacheBadge.textContent = `CACHE: ${cacheState}`;
            elCacheBadge.classList.remove("is-hidden");
        }
        parseFilename(resp.headers.get("content-disposition"));
        if (!activeVin) {
            const fnVin = detectVinFromPdf("", currentFilename);
            if (fnVin) updateMmrLink(fnVin);
        }

        if (!resp.ok) {
            let detail = `Lookup returned HTTP ${resp.status}.`;
            if (contentType.includes("application/json")) {
                const payload = await resp.json().catch(() => null);
                if (payload?.detail) detail = payload.detail;
            }
            if (sourceState.mode === "url" && (resp.status === 403 || resp.status === 401) && sourceState.url) {
                let openedTab = false;
                if (sourceState.userTriggered) {
                    try {
                        openedTab = Boolean(window.open(sourceState.url, "_blank", "noopener"));
                    } catch {
                        openedTab = false;
                    }
                    sourceState.userTriggered = false;
                }
                const guidance = openedTab
                    ? "This site blocks server-side fetching (HTTP 403), so the PDF link was opened directly in a new tab. Save it there, then click '2. Open Saved PDF' or drag & drop the saved file here."
                    : "This site blocks server-side fetching (HTTP 403). Click '1. Open / Save PDF' to view/save it in your browser, then click '2. Open Saved PDF' (or drag & drop the file here) to auto-highlight options.";
                showError("Open Directly in Browser", guidance, { blockedDirectUrl: true });
                return;
            }
            const isNotFound = resp.status === 404;
            const title = isNotFound
                ? (sourceState.mode === "url" ? "Document Not Found" : "Window Sticker Not Available")
                : "PDF Lookup Failed";
            showError(title, detail, { hideRawLink: isNotFound && sourceState.mode !== "url" });
            return;
        }

        if (contentType.includes("application/json")) {
            const payload = await resp.json();
            if (payload?.kind === "redirect" && payload.url) {
                showLoading("Redirecting to direct provider document...");
                window.location.replace(payload.url);
                return;
            }
            showError("Unexpected Response", payload?.detail || "Endpoint returned JSON instead of a PDF.");
            return;
        }

        const buffer = await resp.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const pdfHead = new TextDecoder("ascii").decode(bytes.subarray(0, 16)).trimStart();
        if (!pdfHead.startsWith("%PDF-")) {
            const title = sourceState.mode === "url" ? "Document Not Found" : "Window Sticker Not Available";
            showError(
                title,
                "No valid window sticker PDF was returned for this VIN.",
                { hideRawLink: sourceState.mode !== "url" },
            );
            return;
        }
        await renderPdfBuffer(bytes);
    } catch (err) {
        showError("Connection Error", err?.message || "Could not load the PDF document.");
    }
}

elInputLocalPdf?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadLocalPdfFile(file);
    e.target.value = "";
});

elFormLoadUrl?.addEventListener("submit", (e) => {
    e.preventDefault();
    const rawUrl = (elInputPdfUrl?.value || "").trim();
    if (!rawUrl) {
        showError("Missing URL", "Paste a valid https:// PDF URL before clicking Load PDF URL.");
        return;
    }
    if (!rawUrl.toLowerCase().startsWith("https://")) {
        showError("Invalid URL Scheme", "Only https:// PDF URLs are supported.");
        return;
    }
    rotationDeg = 0;
    zoomMode = "fit-width";
    sourceState = {
        mode: "url",
        url: rawUrl,
        ocr: Boolean(elChkUrlOcr?.checked),
        localName: "",
        userTriggered: true,
    };
    fetchAndRenderPdf();
});

window.addEventListener("paste", (e) => {
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const files = Array.from(e.clipboardData?.files || []);
    const pdfFile = files.find((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (pdfFile) {
        e.preventDefault();
        loadLocalPdfFile(pdfFile);
    }
});

let dragDepth = 0;
elStage?.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth += 1;
    elDropOverlay?.classList.remove("is-hidden");
});
elStage?.addEventListener("dragover", (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
});
elStage?.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
        elDropOverlay?.classList.add("is-hidden");
    }
});
elStage?.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    elDropOverlay?.classList.add("is-hidden");
    const file = e.dataTransfer?.files?.[0];
    if (file) loadLocalPdfFile(file);
});

document.getElementById("btnReloadServer")?.addEventListener("click", () => {
    activeServer = elServerSelect?.value || "auto";
    fetchAndRenderPdf();
});

document.getElementById("btnZoomIn")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "manual";
    currentScale = Math.min(5.0, +(currentScale + 0.25).toFixed(2));
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnZoomOut")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "manual";
    currentScale = Math.max(0.35, +(currentScale - 0.25).toFixed(2));
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnZoomWidth")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "fit-width";
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnZoomFit")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "fit-page";
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnRotate")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    rotationDeg = (rotationDeg + 90) % 360;
    renderAllPages(await loadPdfJs());
});

btnToggleInspector?.addEventListener("click", async () => {
    const hidden = elInspector.classList.toggle("is-hidden");
    elShell.classList.toggle("has-inspector", !hidden);
    btnToggleInspector.setAttribute("aria-expanded", String(!hidden));
    if (!hidden) {
        elOptionInput?.focus();
    }
    if (pdfDoc && (zoomMode === "fit-width" || zoomMode === "fit-page")) {
        renderAllPages(await loadPdfJs());
    }
});

let resizeTimer = null;
let lastStageW = 0;
let lastWinH = 0;
window.addEventListener("resize", () => {
    if (!pdfDoc || (zoomMode !== "fit-width" && zoomMode !== "fit-page")) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(async () => {
        const w = elStage?.clientWidth || 0;
        const h = window.innerHeight || 0;
        if (Math.abs(w - lastStageW) < 4 && (zoomMode !== "fit-page" || Math.abs(h - lastWinH) < 4)) {
            return;
        }
        lastStageW = w;
        lastWinH = h;
        renderAllPages(await loadPdfJs());
    }, 180);
});

document.getElementById("btnRunOptionCheck")?.addEventListener("click", () => {
    runOptionAnalysis(elOptionInput.value);
});

elOptionInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        runOptionAnalysis(elOptionInput.value);
    }
});

elOptionInput?.addEventListener("input", () => {
    runOptionAnalysis(elOptionInput.value);
});

btnHighlightAll?.addEventListener("click", () => {
    highlightMode = highlightMode === "all" ? "none" : "all";
    activeSoloPresetId = null;
    applyDocumentHighlights();
    renderPresetChips();
    renderOptionDrawer();
});

btnClearHighlights?.addEventListener("click", () => {
    highlightMode = "none";
    activeSoloPresetId = null;
    elOptionInput.value = "";
    applyDocumentHighlights();
    renderPresetChips();
    renderOptionDrawer();
});

elPresetChips?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-preset-id]");
    if (!chip) return;
    const presetId = chip.getAttribute("data-preset-id");
    if (!presetId || !PRESET_BY_ID[presetId]) return;

    if (highlightMode === "solo" && activeSoloPresetId === presetId) {
        highlightMode = "all";
        activeSoloPresetId = null;
    } else {
        highlightMode = "solo";
        activeSoloPresetId = presetId;
    }
    applyDocumentHighlights();
    renderPresetChips();
    renderOptionDrawer();
});

btnCopyText?.addEventListener("click", async () => {
    if (!fullExtractedText) return;
    try {
        await navigator.clipboard.writeText(fullExtractedText);
        btnCopyText.textContent = "Copied!";
        setTimeout(() => {
            btnCopyText.textContent = "Copy Text";
        }, 1500);
    } catch {
        // Ignore clipboard restrictions
    }
});

btnRunViewerOcr?.addEventListener("click", () => {
    runOcrOnCurrentPdf();
});

btnDownload?.addEventListener("click", () => {
    if (!currentBlobUrl) return;
    const a = document.createElement("a");
    a.href = currentBlobUrl;
    a.download = currentFilename;
    a.click();
});

btnPrint?.addEventListener("click", () => {
    if (!currentBlobUrl) return;
    const printWin = window.open(currentBlobUrl, "_blank", "noopener");
    printWin?.addEventListener("load", () => printWin.print(), { once: true });
});

document.getElementById("btnRetryPdf")?.addEventListener("click", () => {
    fetchAndRenderPdf();
});

window.addEventListener("beforeunload", () => {
    clearBlobUrl();
    sharedTabTimer.destroy();
});

fetchAndRenderPdf();
