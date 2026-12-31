import {
    formatApiErrorDetail,
    getActionUrl,
    getAuthToken,
    getClientId,
    getProxyOcrUrl,
    getProxyPdfUrl,
    getServiceUrl,
    getVaultDocUrl,
    getVaultUploadUrl,
    openActionRedirect,
    trackTelemetryEvent,
} from "./api.js?v=103";
import { attachSharedTabTimer } from "./timer.js?v=103";
import { isValidVinCheckDigit } from "./vin-scanner.js?v=103";
import {
    OPTION_PRESETS,
    PRESET_BY_ID,
    findRawLineMatches,
    mergeSpanRanges,
    normalizeForMatch,
} from "./sticker-presets.js?v=103";

const PDFJS_CDN_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs";
const PDFJS_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
const FCA_MULTI_SERVER_ACTIONS = new Set([
    "chrysler_sticker",
    "chrysler_build_sheet",
    "jeep_build_sheet",
    "dodge_build_sheet",
]);

export function sanitizeExternalHttpUrl(raw, { allowHttp = false } = {}) {
    const candidate = typeof raw === "string" ? raw.trim() : "";
    if (!candidate) return "";
    try {
        const parsed = new URL(candidate);
        if (parsed.protocol === "https:") return parsed.href;
        if (allowHttp && parsed.protocol === "http:") return parsed.href;
        return "";
    } catch {
        return "";
    }
}

function stripTrailingUrlPunctuation(rawUrl) {
    let out = String(rawUrl || "").trim();
    while (/[.,;:!?]$/.test(out)) {
        out = out.slice(0, -1);
    }
    while (out.endsWith(")")) {
        const opens = (out.match(/\(/g) || []).length;
        const closes = (out.match(/\)/g) || []).length;
        if (closes > opens) out = out.slice(0, -1);
        else break;
    }
    return out;
}

