import { getActionUrl, getAuthToken, getClientId, getServiceUrl } from "./api.js";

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
const docTitle = params.get("title") || targetId.replace(/_/g, " ").toUpperCase() || "Document";
let activeServer = (params.get("server") || "auto").toLowerCase();

const elTitle = document.getElementById("pdfDocTitle");
const elVinBadge = document.getElementById("pdfVinBadge");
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
const elPagesContainer = document.getElementById("pdfPagesContainer");
const elShell = document.getElementById("pdfShell");
const elStage = document.getElementById("pdfStage");
const elInspector = document.getElementById("pdfInspector");
const elOptionInput = document.getElementById("pdfOptionInput");
const elOptionResults = document.getElementById("pdfOptionResults");
const elExtractedText = document.getElementById("pdfExtractedText");
const elTextStats = document.getElementById("pdfTextStats");

const btnDownload = document.getElementById("btnDownloadPdf");
const btnPrint = document.getElementById("btnPrintPdf");
const btnRaw = document.getElementById("btnRawPdf");
const btnCopyText = document.getElementById("btnCopyPdfText");
const btnToggleInspector = document.getElementById("btnToggleInspector");

let currentPdfBytes = null;
let currentBlobUrl = null;
let currentFilename = `${targetId || "document"}_${vin || "vin"}.pdf`;
let pdfDoc = null;
let zoomMode = "fit"; // "fit" or numeric scale
let currentScale = 1.2;
let rotationDeg = 0;
let extractedPages = []; // [{ pageNum, text, lines }]
let fullExtractedText = "";
let pdfjsLibPromise = null;
let renderGeneration = 0;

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
    if (kind === "service") {
        const svcParams = {};
        if (targetId === "hyundai" && model) svcParams.model = model;
        if (withWrapperFlag) svcParams.wrap = "1";
        return getServiceUrl(targetId, vin, svcParams);
    }
    return getActionUrl(targetId, query);
}

function initHeader() {
    const veh = [year, make, model].filter(Boolean).join(" ");
    elTitle.textContent = veh ? `${docTitle} — ${veh}` : docTitle;
    document.title = vin ? `${docTitle} (${vin}) // LINKS_AI` : `${docTitle} // LINKS_AI`;
    elVinBadge.textContent = vin ? `VIN: ${vin}` : "PDF DOCUMENT";

    if (FCA_MULTI_SERVER_ACTIONS.has(targetId)) {
        elServerWrap.classList.remove("is-hidden");
        if (elServerSelect) elServerSelect.value = activeServer;
        if (targetId !== "chrysler_sticker") {
            elServerSelect?.querySelector("option[value='alfa']")?.remove();
        }
    }

    const rawUrl = buildBackendUrl(false);
    btnRaw.href = rawUrl;
    elErrorRawLink.href = rawUrl;
}

function showLoading(msg) {
    elLoadingMsg.textContent = msg;
    elLoadingState.classList.remove("is-hidden");
    elErrorState.classList.add("is-hidden");
    elPagesContainer.replaceChildren();
}

function showError(title, detail) {
    elLoadingState.classList.add("is-hidden");
    elErrorTitle.textContent = title;
    elErrorDetail.textContent = detail;
    elErrorState.classList.remove("is-hidden");
    const rawUrl = buildBackendUrl(false);
    btnRaw.href = rawUrl;
    elErrorRawLink.href = rawUrl;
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

function computeFitScale(page) {
    const baseViewport = page.getViewport({ scale: 1, rotation: rotationDeg });
    const stageWidth = Math.max(320, elStage.clientWidth - 44);
    const maxDesktopWidth = Math.min(stageWidth, 980);
    return Math.max(0.5, Math.min(2.6, maxDesktopWidth / baseViewport.width));
}

async function renderAllPages(pdfjsLib) {
    if (!pdfDoc) return;
    const gen = ++renderGeneration;
    elPagesContainer.replaceChildren();

    const firstPage = await pdfDoc.getPage(1);
    if (gen !== renderGeneration) return;
    const scale = zoomMode === "fit" ? computeFitScale(firstPage) : currentScale;
    currentScale = scale;
    elZoomLabel.textContent = zoomMode === "fit" ? `FIT (${Math.round(scale * 100)}%)` : `${Math.round(scale * 100)}%`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const activeQueries = parseOptionTerms(elOptionInput.value);

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
        if (gen !== renderGeneration) return;
        const page = pageNum === 1 ? firstPage : await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale, rotation: rotationDeg });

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
        if (activeQueries.length) {
            highlightTextLayer(textLayerDiv, activeQueries);
        }
    }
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

    if (elOptionInput.value.trim()) {
        runOptionAnalysis(elOptionInput.value);
    }
}

function parseOptionTerms(raw) {
    return String(raw || "")
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);
}