export function resolveInitialPdfUrl(searchParams) {
    if (!searchParams || typeof searchParams.get !== "function") return "";
    const direct = (searchParams.get("pdf_url") || searchParams.get("url") || "").trim();
    if (direct) {
        return sanitizeExternalHttpUrl(direct, { allowHttp: false });
    }
    const sharedText = searchParams.get("text") || "";
    const match = sharedText.match(/https:\/\/[^\s<>"{}|\\^`[\]]+/i);
    if (!match) return "";
    return sanitizeExternalHttpUrl(stripTrailingUrlPunctuation(match[0]), { allowHttp: false });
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
        for (const page of pages || []) {
            let pageHitIdx = 0;
            for (const line of page.lines || []) {
                if (normalizeForMatch(line).toLowerCase().includes(needle)) {
                    matches.push({ pageNum: page.pageNum, line, pageHitIdx });
                    pageHitIdx += 1;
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

if (typeof document !== "undefined") {
const params = new URLSearchParams(window.location.search);
const kind = params.get("kind") === "service" ? "service" : "action";
const targetId = params.get("id") || "";
const vaultDocId = (params.get("vault_doc") || "").trim();
const vin = (params.get("vin") || "").trim().toUpperCase();
const year = params.get("year") || "";
const make = params.get("make") || "";
const model = params.get("model") || "";
const trim = params.get("trim") || "";
const initialPdfUrl = resolveInitialPdfUrl(params);
const initialPdfOcr = params.get("ocr") === "1" || params.get("ocr") === "true";
const docTitle = params.get("title") || targetId.replace(/_/g, " ").toUpperCase() || (vaultDocId ? "Cached Window Sticker" : "PDF Document");
let activeServer = (params.get("server") || "auto").toLowerCase();
if (activeServer === "alfa" && targetId !== "chrysler_sticker") {
    activeServer = "auto";
}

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
const btnPdfBack = document.getElementById("btnPdfBack");
const fromScanner =
    params.get("from") === "scanner" || /auction-scanner\.html/i.test(document.referrer || "");
const btnCopyText = document.getElementById("btnCopyPdfText");
const btnToggleInspector = document.getElementById("btnToggleInspector");
const btnHighlightAll = document.getElementById("btnHighlightAll");
const btnClearHighlights = document.getElementById("btnClearHighlights");

let currentPdfBytes = null;
let currentBlobUrl = null;
let currentPdfOcrApplied = false;
let isRunningViewerOcr = false;
let localVaultUploadedBytes = null;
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
let loadGeneration = 0;
let activeFetchController = null;
let activeRenderTask = null;
let hiddenPrintFrame = null;
let optionInputTimer = null;
let highlightMode = "all"; // "all" | "solo" | "none"
let activeSoloPresetId = null;
let pageLineModels = []; // [{ pageNum, spans, lineText, charMap }]
let presetScanState = { totalHits: 0, matchedPresetCount: 0, countsById: {}, linesById: {} };
let sourceState = vaultDocId
    ? { mode: "vault", docId: vaultDocId, url: "", ocr: false, localName: "", userTriggered: false }
    : initialPdfUrl
        ? { mode: "url", docId: "", url: initialPdfUrl, ocr: initialPdfOcr, localName: "", userTriggered: false }
        : { mode: targetId ? kind : "idle", docId: "", url: "", ocr: false, localName: "", userTriggered: false };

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

function buildBackendUrl(withWrapperFlag = false, { includeToken = false } = {}) {
    if (sourceState.mode === "vault" && sourceState.docId) {
        return getVaultDocUrl(sourceState.docId, { includeToken });
    }
    if (sourceState.mode === "url") {
        return getProxyPdfUrl(sourceState.url, sourceState.ocr, activeVin, { includeToken });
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
        return getServiceUrl(targetId, vin, svcParams, { includeToken });
    }
    return getActionUrl(targetId, query, { includeToken });
}

function syncPdfBackLink(currentVin = activeVin) {
    if (!btnPdfBack) return;
    const base = fromScanner ? "./auction-scanner.html" : "./index.html";
    btnPdfBack.textContent = fromScanner ? "\u2190 Auction Scanner" : "\u2190 Main Page";
    btnPdfBack.title = fromScanner ? "Back to Auction Scanner" : "Back to Main Page";
    const qs = new URLSearchParams();
    if (currentVin) qs.set("vin", currentVin);
    if (year) qs.set("year", year);
    if (make) qs.set("make", make);
    if (model) qs.set("model", model);
    if (trim) qs.set("trim", trim);
    const qStr = qs.toString();
    btnPdfBack.href = qStr ? `${base}?${qStr}` : base;
}

function updateMmrLink(candidateVin) {
    const clean = String(candidateVin || "").trim().toUpperCase();
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(clean)) {
        activeVin = clean;
        elVinBadge.textContent = `VIN: ${activeVin}`;
        syncPdfBackLink(activeVin);
        if (btnMmrLink) {
            btnMmrLink.href = "#";
            btnMmrLink.dataset.mmrVin = activeVin;
            btnMmrLink.title = `Open Manheim MMR lookup for ${activeVin}`;
            btnMmrLink.classList.remove("is-hidden");
        }
        return;
    }
    activeVin = "";
    syncPdfBackLink("");
    if (btnMmrLink) {
        btnMmrLink.href = "#";
        delete btnMmrLink.dataset.mmrVin;
        btnMmrLink.classList.add("is-hidden");
    }
}
syncPdfBackLink(activeVin);

btnMmrLink?.addEventListener("click", (e) => {
    const targetVin = btnMmrLink.dataset.mmrVin || activeVin;
    if (!targetVin) return;
    e.preventDefault();
    openActionRedirect("manheim_mmr", { vin: targetVin }, {
        onError: (err) => {
            elTextStats.textContent = `MMR launch failed: ${err?.message || "unavailable"}`;
        },
    });
});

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
    if (sourceState.mode === "url" && sourceState.url) {
        if (!sourceState.ocr) {
            return sanitizeExternalHttpUrl(sourceState.url, { allowHttp: false }) || "#";
        }
        return currentBlobUrl || sanitizeExternalHttpUrl(sourceState.url, { allowHttp: false }) || "#";
    }
    if (currentBlobUrl) return currentBlobUrl;
    if (sourceState.mode === "local") return "#";
    if (!getAuthToken()) {
        if (sourceState.mode === "vault" && sourceState.docId) {
            return buildBackendUrl(false, { includeToken: false });
        }
        return targetId ? buildBackendUrl(false, { includeToken: false }) : "#";
    }
    return "#";
}

function canUseAuthenticatedFallback() {
    return (
        !currentBlobUrl &&
        Boolean(getAuthToken()) &&
        Boolean(targetId) &&
        (sourceState.mode === "action" || sourceState.mode === "service")
    );
}

async function openAuthenticatedServicePdfFallback() {
    const popup = window.open("about:blank", "_blank");
    if (popup) {
        try {
            popup.document.title = "Opening PDF...";
            popup.document.documentElement.style.background = "#0B1523";
        } catch {
            // Ignore
        }
    }
    try {
        const token = getAuthToken();
        const headers = { Accept: "application/pdf, application/json" };
        if (token) headers.Authorization = `Bearer ${token}`;
        const resp = await fetch(buildBackendUrl(false, { includeToken: false }), { headers });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        if (popup && !popup.closed) {
            popup.location.replace(blobUrl);
        } else {
            window.open(blobUrl, "_blank");
        }
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
        if (popup && !popup.closed) {
            try {
                popup.close();
            } catch {
                // Ignore
            }
        }
        elTextStats.textContent = `Direct open failed: ${err?.message || "unavailable"}`;
    }
}

function handleAuthenticatedFallbackOpen(e) {
    if (!canUseAuthenticatedFallback()) return;
    e.preventDefault();
    if (sourceState.mode === "action") {
        openActionRedirect(targetId, {
            vin,
            year,
            make,
            model,
            trim,
            server: FCA_MULTI_SERVER_ACTIONS.has(targetId) ? activeServer : "",
        });
        return;
    }
    if (sourceState.mode === "service") {
        openAuthenticatedServicePdfFallback();
    }
}
btnRaw?.addEventListener("click", handleAuthenticatedFallbackOpen);
elErrorRawLink?.addEventListener("click", handleAuthenticatedFallbackOpen);

function syncRawButtonVisibility(rawUrl) {
    if (!btnRaw) return;
    const allowAuth = canUseAuthenticatedFallback();
    const usable = Boolean(currentBlobUrl) || (rawUrl && rawUrl !== "#") || allowAuth;
    btnRaw.href = currentBlobUrl || rawUrl || "#";
    btnRaw.classList.toggle("is-hidden", !usable);
}

function initHeader() {
    if (sourceState.mode === "vault") {
        elTitle.textContent = docTitle || "Cached Window Sticker";
        setDocumentTitle(`${docTitle || "Cached PDF"} ${vin || ""}`.trim() + " // LINKS_AI");
        elVinBadge.textContent = vin ? `VIN: ${vin}` : "CACHED PDF";
        updateMmrLink(vin);
        elServerWrap.classList.add("is-hidden");
        syncRawButtonVisibility(resolveDirectOpenUrl());
        return;
    }
    if (sourceState.mode === "local") {
        const name = sourceState.localName || "Local PDF";
        elTitle.textContent = name;
        setDocumentTitle(`${name} // LINKS_AI`);
        elVinBadge.textContent = "LOCAL PDF";
        updateMmrLink(detectVinFromPdf("", name));
        elServerWrap.classList.add("is-hidden");
        syncRawButtonVisibility(currentBlobUrl || "#");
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
        const safeSourceUrl = sanitizeExternalHttpUrl(sourceState.url, { allowHttp: false }) || "#";
        syncRawButtonVisibility(safeSourceUrl);
        elErrorRawLink.href = safeSourceUrl;
        return;
    }

    const veh = [year, make, model].filter(Boolean).join(" ");
    elTitle.textContent = veh ? `${docTitle} — ${veh}` : docTitle;
    setDocumentTitle(vin ? `${docTitle} (${vin}) // VIN Links` : `${docTitle} // VIN Links`);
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
    syncRawButtonVisibility(rawUrl);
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
    const allowAuthFallback = canUseAuthenticatedFallback();
    syncRawButtonVisibility(hideRawLink ? "#" : directUrl);
    if (hideRawLink && btnRaw) btnRaw.classList.add("is-hidden");
    elErrorRawLink.href = directUrl;
    elErrorRawLink.classList.toggle("is-hidden", hideRawLink || (directUrl === "#" && !allowAuthFallback));

    if (blockedDirectUrl && sourceState.mode === "url" && sourceState.url) {
        elErrorRawLink.textContent = "1. Open / Save PDF in Browser ↗";
        elErrorRawLink.classList.add("hud-btn-primary");
        btnRetryPdf?.classList.remove("hud-btn-primary");
        if (elErrorLocalPdf) {
            elErrorLocalPdf.textContent = "2. Load Saved PDF";
            elErrorLocalPdf.classList.remove("is-hidden");
        }
    } else {
        elErrorRawLink.textContent = "Open Direct URL";
        elErrorRawLink.classList.remove("hud-btn-primary");
        btnRetryPdf?.classList.add("hud-btn-primary");
        if (elErrorLocalPdf) {
            elErrorLocalPdf.textContent = "Open Saved PDF";
            elErrorLocalPdf.classList.add("is-hidden");
        }
    }
}

function clearBlobUrl() {
    if (currentBlobUrl) {
        URL.revokeObjectURL(currentBlobUrl);
        currentBlobUrl = null;
    }
}

function abortActiveFetch() {
    if (activeFetchController) {
        activeFetchController.abort();
        activeFetchController = null;
    }
}

async function destroyCurrentPdfDoc() {
    renderGeneration += 1;
    if (activeRenderTask) {
        try {
            activeRenderTask.cancel();
        } catch {
            // Ignore cancellation errors
        }
        activeRenderTask = null;
    }
    if (elPagesContainer) {
        elPagesContainer.querySelectorAll("canvas").forEach((c) => {
            c.width = 0;
            c.height = 0;
        });
    }
    if (pdfDoc) {
        const prev = pdfDoc;
        pdfDoc = null;
        try {
            await prev.destroy();
        } catch {
            // Ignore worker teardown errors
        }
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
    if (activeRenderTask) {
        try {
            activeRenderTask.cancel();
        } catch {
            // Ignore
        }
        activeRenderTask = null;
    }
    elPagesContainer.querySelectorAll("canvas").forEach((c) => {
        c.width = 0;
        c.height = 0;
    });
    elPagesContainer.replaceChildren();
    pageLineModels = [];

    const docRef = pdfDoc;
    const firstPage = await docRef.getPage(1);
    if (gen !== renderGeneration || pdfDoc !== docRef) return;
    let scale = currentScale;
    if (zoomMode === "fit-width") {
        scale = computeFitWidthScale(firstPage);
    } else if (zoomMode === "fit-page") {
        scale = computeFitPageScale(firstPage);
    }
    currentScale = scale;
    lastStageW = elStage?.clientWidth || 0;
    lastWinH = window.innerHeight || 0;
    const pct = Math.round(scale * 100);
    elZoomLabel.textContent =
        zoomMode === "fit-width" ? `WIDTH (${pct}%)`
            : zoomMode === "fit-page" ? `FIT (${pct}%)`
                : `${pct}%`;

    const baseDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const maxCanvasPixels = 16000000;

    for (let pageNum = 1; pageNum <= docRef.numPages; pageNum += 1) {
        if (gen !== renderGeneration || pdfDoc !== docRef) return;
        const page = pageNum === 1 ? firstPage : await docRef.getPage(pageNum);
        if (gen !== renderGeneration || pdfDoc !== docRef) return;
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
        pageHdr.textContent = `PAGE ${pageNum} / ${docRef.numPages}`;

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

        const renderTask = page.render({ canvasContext: ctx, viewport });
        activeRenderTask = renderTask;
        try {
            await renderTask.promise;
        } catch (err) {
            if (err?.name === "RenderingCancelledException" || gen !== renderGeneration) {
                return;
            }
            throw err;
        } finally {
            if (activeRenderTask === renderTask) activeRenderTask = null;
        }
        if (gen !== renderGeneration || pdfDoc !== docRef) return;

        // Build selectable + searchable PDF.js text layer (and cache textContent to avoid a second getTextContent pass)
        const textContent = await page.getTextContent();
        if (gen !== renderGeneration || pdfDoc !== docRef) return;
        if (!docRef._linksaiTextCache) docRef._linksaiTextCache = new Map();
        docRef._linksaiTextCache.set(pageNum, textContent);
        if (pdfjsLib.TextLayer) {
            const tl = new pdfjsLib.TextLayer({
                textContentSource: textContent,
                container: textLayerDiv,
                viewport,
            });
            await tl.render();
            if (gen !== renderGeneration || pdfDoc !== docRef) return;
        }
        pageLineModels.push(...buildPageLineModels(pageNum, textLayerDiv));
        page.cleanup?.();
    }

    if (gen !== renderGeneration || pdfDoc !== docRef) return;
    syncExtractedTextFromLineModels(docRef.numPages);
    scanDocumentPresets();
    applyDocumentHighlights();
    renderPresetChips();
    renderOptionDrawer();
}

function finalizeExtractedPages({ skipAutoVault = false } = {}) {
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

    if (
        !skipAutoVault
        && sourceState.mode === "local"
        && activeVin
        && currentPdfBytes
        && currentPdfBytes !== localVaultUploadedBytes
    ) {
        maybeAutoSaveLocalPdfToVault(activeVin, currentPdfBytes, currentFilename, currentPdfOcrApplied);
    }

    if (elOptionInput.value.trim()) {
        runOptionAnalysis(elOptionInput.value);
    }
}

function syncExtractedTextFromLineModels(numPages, { skipAutoVault = false } = {}) {
    const byPage = new Map();
    for (let p = 1; p <= numPages; p += 1) {
        byPage.set(p, []);
    }
    for (const mdl of pageLineModels) {
        if (!byPage.has(mdl.pageNum)) byPage.set(mdl.pageNum, []);
        byPage.get(mdl.pageNum).push(mdl.cleanLine);
    }
    extractedPages = Array.from(byPage.entries()).map(([pageNum, lines]) => ({
        pageNum,
        lines,
        text: lines.join("\n"),
    }));
    finalizeExtractedPages({ skipAutoVault });
}

/**
 * Extract structured plain text from every page cleanly so Phase 2 option analysis
 * and instant keyword checks share a single normalized representation.
 */
async function extractAllText(expectedDoc = pdfDoc) {
    if (!expectedDoc || pdfDoc !== expectedDoc) return;
    const nextPages = [];
    for (let p = 1; p <= expectedDoc.numPages; p += 1) {
        if (pdfDoc !== expectedDoc) return;
        const page = await expectedDoc.getPage(p);
        if (pdfDoc !== expectedDoc) return;
        const content = expectedDoc._linksaiTextCache?.get(p) || (await page.getTextContent());
        if (pdfDoc !== expectedDoc) return;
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
        nextPages.push({
            pageNum: p,
            lines: lines.filter(Boolean),
            text: lines.join("\n"),
        });
        page.cleanup?.();
    }
    if (pdfDoc !== expectedDoc) return;
    extractedPages = nextPages;
    finalizeExtractedPages();
}

async function maybeAutoSaveLocalPdfToVault(targetVin, bytes, filename, ocrFlag) {
    if (!targetVin || !bytes || bytes.length === 0 || bytes.length > 12 * 1024 * 1024) return;
    localVaultUploadedBytes = bytes;
    const url = getVaultUploadUrl(targetVin, {
        filename: filename || `window_sticker_${targetVin}.pdf`,
        source: "local_upload",
        ocrApplied: Boolean(ocrFlag),
    });
    const headers = {
        "Content-Type": "application/pdf",
        "X-Client-Id": getClientId(),
    };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
        const resp = await fetch(url, { method: "POST", headers, body: bytes });
        if (resp.ok && currentPdfBytes === bytes) {
            elCacheBadge.textContent = "SAVED TO CACHE";
            elCacheBadge.classList.remove("is-hidden");
        }
    } catch {
        // Best-effort background save; never disrupt local PDF viewing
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
            let prevItem = null;
            for (const item of seg) {
                const raw = item.sp.dataset.rawText || "";
                if (!raw) continue;
                if (
                    lineText.length > 0
                    && !/\s$/.test(lineText)
                    && !/^\s/.test(raw)
                ) {
                    const spaceGap = prevItem ? (item.left - prevItem.right) : 999;
                    const minSpaceGap = prevItem ? Math.max(1.4, Math.min(prevItem.height, item.height) * 0.14) : 0;
                    if (spaceGap > minSpaceGap) {
                        lineText += " ";
                        charMap.push({ sp: null, localIdx: -1 });
                    }
                }
                for (let idx = 0; idx < raw.length; idx += 1) {
                    lineText += raw[idx];
                    charMap.push({ sp: item.sp, localIdx: idx });
                }
                prevItem = item;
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
                const matchingModels = pageLineModels.filter(
                    (lm) => lm.pageNum === m.pageNum && normalizeForMatch(lm.cleanLine).toLowerCase().includes(normTerm),
                );
                const matchModel = matchingModels[m.pageHitIdx || 0] || matchingModels[0] || null;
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
        const soloCount = presetScanState.countsById[preset.id] || 0;
        badge.textContent = `${soloCount} ${soloCount === 1 ? "MATCH" : "MATCHES"}`;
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
            const pCount = presetScanState.countsById[preset.id] || 0;
            badge.textContent = `${pCount} ${pCount === 1 ? "MATCH" : "MATCHES"}`;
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

function runOptionAnalysis(queryInput) {
    applyDocumentHighlights();
    renderOptionDrawer();
}

function renderIframeFallback(blob) {
    clearBlobUrl();
    currentBlobUrl = URL.createObjectURL(blob);
    extractedPages = [];
    fullExtractedText = "";
    pageLineModels = [];
    presetScanState = { totalHits: 0, matchedPresetCount: 0, countsById: {}, linesById: {} };
    if (btnHighlightAll) btnHighlightAll.textContent = "Highlight All (0)";
    if (btnToggleInspector) btnToggleInspector.textContent = "Search / Options";
    if (btnCopyText) btnCopyText.disabled = true;
    renderPresetChips();
    renderOptionDrawer();
    const frame = document.createElement("iframe");
    frame.src = `${currentBlobUrl}#toolbar=1`;
    frame.className = "hud-pdf-fallback-frame";
    frame.title = docTitle;
    elPagesContainer.replaceChildren(frame);
    elPageCount.textContent = "Native PDF View";
    elExtractedText.value = "PDF rendered via native browser fallback (text extractor unavailable).";
    elTextStats.textContent = "Native browser fallback active.";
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
        : "Make scanned or image-only PDFs searchable (OCR)";
}

async function runOcrOnCurrentPdf() {
    if (!currentPdfBytes || isRunningViewerOcr) return;
    abortActiveFetch();
    const loadGen = ++loadGeneration;
    isRunningViewerOcr = true;
    syncViewerOcrButton();

    const prevTitle = elTitle.textContent;
    const prevBytes = currentPdfBytes;
    showLoading("Running OCR to make text searchable (up to ~15s)...");
    btnDownload.disabled = true;
    btnPrint.disabled = true;

    const ocrUrl = getProxyOcrUrl(currentFilename || "document.pdf", activeVin, { includeToken: false });
    const headers = {
        "Content-Type": "application/pdf",
        "X-Client-Id": getClientId(),
    };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const controller = new AbortController();
    activeFetchController = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, 75000);
    try {
        const resp = await fetch(ocrUrl, {
            method: "POST",
            headers,
            body: prevBytes,
            signal: controller.signal,
        });
        if (loadGen !== loadGeneration) return;
        const contentType = (resp.headers.get("content-type") || "").toLowerCase();
        if (!resp.ok) {
            let detail = `OCR request returned HTTP ${resp.status}.`;
            if (contentType.includes("application/json")) {
                const payload = await resp.json().catch(() => null);
                detail = formatApiErrorDetail(payload, resp.status);
            }
            throw new Error(detail);
        }

        const cacheState = resp.headers.get("x-cache");
        if (cacheState) {
            elCacheBadge.textContent = `CACHE: ${cacheState}`;
            elCacheBadge.classList.remove("is-hidden");
        }
        elServerBadge.className = "hud-badge hud-badge-muted";
        elServerBadge.textContent = "SERVER: OCR";
        elServerBadge.classList.remove("is-hidden");

        const buffer = await resp.arrayBuffer();
        if (loadGen !== loadGeneration) return;
        const ocrBytes = new Uint8Array(buffer);
        currentPdfOcrApplied = true;
        isRunningViewerOcr = false;
        // /api/v1/proxy/ocr already vaulted ocrBytes when activeVin was sent — mark as uploaded to skip triple upload
        if (activeVin) {
            localVaultUploadedBytes = ocrBytes;
        }
        await renderPdfBuffer(ocrBytes, loadGen);
        if (loadGen !== loadGeneration) return;
        if (currentBlobUrl) {
            btnRaw.href = currentBlobUrl;
        }
        syncViewerOcrButton();
    } catch (err) {
        isRunningViewerOcr = false;
        if (loadGen !== loadGeneration) return;
        const errMsg = err?.name === "AbortError" && timedOut
            ? "OCR timed out after 75s. Try again in a moment."
            : (err?.message || "unable to process PDF");
        elTitle.textContent = prevTitle;
        await renderPdfBuffer(prevBytes, loadGen);
        if (loadGen !== loadGeneration) return;
        syncViewerOcrButton();
        elTextStats.textContent = `OCR failed: ${errMsg}`;
        elServerBadge.textContent = "OCR FAILED";
        elServerBadge.title = errMsg;
        elServerBadge.className = "hud-badge hud-badge-err";
        elServerBadge.classList.remove("is-hidden");
        if (elInspector?.classList.contains("is-hidden")) {
            elInspector.classList.remove("is-hidden");
            elShell?.classList.add("has-inspector");
            btnToggleInspector?.setAttribute("aria-expanded", "true");
        }
        const errCard = document.createElement("div");
        errCard.className = "hud-pdf-opt-item is-missing";
        const errTitle = document.createElement("div");
        errTitle.className = "hud-pdf-opt-head";
        errTitle.textContent = "Run OCR Failed";
        const errBody = document.createElement("div");
        errBody.className = "text-muted-hud";
        errBody.textContent = errMsg;
        errCard.append(errTitle, errBody);
        elOptionResults?.prepend(errCard);
    } finally {
        clearTimeout(timeoutId);
    }
}

async function renderPdfBuffer(bytes, expectedLoadGen = loadGeneration) {
    if (expectedLoadGen !== loadGeneration) return;
    await destroyCurrentPdfDoc();
    if (expectedLoadGen !== loadGeneration) return;

    currentPdfBytes = bytes;
    const blob = new Blob([currentPdfBytes], { type: "application/pdf" });
    clearBlobUrl();
    currentBlobUrl = URL.createObjectURL(blob);
    if (sourceState.mode === "local") {
        btnRaw.href = currentBlobUrl;
    }
    btnDownload.disabled = false;
    btnPrint.disabled = false;
    if (currentBlobUrl) {
        btnRaw.href = currentBlobUrl;
        btnRaw.classList.remove("is-hidden");
    }
    syncViewerOcrButton();

    try {
        showLoading("Rendering PDF & auto-highlighting vehicle options...");
        const pdfjsLib = await loadPdfJs();
        if (expectedLoadGen !== loadGeneration) return;
        // Pass a copy because PDF.js transfers the buffer to its Web Worker
        const loadedDoc = await pdfjsLib.getDocument({ data: currentPdfBytes.slice() }).promise;
        if (expectedLoadGen !== loadGeneration) {
            await loadedDoc.destroy().catch(() => {});
            return;
        }
        pdfDoc = loadedDoc;
        elPageCount.textContent = `Pages: ${pdfDoc.numPages}`;
        elLoadingState.classList.add("is-hidden");
        elReadyState?.classList.add("is-hidden");
        await renderAllPages(pdfjsLib);
        if (pageLineModels.length === 0) {
            await extractAllText(loadedDoc);
        }
        if (expectedLoadGen === loadGeneration) {
            renderOptionDrawer();
        }
    } catch (renderErr) {
        if (expectedLoadGen !== loadGeneration) return;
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

    abortActiveFetch();
    const loadGen = ++loadGeneration;
    currentPdfBytes = null;
    clearBlobUrl();
    extractedPages = [];
    fullExtractedText = "";
    await destroyCurrentPdfDoc();
    syncViewerOcrButton();
    sourceState = { mode: "local", url: "", ocr: false, localName: file.name || "local.pdf" };
    currentFilename = file.name || "local.pdf";
    currentPdfOcrApplied = false;
    rotationDeg = 0;
    zoomMode = "fit-width";
    elServerBadge.className = "hud-badge hud-badge-muted is-hidden";
    elCacheBadge.classList.add("is-hidden");
    initHeader();
    showLoading(`Reading ${currentFilename}...`);

    try {
        const buffer = await file.arrayBuffer();
        if (loadGen !== loadGeneration) return;
        const bytes = new Uint8Array(buffer);
        const headerText = new TextDecoder("ascii").decode(bytes.subarray(0, 16)).trimStart();
        if (!headerText.startsWith("%PDF-")) {
            showError("Invalid PDF File", `"${file.name}" is missing a valid %PDF- file header.`);
            return;
        }
        await renderPdfBuffer(bytes, loadGen);
        trackTelemetryEvent({
            event_type: "app_tool",
            target: "pdf_tool:local_upload",
            label: currentFilename.slice(0, 96),
            page: "pdf",
        });
    } catch (err) {
        if (loadGen !== loadGeneration) return;
        showError("Local File Error", err?.message || "Could not read the selected PDF file.");
    }
}

async function fetchAndRenderPdf() {
    if (sourceState.mode === "idle" || (!targetId && sourceState.mode !== "url" && sourceState.mode !== "vault")) {
        abortActiveFetch();
        await destroyCurrentPdfDoc();
        showReadyState();
        return;
    }
    if (sourceState.mode === "local") return;

    abortActiveFetch();
    const loadGen = ++loadGeneration;
    currentPdfBytes = null;
    clearBlobUrl();
    extractedPages = [];
    fullExtractedText = "";
    await destroyCurrentPdfDoc();
    syncViewerOcrButton();
    const controller = new AbortController();
    activeFetchController = controller;

    initHeader();
    const runningOcr = sourceState.mode === "url" ? sourceState.ocr : targetId.endsWith("_ocr");
    const timeoutMs = runningOcr ? 75000 : 60000;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    currentPdfOcrApplied = runningOcr;
    showLoading(
        runningOcr
            ? "Loading PDF & running OCR (up to ~15s on first lookup)..."
            : "Loading window sticker / PDF...",
    );
    btnDownload.disabled = true;
    btnPrint.disabled = true;
    elServerBadge.className = "hud-badge hud-badge-muted is-hidden";
    elCacheBadge.classList.add("is-hidden");

    const fetchUrl = buildBackendUrl(true);
    const headers = {
        "X-Client-Id": getClientId(),
        "X-Pdf-Wrapper": "1",
    };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    try {
        const resp = await fetch(fetchUrl, { method: "GET", headers, signal: controller.signal });
        if (loadGen !== loadGeneration) return;
        const contentType = (resp.headers.get("content-type") || "").toLowerCase();

        const serverUsed = resp.headers.get("x-provider-server");
        if (serverUsed) {
            elServerBadge.className = "hud-badge hud-badge-muted";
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
                detail = formatApiErrorDetail(payload, resp.status);
            }
            if (resp.status === 401) {
                showError(
                    "Session Passcode Required",
                    detail || "Unlock your LinksAI session on the main VIN Links or Auction Scanner tab, then click Retry.",
                    { hideRawLink: true },
                );
                return;
            }
            const safeDirectUrl = sanitizeExternalHttpUrl(sourceState.url, { allowHttp: false });
            if (sourceState.mode === "url" && resp.status === 403 && safeDirectUrl) {
                sourceState.userTriggered = false;
                const guidance =
                    "This site blocks server-side fetching (HTTP 403). Click '1. Open / Save PDF in Browser' to view or save it, then click '2. Load Saved PDF' (or drag & drop the file here) to auto-highlight options.";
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
            if (loadGen !== loadGeneration) return;
            const safeRedirect = payload?.kind === "redirect"
                ? sanitizeExternalHttpUrl(payload.url, { allowHttp: true })
                : "";
            if (safeRedirect) {
                showLoading("Redirecting to direct provider document...");
                window.location.replace(safeRedirect);
                return;
            }
            showError("Unexpected Response", payload?.detail || "Endpoint returned JSON instead of a PDF.");
            return;
        }

        const buffer = await resp.arrayBuffer();
        if (loadGen !== loadGeneration) return;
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
        await renderPdfBuffer(bytes, loadGen);
        trackTelemetryEvent({
            event_type: "app_tool",
            target: "pdf_tool:local_upload",
            label: currentFilename.slice(0, 96),
            page: "pdf",
        });
    } catch (err) {
        if (loadGen !== loadGeneration || (err?.name === "AbortError" && activeFetchController !== controller)) {
            return;
        }
        const msg = err?.name === "AbortError"
            ? "The document lookup timed out. Click Retry to try again."
            : (err?.message || "Could not load the PDF document.");
        showError("Connection Error", msg);
    } finally {
        clearTimeout(timeoutId);
        if (activeFetchController === controller) activeFetchController = null;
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
    const safeUrl = sanitizeExternalHttpUrl(rawUrl, { allowHttp: false });
    if (!safeUrl) {
        showError("Invalid URL Scheme", "Only valid https:// PDF URLs are supported.");
        return;
    }
    rotationDeg = 0;
    zoomMode = "fit-width";
    sourceState = {
        mode: "url",
        url: safeUrl,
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
        const isCoarse = window.matchMedia?.("(pointer: coarse)")?.matches === true;
        const minHeightDelta = isCoarse ? 120 : 4;
        if (Math.abs(w - lastStageW) < 4 && (zoomMode !== "fit-page" || Math.abs(h - lastWinH) < minHeightDelta)) {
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
    clearTimeout(optionInputTimer);
    optionInputTimer = setTimeout(() => {
        runOptionAnalysis(elOptionInput.value);
    }, 120);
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
    trackTelemetryEvent({
        event_type: "app_tool",
        target: "pdf_tool:run_ocr",
        label: "PDF Viewer Searchable OCR",
        page: "pdf",
    });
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
    trackTelemetryEvent({
        event_type: "app_tool",
        target: "pdf_tool:print",
        label: "PDF Viewer Print",
        page: "pdf",
    });
    const isMobileOrCoarse =
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
        Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
    if (isMobileOrCoarse) {
        window.open(currentBlobUrl, "_blank", "noopener");
        return;
    }
    const triggerFramePrint = () => {
        try {
            hiddenPrintFrame.contentWindow?.focus();
            hiddenPrintFrame.contentWindow?.print();
        } catch {
            const w = window.open(currentBlobUrl, "_blank");
            w?.addEventListener?.("load", () => w.print(), { once: true });
        }
    };
    try {
        if (!hiddenPrintFrame) {
            hiddenPrintFrame = document.createElement("iframe");
            hiddenPrintFrame.id = "pdfHiddenPrintFrame";
            hiddenPrintFrame.setAttribute("aria-hidden", "true");
            hiddenPrintFrame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
            document.body.appendChild(hiddenPrintFrame);
        }
        // Re-assigning the same blob URL won't re-fire onload in Chrome/Edge — print directly if already loaded
        if (hiddenPrintFrame.dataset.loadedBlobUrl === currentBlobUrl) {
            triggerFramePrint();
            return;
        }
        hiddenPrintFrame.onload = () => {
            hiddenPrintFrame.dataset.loadedBlobUrl = currentBlobUrl;
            triggerFramePrint();
        };
        hiddenPrintFrame.src = currentBlobUrl;
    } catch {
        const w = window.open(currentBlobUrl, "_blank");
        w?.addEventListener?.("load", () => w.print(), { once: true });
    }
});

document.getElementById("btnRetryPdf")?.addEventListener("click", () => {
    fetchAndRenderPdf();
});

window.addEventListener("pagehide", (e) => {
    if (e.persisted) return;
    abortActiveFetch();
    destroyCurrentPdfDoc();
    clearBlobUrl();
    sharedTabTimer.destroy();
    hiddenPrintFrame?.remove();
    hiddenPrintFrame = null;
});

fetchAndRenderPdf();
}