function highlightTextLayer(layerEl, terms) {
    const lowerTerms = terms.map((t) => t.toLowerCase());
    layerEl.querySelectorAll("span").forEach((sp) => {
        const txt = (sp.textContent || "").toLowerCase();
        const hit = lowerTerms.some((term) => txt.includes(term));
        sp.classList.toggle("hud-pdf-match", hit);
    });
}

function refreshHighlights() {
    const terms = parseOptionTerms(elOptionInput.value);
    elPagesContainer.querySelectorAll(".textLayer").forEach((layer) => {
        highlightTextLayer(layer, terms);
    });
}

/**
 * Analyze extracted PDF lines against one or more option/package keywords.
 * Structured result shape provides direct foundation for Phase 2 rule/option checks.
 */
export function analyzePdfOptions(pages, queryInput) {
    const terms = parseOptionTerms(queryInput);
    return terms.map((term) => {
        const needle = term.toLowerCase();
        const matches = [];
        for (const page of pages) {
            for (const line of page.lines) {
                if (line.toLowerCase().includes(needle)) {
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
    const results = analyzePdfOptions(extractedPages, queryInput);
    elOptionResults.replaceChildren();
    refreshHighlights();

    if (!results.length) {
        const empty = document.createElement("div");
        empty.className = "text-muted-hud";
        empty.textContent = "Enter comma-separated option keywords above or pick a preset chip.";
        elOptionResults.appendChild(empty);
        return;
    }

    results.forEach((res) => {
        const card = document.createElement("div");
        card.className = `hud-pdf-opt-item ${res.found ? "is-found" : "is-missing"}`;

        const head = document.createElement("div");
        head.className = "hud-pdf-opt-head";
        const name = document.createElement("span");
        name.textContent = res.term;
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
                const pageCard = elPagesContainer.querySelector(`.hud-pdf-page-card[data-page="${m.pageNum}"]`);
                pageCard?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            card.appendChild(btn);
        });

        elOptionResults.appendChild(card);
    });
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

async function fetchAndRenderPdf() {
    if (!targetId) {
        showError("Missing Document Target", "No action or service ID was provided.");
        return;
    }

    initHeader();
    showLoading(
        targetId.endsWith("_ocr")
            ? "Fetching factory PDF & running OCR (up to ~15s on first lookup)..."
            : "Fetching factory PDF...",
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

        if (!resp.ok) {
            let detail = `Lookup returned HTTP ${resp.status}.`;
            if (contentType.includes("application/json")) {
                const payload = await resp.json().catch(() => null);
                if (payload?.detail) detail = payload.detail;
            }
            showError(resp.status === 404 ? "Document Not Found" : "PDF Lookup Failed", detail);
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
        currentPdfBytes = new Uint8Array(buffer);
        const blob = new Blob([currentPdfBytes], { type: "application/pdf" });
        clearBlobUrl();
        currentBlobUrl = URL.createObjectURL(blob);
        btnDownload.disabled = false;
        btnPrint.disabled = false;

        try {
            showLoading("Rendering PDF & extracting option text...");
            const pdfjsLib = await loadPdfJs();
            // Pass a copy because PDF.js transfers the buffer to its Web Worker
            pdfDoc = await pdfjsLib.getDocument({ data: currentPdfBytes.slice() }).promise;
            elPageCount.textContent = `Pages: ${pdfDoc.numPages}`;
            elLoadingState.classList.add("is-hidden");
            await renderAllPages(pdfjsLib);
            await extractAllText();
        } catch (renderErr) {
            console.warn("PDF.js canvas render fell back to native viewer:", renderErr);
            elLoadingState.classList.add("is-hidden");
            renderIframeFallback(blob);
        }
    } catch (err) {
        showError("Connection Error", err?.message || "Could not load the PDF document.");
    }
}

document.getElementById("btnReloadServer")?.addEventListener("click", () => {
    activeServer = elServerSelect?.value || "auto";
    fetchAndRenderPdf();
});

document.getElementById("btnZoomIn")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "manual";
    currentScale = Math.min(3.0, +(currentScale + 0.25).toFixed(2));
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnZoomOut")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "manual";
    currentScale = Math.max(0.5, +(currentScale - 0.25).toFixed(2));
    renderAllPages(await loadPdfJs());
});

document.getElementById("btnZoomFit")?.addEventListener("click", async () => {
    if (!pdfDoc) return;
    zoomMode = "fit";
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
    if (pdfDoc && zoomMode === "fit") {
        renderAllPages(await loadPdfJs());
    }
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
    if (!elOptionInput.value.trim()) {
        runOptionAnalysis("");
    }
});

document.getElementById("pdfQuickChips")?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-kw]");
    if (!chip) return;
    const kw = chip.getAttribute("data-kw") || "";
    elOptionInput.value = kw;
    runOptionAnalysis(kw);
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

window.addEventListener("beforeunload", clearBlobUrl);

fetchAndRenderPdf();
