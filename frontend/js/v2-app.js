import {
    checkPricingPinStatus,
    clearAuthToken,
    fetchApiJson,
    getAuthToken,
    getPricingPinToken,
    isPricingPinRecentlyVerified,
    loginWithPasscode,
    openActionRedirect,
    trackTelemetryEvent,
    verifyPricingPin,
} from "./api.js?v=102";
import {
    claimTimerChime,
    createBackgroundTicker,
    createTimerChime,
    createTimerTabId,
    DURATION_MS,
    formatTimerValues,
    publishSharedTimerState,
    readSharedTimerState,
    subscribeSharedTimerState,
} from "./timer.js?v=102";
import {
    buildAutotempestCleanDealerUrl,
    buildAutotempestRetailFragment,
    buildAutotempestRetailPromptFragment,
    buildCarryOverAppUrl,
    buildDealerListingFragment,
    buildPricingPinPromptFragment,
    buildShelbyFragment,
    buildStoredCrFragment,
    buildVehicleSearchUrl,
    buildVinwizFragment,
    buildWholesaleValuePromptFragment,
    buildWholesaleValueResultFragment,
    createSafeModalImage,
    extractDefinitiveTrim,
    fetchAutotempestRetailLookup,
    fetchStoredCrLookup,
    fetchWholesaleMarketEstimate,
    formatOemPowertrain,
    getSelectedCarMaxOptions,
    isPickupTruckVehicle,
    normalizeTrimForSearch,
    renderCarMaxOptions,
    resolveTruckCabInfo,
    resolveTruckEngineInfo,
    stripClassicVinFillers,
} from "./vehicle-search.js?v=102";
import { decodeVinBatch, getMakeFromVin, MAKE_TO_DIV_ID } from "./vin-decoder.js?v=102";
import { extractVinFromText, initVinScanner } from "./vin-scanner.js?v=102";

const DEFAULT_LINKS_DATA_URL = "./data/links.json";
const STRICT_VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

const INTERNAL_APP_TRACK_IDS = Object.freeze({
    "./photos.html": "app:photos_retail",
    "./photos-wholesale.html": "app:photos_wholesale",
    "./pdf-viewer.html": "app:pdf_viewer",
    "./auction-scanner.html": "app:auction_scanner",
    "./redesign.html": "app:redesign_preview",
    "./index-legacy.html": "app:legacy_backup",
    "./index.html": "app:main_page",
});

const DIV_ID_TO_MAKE_KEY = {
    audi_div: "AUDI",
    bmw_div: "BMW",
    chrysler_div: "CHRYSLER",
    ford_div: "FORD",
    gm_div: "GM",
    honda_div: "HONDA",
    hyundai_div: "HYUNDAI",
    kia_div: "KIA",
    lexus_div: "LEXUS",
    lr_div: "LAND ROVER",
    maserati_div: "MASERATI",
    mazda_div: "MAZDA",
    mercedes_div: "MERCEDES-BENZ",
    mitsubishi_div: "MITSUBISHI",
    nissaninfiniti_div: "NISSAN",
    porsche_div: "PORSCHE",
    subaru_div: "SUBARU",
    tesla_div: "TESLA",
    toyota_div: "TOYOTA",
    volvo_div: "VOLVO",
};

const vehicleState = {
    vin: "",
    year: "",
    make: "",
    model: "",
    trim: "",
    displayTrim: "",
    rawTrim: "",
    nhtsaTrim: "",
    trimDefinitive: false,
    cylinders: "",
    displacementL: "",
    driveType: "",
    bodyClass: "",
    bodyCabType: "",
    doors: "",
    fuelType: "",
    fuelTypeSecondary: "",
    electrificationLevel: "",
    turbo: "",
    engineModel: "",
    jdpDescription: "",
    mileage: "",
    manualDrivetrain: "",
    manualCabType: "",
    manualEngineId: "",
    crScore: "",
    acGroup: "Clean",
    adjMmr: "",
    cmbg: "",
    wholesaleOptions: [],
};
window.vehicleSearchState = vehicleState;

function formatServiceName(service) {
    const names = {
        honda: "Honda",
        acura: "Acura",
        subaru: "Subaru",
        hyundai: "Hyundai",
        siriusxm: "SiriusXM",
        dealer_listing: "Active Dealer Listing",
        vw: "Volkswagen",
        kia: "Kia",
        nissan: "Nissan",
        infiniti: "Infiniti",
        vinwiz: "Classic VIN Decoder (1960–1980)",
        shelby: "Shelby Registry",
        stored_cr: "Archived Manheim CR",
        autotempest_retail: "AutoTempest Retail Pricing",
        wholesale_value: "Wholesale Market Value",
    };
    return names[service] || service.toUpperCase();
}

function resolveMakeKey(makeName) {
    if (!makeName) return "ALL";
    const divId = MAKE_TO_DIV_ID[makeName.toUpperCase()];
    return (divId && DIV_ID_TO_MAKE_KEY[divId]) || "ALL";
}

document.addEventListener("DOMContentLoaded", async () => {
    const PAGE_ID = (document.body?.dataset?.pageId || "main").trim() || "main";
    const LINKS_DATA_URL = (document.body?.dataset?.linksUrl || DEFAULT_LINKS_DATA_URL).trim() || DEFAULT_LINKS_DATA_URL;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    const isCoarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches === true;
    const isStandaloneApp =
        Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches) ||
        Boolean(window.matchMedia?.("(display-mode: fullscreen)")?.matches) ||
        window.navigator.standalone === true;
    const headerScannerLink = document.getElementById("btnHeaderAuctionScanner");
    if (headerScannerLink && !isStandaloneApp && !isCoarsePointer) {
        headerScannerLink.target = "_blank";
        headerScannerLink.rel = "noopener";
    }
    const enableParticleMotion = !prefersReducedMotion && !isCoarsePointer;
    // Initialize Midnight Telemetry Dynamic Cyan Particle Background
    if (typeof window.particlesJS === "function") {
        try {
            window.particlesJS("particles-js", {
                particles: {
                    number: { value: isCoarsePointer ? 35 : 75, density: { enable: true, value_area: 850 } },
                    color: { value: "#3CE8FF" },
                    shape: { type: "circle", stroke: { width: 0, color: "#0B1523" } },
                    opacity: { value: 0.45, random: false },
                    size: { value: 3.5, random: true },
                    line_linked: { enable: true, distance: 150, color: "#2A8C9E", opacity: 0.42, width: 1 },
                    move: { enable: enableParticleMotion, speed: 3.5, direction: "none", random: false, straight: false, out_mode: "out", bounce: false },
                },
                interactivity: {
                    detect_on: "window",
                    events: {
                        onhover: { enable: enableParticleMotion, mode: "grab" },
                        onclick: { enable: false, mode: "push" },
                        resize: true,
                    },
                    modes: {
                        grab: { distance: 145, line_linked: { opacity: 0.85 } },
                        push: { particles_nb: 3 },
                    },
                },
                retina_detect: true,
            });
        } catch (particlesErr) {
            console.warn("Particle background disabled:", particlesErr);
        }
    }

    const scannerModalEl = document.getElementById("vinScannerModal");
    function syncParticlesActivity() {
        const inst = window.pJSDom?.[0]?.pJS;
        if (!inst?.fn) return;
        const shouldPause = document.hidden || Boolean(scannerModalEl?.classList.contains("is-open"));
        if (shouldPause) inst.fn.pause?.();
        else inst.fn.resume?.();
    }
    document.addEventListener("visibilitychange", syncParticlesActivity);
    if (scannerModalEl && typeof MutationObserver === "function") {
        new MutationObserver(syncParticlesActivity).observe(scannerModalEl, { attributes: true, attributeFilter: ["class"] });
    }

    // DOM refs
    const makeSelect = document.getElementById("makeSelect");
    const vinInput = document.getElementById("vinInput");
    const onlineStatusPill = document.getElementById("onlineStatusPill");
    const onlineStatusLabel = document.getElementById("onlineStatusLabel");
    const apiStatusDot = document.getElementById("apiStatusDot");

    function setSystemOnlineState(online) {
        const isOnline = Boolean(online) && navigator.onLine !== false;
        if (onlineStatusLabel) onlineStatusLabel.textContent = isOnline ? "ONLINE" : "OFFLINE";
        apiStatusDot?.classList.toggle("err", !isOnline);
    }
    window.addEventListener("online", () => refreshAuthStatus());
    window.addEventListener("offline", () => setSystemOnlineState(false));
    const activeVehiclePill = document.getElementById("activeVehiclePill");
    const nhtsaSummaryBox = document.getElementById("nhtsaSummaryBox");
    const nhtsaRawArea = document.getElementById("txt_results");
    const btnToggleRawNhtsa = document.getElementById("btnToggleRawNhtsa");

    const fYear = document.getElementById("fYear");
    const fMake = document.getElementById("fMake");
    const fModel = document.getElementById("fModel");
    const fTrim = document.getElementById("fTrim");
    const fCyl = document.getElementById("fCyl");

    const matrixHeading = document.getElementById("matrixHeading");
    const matrixBody = document.getElementById("moduleMatrixBody");
    const miniGuideBar = document.getElementById("miniGuideBar");
    const fcaServerBar = document.getElementById("fcaServerBar");
    const fcaServerSelect = document.getElementById("fcaServerSelect");

    const execBar = document.getElementById("execBar");
    const execRecentRow = document.getElementById("execRecentRow");
    const execLogBody = document.getElementById("execLogBody");
    const execLastMsg = document.getElementById("execLastMsg");
    const execDot = document.getElementById("execDot");
    const btnToggleExec = document.getElementById("btnToggleExec");

    const serviceModal = document.getElementById("serviceModal");
    const serviceModalTitle = document.getElementById("serviceModalTitle");
    const serviceModalBody = document.getElementById("serviceModalBody");

    const changelogModal = document.getElementById("changelogModal");
    const changelogBody = document.getElementById("changelogBody");

    let linksConfig = { sidebarLeft: [], sidebarRight: [], makeModules: {}, universalModules: [], ownersManuals: [] };
    let currentFilter = "ALL";
    let currentNHTSAMake = "";
    let lastVinFetched = "";
    let lastSuccessfulOutputText = "";
    let decodeGeneration = 0;
    let activeDecodeController = null;
    let modalRequestId = 0;
    let activeModalController = null;

    const RECENT_VINS_KEY = "linksai_recent_vins";
    const MAX_RECENT_VINS = 5;
    const FCA_SERVER_KEY = "linksai_fca_server";
    let recentVins = (() => {
        try {
            const raw = JSON.parse(localStorage.getItem(RECENT_VINS_KEY) || "[]");
            return Array.isArray(raw)
                ? raw.filter((x) => x && STRICT_VIN_RE.test(x.vin)).slice(0, MAX_RECENT_VINS)
                : [];
        } catch {
            return [];
        }
    })();

    if (fcaServerSelect) {
        try {
            const savedSrv = localStorage.getItem(FCA_SERVER_KEY);
            if (savedSrv) fcaServerSelect.value = savedSrv;
        } catch {
            // Ignore storage restrictions
        }
        fcaServerSelect.addEventListener("change", () => {
            try {
                localStorage.setItem(FCA_SERVER_KEY, fcaServerSelect.value);
            } catch {
                // Ignore
            }
            appendLog("info", `Chrysler/FCA PDF server set -> ${fcaServerSelect.value}`);
        });
    }

    function renderRecentVins() {
        if (!execRecentRow) return;
        execRecentRow.replaceChildren();
        if (recentVins.length === 0) {
            execRecentRow.classList.add("is-hidden");
            return;
        }
        execRecentRow.classList.remove("is-hidden");
        const label = document.createElement("span");
        label.className = "hud-exec-recent-label";
        label.textContent = "Recent VINs:";
        execRecentRow.appendChild(label);

        recentVins.slice(0, MAX_RECENT_VINS).forEach((item) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "hud-exec-vin-chip";
            chip.dataset.recallVin = item.vin;
            chip.title = `Click to load ${item.vin} again`;
            const vSpan = document.createElement("span");
            vSpan.textContent = item.vin;
            chip.appendChild(vSpan);
            if (item.label) {
                const mSpan = document.createElement("span");
                mSpan.className = "hud-exec-vin-chip-meta";
                mSpan.textContent = item.label;
                chip.appendChild(mSpan);
            }
            execRecentRow.appendChild(chip);
        });
    }

    function saveRecentVin(vin, label = "") {
        if (!STRICT_VIN_RE.test(vin)) return;
        const existing = recentVins.find((x) => x.vin === vin);
        const cleanLabel = label || existing?.label || "";
        recentVins = [{ vin, label: cleanLabel }, ...recentVins.filter((x) => x.vin !== vin)].slice(0, MAX_RECENT_VINS);
        try {
            localStorage.setItem(RECENT_VINS_KEY, JSON.stringify(recentVins));
        } catch {
            // Ignore
        }
        renderRecentVins();
    }

    function recallVin(vin) {
        if (!vinInput || !STRICT_VIN_RE.test(vin)) return;
        vinInput.value = vin;
        lastVinFetched = "";
        handleVinInput();
        vinInput.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function buildLinkifiedLogNode(message) {
        const span = document.createElement("span");
        const vinRe = /\b([A-HJ-NPR-Z0-9]{17})\b/g;
        let lastIdx = 0;
        let match;
        while ((match = vinRe.exec(message)) !== null) {
            if (match.index > lastIdx) {
                span.appendChild(document.createTextNode(message.slice(lastIdx, match.index)));
            }
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "hud-exec-vin-link";
            btn.dataset.recallVin = match[1];
            btn.title = `Click to load ${match[1]} again`;
            btn.textContent = match[1];
            span.appendChild(btn);
            lastIdx = vinRe.lastIndex;
        }
        if (lastIdx < message.length) {
            span.appendChild(document.createTextNode(message.slice(lastIdx)));
        }
        return span;
    }

    function appendLog(level, message) {
        if (!execLogBody || !execLastMsg || !execDot) return;
        const ts = new Date().toTimeString().slice(0, 8);
        const line = document.createElement("div");
        line.className = "hud-log-line";
        const t = document.createElement("span");
        t.className = "hud-log-time";
        t.textContent = `[${ts}]`;
        const tag = document.createElement("span");
        tag.className = `hud-log-tag ${level}`;
        tag.textContent = `[${level.toUpperCase()}]`;
        const msg = buildLinkifiedLogNode(message);
        line.append(t, tag, msg);
        execLogBody.prepend(line);
        execLastMsg.textContent = `[${ts}] ${message}`;
        execDot.className = `hud-pulse-dot ${level === "err" ? "err" : level === "warn" ? "warn" : ""}`.trim();
    }

    renderRecentVins();

    function setActivePill(status, text) {
        if (!activeVehiclePill) return;
        activeVehiclePill.replaceChildren();
        const dot = document.createElement("span");
        dot.className = `hud-pulse-dot ${status === "warn" ? "warn" : status === "err" ? "err" : ""}`.trim();
        const label = document.createElement("span");
        label.textContent = text;
        activeVehiclePill.append(dot, label);
    }

    function showSummary(text, isVisible = true) {
        if (!nhtsaSummaryBox) return;
        nhtsaSummaryBox.textContent = text;
        nhtsaSummaryBox.classList.toggle("is-hidden", !isVisible || !text);
    }

    function buildSearchUrl(site) {
        const activeVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        return buildVehicleSearchUrl(site, vehicleState, activeVin, getSelectedCarMaxOptions(document));
    }

    function updateSearchLinks() {
        document.querySelectorAll("[data-search-site]").forEach((anchor) => {
            anchor.setAttribute("href", buildSearchUrl(anchor.getAttribute("data-search-site")));
        });
        const carryVin = (vinInput?.value || vehicleState.vin || "")
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");
        document.querySelectorAll("[data-carry-app]").forEach((anchor) => {
            anchor.setAttribute(
                "href",
                buildCarryOverAppUrl(anchor.getAttribute("data-carry-app"), vehicleState, carryVin),
            );
        });
    }

    renderCarMaxOptions(document.getElementById("carmaxOptionsWrap"), updateSearchLinks);

    function syncInputsFromState() {
        if (fYear) fYear.value = vehicleState.year;
        if (fMake) fMake.value = vehicleState.make;
        if (fModel) fModel.value = vehicleState.model;
        if (fTrim) fTrim.value = vehicleState.trim;
        if (fCyl) fCyl.value = vehicleState.cylinders;
        updateSearchLinks();
    }

    let trimVerifyGeneration = 0;
    let activeTrimVerifyController = null;
    let userEditedTrim = false;
    let jdpStatus = { blocked: false, cooldownSec: 0 };

    function styleJdPowerBadge(badgeEl) {
        if (!badgeEl) return;
        if (jdpStatus.blocked) {
            const mins = Math.max(1, Math.ceil((jdpStatus.cooldownSec || 60) / 60));
            badgeEl.className = "hud-badge hud-badge-warn";
            badgeEl.textContent = "BROWSER LINK";
            badgeEl.title = `J.D. Power PDF builder cooling down (~${mins}m left) — opens directly on J.D. Power`;
        } else {
            badgeEl.className = "hud-badge hud-badge-ok";
            badgeEl.textContent = "1-CLICK";
            badgeEl.title = "Searchable server-built J.D. Power PDF with auto-highlighted options";
        }
    }

    function applyJdPowerStatus(blocked, cooldownSec = 0) {
        const nextBlocked = Boolean(blocked);
        const nextSec = Math.max(0, Number(cooldownSec) || 0);
        const changed = nextBlocked !== jdpStatus.blocked;
        jdpStatus = { blocked: nextBlocked, cooldownSec: nextSec };
        document.querySelectorAll("[data-jdp-status-badge]").forEach(styleJdPowerBadge);
        if (changed && nextBlocked) {
            const mins = Math.max(1, Math.ceil((nextSec || 60) / 60));
            appendLog("warn", `J.D. Power PDF builder cooling down (~${mins}m) — opens directly on J.D. Power.`);
        }
    }

    function syncStateFromInputs() {
        vehicleState.year = fYear?.value.trim() || "";
        vehicleState.make = fMake?.value.trim() || "";
        vehicleState.model = fModel?.value.trim() || "";
        vehicleState.trim = fTrim?.value.trim() || "";
        vehicleState.cylinders = fCyl?.value.trim() || "";
        updateSearchLinks();
    }

    fTrim?.addEventListener("input", () => {
        userEditedTrim = true;
        vehicleState.displayTrim = "";
    });

    function resetVehicleState() {
        if (activeTrimVerifyController) {
            activeTrimVerifyController.abort();
            activeTrimVerifyController = null;
        }
        trimVerifyGeneration += 1;
        userEditedTrim = false;
        vehicleState.vin = "";
        vehicleState.year = "";
        vehicleState.make = "";
        vehicleState.model = "";
        vehicleState.trim = "";
        vehicleState.displayTrim = "";
        vehicleState.rawTrim = "";
        vehicleState.nhtsaTrim = "";
        vehicleState.trimDefinitive = false;
        vehicleState.cylinders = "";
        vehicleState.displacementL = "";
        vehicleState.driveType = "";
        vehicleState.bodyClass = "";
        vehicleState.bodyCabType = "";
        vehicleState.doors = "";
        vehicleState.fuelType = "";
        vehicleState.fuelTypeSecondary = "";
        vehicleState.electrificationLevel = "";
        vehicleState.turbo = "";
        vehicleState.engineModel = "";
        vehicleState.jdpDescription = "";
        vehicleState.mileage = "";
        vehicleState.manualDrivetrain = "";
        vehicleState.manualCabType = "";
        vehicleState.manualEngineId = "";
        vehicleState.crScore = "";
        vehicleState.acGroup = "Clean";
        vehicleState.adjMmr = "";
        vehicleState.cmbg = "";
        vehicleState.wholesaleOptions = [];
        syncInputsFromState();
    }

    async function crossVerifyTrimWithJdPower(vin, vehicle) {
        const nhtsaTrim = String(vehicle?.Trim || "").trim();
        const nhtsaTrim2 = String(vehicle?.Trim2 || "").trim();
        const nhtsaSeries = String(vehicle?.Series || "").trim();
        if (!nhtsaTrim && !nhtsaSeries) return;
        if (authRequired && !getAuthToken()) return;

        if (activeTrimVerifyController) activeTrimVerifyController.abort();
        const ctrl = new AbortController();
        activeTrimVerifyController = ctrl;
        const gen = ++trimVerifyGeneration;
        const qs = new URLSearchParams();
        if (vehicleState.year) qs.set("year", vehicleState.year);
        if (vehicleState.make) qs.set("make", vehicleState.make);
        if (vehicleState.model) qs.set("model", vehicleState.model);
        if (nhtsaTrim) qs.set("nhtsa_trim", nhtsaTrim);
        if (nhtsaTrim2) qs.set("nhtsa_trim2", nhtsaTrim2);
        if (nhtsaSeries) qs.set("nhtsa_series", nhtsaSeries);

        try {
            const res = await fetchApiJson(
                `/api/v1/jdpower/trim/${encodeURIComponent(vin)}?${qs.toString()}`,
                28000,
                { skipAuthClear: true, signal: ctrl.signal },
            );
            if (res && typeof res.blocked === "boolean") {
                applyJdPowerStatus(res.blocked, res.cooldown_remaining_seconds || 0);
            }
            if (gen !== trimVerifyGeneration || ctrl.signal.aborted || vehicleState.vin !== vin) return;
            if (res?.description) {
                vehicleState.jdpDescription = String(res.description).trim();
                updateSearchLinks();
            }
            if (vehicleState.trimDefinitive || userEditedTrim) return;

            if (res?.matched && res.verified_trim) {
                const screenTrim = String(res.verified_trim).trim();
                const queryTrim = String(
                    res.search_trim ||
                        normalizeTrimForSearch(screenTrim, {
                            make: vehicleState.make,
                            model: vehicleState.model,
                            rawNhtsaTrim: nhtsaTrim,
                        }),
                ).trim();
                vehicleState.displayTrim = screenTrim;
                vehicleState.trim = queryTrim || screenTrim;
                vehicleState.rawTrim = String(res.jdp_trim || screenTrim).trim();
                syncInputsFromState();
                setActivePill(
                    "ok",
                    `${vehicleState.year} ${vehicleState.make} ${vehicleState.model} • ${screenTrim}`.trim(),
                );
                const queryNote = queryTrim && queryTrim !== screenTrim ? ` [query trim: ${queryTrim}]` : "";
                appendLog("ok", `Verified Trim (${vin}): ${screenTrim} (NHTSA + J.D. Power)${queryNote}`);
            } else if (res?.available && res.jdp_trim) {
                const nhtsaLabel = [nhtsaTrim || nhtsaSeries, nhtsaTrim && nhtsaTrim2 ? nhtsaTrim2 : ""].filter(Boolean).join(" / ");
                if (res.reason === "ambiguous_toyota_multi_trim_vds") {
                    const warnLine = `Note: Toyota shares this VIN pattern across multiple grades (beyond NHTSA '${nhtsaLabel}' & J.D. Power base '${res.jdp_trim}' fallback) — check Official Toyota VIN Specs or Manheim for exact trim.`;
                    if (lastSuccessfulOutputText) {
                        lastSuccessfulOutputText = lastSuccessfulOutputText.replace(
                            "Source: NHTSA — verify trim and options independently.",
                            warnLine,
                        );
                        showSummary(lastSuccessfulOutputText);
                    }
                    appendLog(
                        "info",
                        `Trim unverified (${vin}) — Toyota multi-grade VIN pattern (NHTSA: ${nhtsaLabel}; J.D. Power base fallback: ${res.jdp_trim}); left blank — check Official Toyota VIN Specs or Manheim.`,
                    );
                } else {
                    appendLog("info", `Trim unverified (${vin}) — NHTSA (${nhtsaLabel}) ≠ J.D. Power (${res.jdp_trim}); left blank to avoid false filter.`);
                }
            }
        } catch (err) {
            if (gen === trimVerifyGeneration && !ctrl.signal.aborted && err?.name !== "AbortError") {
                appendLog("info", `J.D. Power trim cross-check skipped for ${vin} (${err?.message || "timed out"}).`);
            }
        } finally {
            if (activeTrimVerifyController === ctrl) activeTrimVerifyController = null;
        }
    }

    [fYear, fMake, fModel, fTrim, fCyl].forEach((el) => {
        el?.addEventListener("input", syncStateFromInputs);
    });

    function renderSidebarColumn(containerId, sections) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.replaceChildren();
        (sections || []).forEach((sec) => {
            const panel = document.createElement("div");
            panel.className = "hud-sidebar";
            const hdr = document.createElement("div");
            hdr.className = "hud-panel-header";
            const h2 = document.createElement("h2");
            h2.className = "hud-panel-title";
            h2.textContent = sec.title;
            hdr.appendChild(h2);

            const ul = document.createElement("ul");
            ul.className = "hud-link-list";
            (sec.links || []).forEach((lnk) => {
                const li = document.createElement("li");
                const a = document.createElement("a");
                a.href = lnk.href || "#";
                if (lnk.href && !lnk.service && !lnk.action) {
                    const isSameWindowAppNav =
                        lnk.href === "./auction-scanner.html" && (isStandaloneApp || isCoarsePointer);
                    const isSameWindowPdfNav = lnk.href === "./pdf-viewer.html" && isStandaloneApp;
                    if (!isSameWindowAppNav && !isSameWindowPdfNav) {
                        a.target = "_blank";
                        a.rel = "noopener";
                    }
                    if (
                        lnk.href === "./auction-scanner.html" ||
                        lnk.href === "./pdf-viewer.html" ||
                        lnk.href === "./redesign.html" ||
                        lnk.href === "./index.html"
                    ) {
                        a.dataset.carryApp = lnk.href;
                    }
                }
                if (lnk.trackId) a.dataset.trackId = lnk.trackId;
                if (lnk.site) a.dataset.searchSite = lnk.site;
                if (lnk.action) a.dataset.action = lnk.action;
                if (lnk.service) a.dataset.service = lnk.service;
                if (lnk.noVin) a.dataset.noVin = "true";
                if (lnk.copyVin) a.dataset.copyVin = "true";
                if (lnk.tag === "PDF") a.dataset.pdf = "true";
                if (lnk.label) a.dataset.docTitle = lnk.label;

                const span = document.createElement("span");
                span.textContent = lnk.label;
                a.appendChild(span);

                if (lnk.tag) {
                    const t = document.createElement("span");
                    t.className = `hud-link-tag ${lnk.tagClass || ""}`.trim();
                    t.textContent = lnk.tag;
                    a.appendChild(t);
                }
                li.appendChild(a);
                ul.appendChild(li);
            });
            panel.append(hdr, ul);
            container.appendChild(panel);
        });
    }

    let cachedVaultVin = "";
    let cachedVaultDocs = [];
    let vaultFetchGeneration = 0;
    let activeVaultController = null;

    async function fetchVinVaultDocs(vin) {
        if (activeVaultController) {
            activeVaultController.abort();
            activeVaultController = null;
        }
        const clean = String(vin || "").trim().toUpperCase();
        const gen = ++vaultFetchGeneration;
        if (!STRICT_VIN_RE.test(clean)) {
            if (cachedVaultDocs.length || cachedVaultVin) {
                cachedVaultVin = "";
                cachedVaultDocs = [];
                renderModuleMatrix();
            }
            return;
        }
        if (cachedVaultVin !== clean) {
            cachedVaultVin = clean;
            cachedVaultDocs = [];
            renderModuleMatrix();
        }
        if (authRequired && (!isAuthenticated || !getAuthToken())) return;
        const ctrl = new AbortController();
        activeVaultController = ctrl;
        try {
            const res = await fetchApiJson(`/api/v1/vault/vin/${encodeURIComponent(clean)}`, 8000, {
                skipAuthClear: true,
                signal: ctrl.signal,
            });
            if (gen !== vaultFetchGeneration || ctrl.signal.aborted || cachedVaultVin !== clean) return;
            cachedVaultDocs = Array.isArray(res?.documents) ? res.documents : [];
            renderModuleMatrix();
            if (cachedVaultDocs.length) {
                appendLog(
                    "ok",
                    `Found ${cachedVaultDocs.length} cached PDF document(s) for ${clean}: ${cachedVaultDocs.map((d) => d.label).join(", ")}.`,
                );
            }
        } catch {
            // Silent fail; live OEM/universal links remain fully usable
        } finally {
            if (activeVaultController === ctrl) activeVaultController = null;
        }
    }

    function renderModuleMatrix() {
        const make = makeSelect?.value || "ALL";
        const makeRows =
            make !== "ALL" && linksConfig.makeModules?.[make]
                ? linksConfig.makeModules[make].map((r) => ({ ...r, scope: make }))
                : [];
        const univRows = (linksConfig.universalModules || []).map((r) => ({ ...r, scope: "UNIVERSAL" }));
        const activeVinNow = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        const vaultRows =
            cachedVaultVin && cachedVaultVin === activeVinNow && cachedVaultDocs.length
                ? cachedVaultDocs.map((doc) => {
                      const dt = doc.cached_at_utc ? ` • ${String(doc.cached_at_utc).slice(0, 10)}` : "";
                      const sz = doc.size_kb ? ` • ${doc.size_kb} KB` : "";
                      return {
                          title: `${doc.label} (Cached)`,
                          desc: `Saved in server cache${dt}${sz} — opens instantly in PDF Viewer.`,
                          scope: "CACHED",
                          type: "PDF",
                          status: doc.ocr_applied ? "CACHED OCR" : "CACHED",
                          badge: "ok",
                          vaultDocId: doc.doc_id,
                          vaultVin: doc.vin || activeVinNow,
                          docTitle: doc.label,
                      };
                  })
                : [];
        const combined = [...vaultRows, ...makeRows, ...univRows].filter((row) => {
            if (currentFilter === "MAKE") return row.scope !== "UNIVERSAL";
            if (currentFilter === "UNIVERSAL") return row.scope === "UNIVERSAL" || row.scope === "CACHED";
            if (currentFilter === "POP-UP") return row.type === "POP-UP";
            return true;
        });

        if (matrixHeading) {
            matrixHeading.textContent = `OEM & Universal Tools // ${make === "ALL" ? "ALL MAKES" : make} (${combined.length})`;
        }
        if (miniGuideBar) {
            miniGuideBar.style.display = make === "BMW" ? "flex" : "none";
        }
        if (fcaServerBar) {
            fcaServerBar.style.display = make === "CHRYSLER" ? "flex" : "none";
        }
        if (!matrixBody) return;
        matrixBody.replaceChildren();

        combined.forEach((row) => {
            const tr = document.createElement("tr");
            const tdTitle = document.createElement("td");
            const titleSpan = document.createElement("span");
            titleSpan.className = "hud-cell-title";
            titleSpan.textContent = row.title;
            const descSpan = document.createElement("span");
            descSpan.className = "hud-cell-sub";
            descSpan.textContent = row.desc;
            tdTitle.append(titleSpan, descSpan);

            const tdScope = document.createElement("td");
            tdScope.className = "font-mono";
            tdScope.textContent = row.scope;

            const tdType = document.createElement("td");
            const typeBadge = document.createElement("span");
            typeBadge.className = `hud-badge ${row.type === "POP-UP" || row.type === "PDF" ? "hud-badge-info" : "hud-badge-muted"}`;
            typeBadge.textContent = row.type;
            tdType.appendChild(typeBadge);

            const tdStatus = document.createElement("td");
            const stBadge = document.createElement("span");
            stBadge.className = `hud-badge hud-badge-${row.badge || "ok"}`;
            stBadge.textContent = row.status;
            if (row.action === "jdpower_sticker") {
                stBadge.dataset.jdpStatusBadge = "1";
                styleJdPowerBadge(stBadge);
            }
            tdStatus.appendChild(stBadge);

            const tdAct = document.createElement("td");
            const btn = document.createElement("a");
            btn.className = "hud-btn hud-btn-primary hud-btn-xs";
            btn.textContent = row.vaultDocId ? "Open PDF" : (row.copyVin ? "Copy VIN & Open" : "Open");
            btn.href = row.href || "#";
            if (row.href && !row.action && !row.service && !row.vaultDocId) {
                btn.target = "_blank";
                btn.rel = "noopener";
            }
            if (row.vaultDocId) {
                btn.dataset.vaultDoc = row.vaultDocId;
                btn.dataset.vaultVin = row.vaultVin || "";
                btn.dataset.trackId = "vault:cached_pdf";
            } else if (row.trackId) {
                btn.dataset.trackId = row.trackId;
            }
            if (row.action) btn.dataset.action = row.action;
            if (row.service) btn.dataset.service = row.service;
            if (row.site) btn.dataset.searchSite = row.site;
            if (row.noVin) btn.dataset.noVin = "true";
            if (row.copyVin) btn.dataset.copyVin = "true";
            if (row.type === "PDF") btn.dataset.pdf = "true";
            if (row.docTitle || row.title) {
                btn.dataset.docTitle = row.docTitle || `${row.scope !== "UNIVERSAL" ? `${row.scope} ` : ""}${row.title}`.trim();
            }
            tdAct.appendChild(btn);

            tr.append(tdTitle, tdScope, tdType, tdStatus, tdAct);
            matrixBody.appendChild(tr);
        });
        updateSearchLinks();
    }

    function applyMakeSelection(makeKey) {
        if (!makeSelect) return;
        const resolved = makeModulesHas(makeKey) ? makeKey : resolveMakeKey(makeKey);
        makeSelect.value = resolved;
        renderModuleMatrix();
    }

    function makeModulesHas(key) {
        return Boolean(key && linksConfig.makeModules && linksConfig.makeModules[key]);
    }

    // Load modular JSON registry asynchronously without blocking event-listener registration
    async function loadLinksRegistry() {
        try {
            const resp = await fetch(LINKS_DATA_URL);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            linksConfig = await resp.json();
            renderSidebarColumn("leftSidebarContainer", linksConfig.sidebarLeft);
            renderSidebarColumn("rightSidebarContainer", linksConfig.sidebarRight);

            const manualsGrid = document.getElementById("manualsGrid");
            const manualsHeading = document.getElementById("manualsHeading");
            const manualsList = linksConfig.ownersManuals || [];
            if (manualsHeading) {
                manualsHeading.textContent = `OEM Owner's Manuals (${manualsList.length} Makes)`;
            }
            if (manualsGrid) {
                manualsGrid.replaceChildren();
                manualsList.forEach(({ brand, url, trackId }) => {
                    const a = document.createElement("a");
                    a.className = "hud-manual-pill";
                    a.href = url;
                    a.target = "_blank";
                    a.rel = "noopener";
                    a.dataset.trackId =
                        trackId ||
                        `manual:${String(brand || "")
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "_")
                            .replace(/^_+|_+$/g, "")}`;
                    a.textContent = brand;
                    manualsGrid.appendChild(a);
                });
            }
            const activeMakeNow = currentNHTSAMake || vehicleState.make || makeSelect?.value || "ALL";
            applyMakeSelection(activeMakeNow);
            updateSearchLinks();
            appendLog("ok", "Tool directory ready.");
        } catch (err) {
            appendLog("err", `Could not load tool directory: ${err.message}`);
        }
    }

    // Service Pop-up Modal Helpers
    function openServiceModal(title, bodyEl) {
        if (!serviceModal || !serviceModalTitle || !serviceModalBody) return;
        serviceModalTitle.textContent = title;
        serviceModalBody.replaceChildren(bodyEl);
        serviceModal.classList.add("is-open");
    }

    function createSpecList(rows) {
        const list = document.createElement("div");
        list.className = "hud-spec-list";
        rows.forEach(([label, val, highlight]) => {
            const row = document.createElement("div");
            row.className = "hud-spec-row";
            const k = document.createElement("span");
            k.className = "hud-spec-key";
            k.textContent = label;
            const v = document.createElement("span");
            v.className = "hud-spec-val font-mono";
            if (highlight) {
                v.style.color = "var(--accent-cyan)";
                v.style.fontWeight = "700";
            }
            v.textContent = val;
            row.append(k, v);
            list.appendChild(row);
        });
        return list;
    }

    function renderServiceResult(service, data) {
        if (!serviceModalBody || !serviceModalTitle) return;
        serviceModalBody.replaceChildren();

        if (service === "dealer_listing") {
            serviceModalTitle.textContent = `Active Dealer Listing Check — ${data.vin || ""}`;
            serviceModalBody.appendChild(
                buildDealerListingFragment(data, createSpecList, {
                    onRefresh: () => handleServiceClick("dealer_listing", { refresh: true }),
                }),
            );
            return;
        }

        if (service === "shelby") {
            serviceModalTitle.textContent = `Shelby Registry VIN Validation — ${data.vin || ""}`;
            serviceModalBody.appendChild(buildShelbyFragment(data, createSpecList));
            return;
        }

        if (service === "vinwiz") {
            serviceModalTitle.textContent = `Classic VIN Decoder (1960–1980) — ${data.vin || ""}`;
            serviceModalBody.appendChild(buildVinwizFragment(data, createSpecList));
            return;
        }

        if (service === "stored_cr") {
            serviceModalTitle.textContent = `Archived Manheim CR — ${data.vin || ""}`;
            serviceModalBody.appendChild(buildStoredCrFragment(data, createSpecList));
            return;
        }

        if (service === "autotempest_retail") {
            const vObj = data?.vehicle || {};
            const titleLabel =
                [vObj.year, vObj.make, vObj.model, vObj.trim].filter(Boolean).join(" ").trim() ||
                data?.vin ||
                "Vehicle";
            serviceModalTitle.textContent = `AutoTempest Retail Pricing — ${titleLabel}`;
            serviceModalBody.appendChild(
                buildAutotempestRetailFragment(data, createSpecList, {
                    onRecheck: ({ mileage, force }) =>
                        runAutotempestEstimate({
                            mileage,
                            trim: vObj.trim || vehicleState.trim,
                            drivetrain: vObj.drivetrain || vehicleState.manualDrivetrain || undefined,
                            cabType: vObj.cabType || undefined,
                            cabKeyword: vObj.cabKeyword || "",
                            engine: vObj.engine || "",
                            cylinders: vObj.cylinders || vehicleState.cylinders,
                            fuelType: vObj.fuelType || "",
                            displacementL: vObj.displacementL || "",
                            force: Boolean(force),
                        }),
                }),
            );
            return;
        }

        if (service === "wholesale_value") {
            const inp = data?.input || {};
            const titleLabel =
                [inp.year, inp.make, inp.model, inp.trim].filter(Boolean).join(" ").trim() ||
                inp.vin ||
                "Vehicle";
            serviceModalTitle.textContent = `Wholesale Market Value — ${titleLabel}`;
            serviceModalBody.appendChild(
                buildWholesaleValueResultFragment(data, createSpecList, {
                    onEditInputs: () => handleServiceClick("wholesale_value"),
                }),
            );
            return;
        }

        if (service === "siriusxm") {
            serviceModalTitle.textContent = `SiriusXM Radio & Trial — ${data.vin || ""}`;
            if (!data.equipped) {
                const badge = document.createElement("span");
                badge.className = "hud-badge hud-badge-muted";
                badge.textContent = "NOT EQUIPPED / NO RADIO FOUND";
                const msg = document.createElement("div");
                msg.className = "text-muted-hud";
                msg.textContent = data.message || "No factory SiriusXM radio found for this VIN.";
                serviceModalBody.append(badge, msg);
                return;
            }
            const statusText = data.service_status || data.device_status || "Equipped";
            const badge = document.createElement("span");
            badge.className = `hud-badge ${/active/i.test(statusText) ? "hud-badge-ok" : "hud-badge-info"}`;
            badge.textContent = `RADIO ****${data.radio_id_last4 || "N/A"} // ${statusText}`;
            const rows = [];
            if (data.vehicle) rows.push(["Vehicle", data.vehicle]);
            if (data.radio_id_last4) rows.push(["Radio ID (Last 4)", data.radio_id_last4, true]);
            if (data.device_status) rows.push(["Device State", data.device_status]);
            if (Array.isArray(data.capabilities) && data.capabilities.length) {
                rows.push(["Capabilities", data.capabilities.join(", ")]);
            }
            if (data.plan_name) rows.push(["Plan", data.plan_name, true]);
            if (data.plan_start || data.plan_end) {
                rows.push(["Plan Window", `${String(data.plan_start).slice(0, 10)} → ${String(data.plan_end).slice(0, 10)}`]);
            }
            if (data.promo_code) rows.push(["Promo Code", data.promo_code]);
            serviceModalBody.append(badge, createSpecList(rows));
            return;
        }

        if (service === "subaru") {
            serviceModalTitle.textContent = `Subaru Vehicle Details — ${data.vin || ""}`;
            const extLabel = data.exteriorColorName
                ? `${data.exteriorColorName} (${data.exteriorColorCode || ""})`
                : (data.exteriorColorCode || "N/A");
            const img = createSafeModalImage(data.image_url, "Subaru Factory Color Image");
            if (img) serviceModalBody.appendChild(img);
            const specRows = [
                ["Vehicle", `${data.year || ""} ${data.model || ""}`.trim()],
                ["Trim / Option", `${data.trim || ""} ${data.option || ""}`.trim()],
            ];
            const powertrain = formatOemPowertrain(data);
            if (powertrain) specRows.push(["Powertrain", powertrain]);
            specRows.push(["Colors", `Ext: ${extLabel} | Int: ${data.interiorColorCode || "N/A"}`]);
            serviceModalBody.appendChild(createSpecList(specRows));
            return;
        }

        serviceModalTitle.textContent = `${formatServiceName(service)} Vehicle Details — ${data.vin || ""}`;
        const img = createSafeModalImage(data.image_url, `${formatServiceName(service)} Vehicle Image`);
        if (img) serviceModalBody.appendChild(img);
        const rows = [];
        if (data.color_label) rows.push(["Exterior Color", data.color_label]);
        if (data.vehicle) rows.push(["Vehicle", data.vehicle]);
        if (data.trim) {
            const cleanTrim = extractDefinitiveTrim(data.trim, data.model || vehicleState.model);
            rows.push(["Definitive Trim", cleanTrim || data.trim, true]);
            if (data.factory_spec && data.factory_spec !== (cleanTrim || data.trim)) {
                rows.push(["Factory Spec", data.factory_spec]);
            } else if (cleanTrim && cleanTrim !== data.trim) {
                rows.push(["Factory Spec", data.trim]);
            }
        } else if (data.details) {
            const p = document.createElement("p");
            p.textContent = data.details;
            serviceModalBody.appendChild(p);
        }
        if (typeof data.open_recalls === "number") {
            rows.push(["Open Recalls", String(data.open_recalls), data.open_recalls > 0]);
        }
        if (data.refresh_date) {
            rows.push(["Data As Of", data.refresh_date]);
        }
        if (data.model_id) rows.push(["Model Code", data.model_id, true]);
        if (rows.length) serviceModalBody.appendChild(createSpecList(rows));
    }

    function renderNhtsaSafetyModal(year, make, model, recallsData, complaintsData) {
        const recalls = Array.isArray(recallsData?.results) ? recallsData.results : [];
        const complaints = Array.isArray(complaintsData?.results) ? complaintsData.results : [];
        serviceModalTitle.textContent = `NHTSA Safety — ${year} ${make} ${model}`.trim();
        serviceModalBody.replaceChildren();

        const bar = document.createElement("div");
        bar.className = "hud-chip-row";
        const rBadge = document.createElement("span");
        rBadge.className = `hud-badge ${recalls.length ? "hud-badge-err" : "hud-badge-ok"}`;
        rBadge.textContent = `Safety Recalls: ${recalls.length}`;
        const cBadge = document.createElement("span");
        cBadge.className = "hud-badge hud-badge-muted";
        cBadge.textContent = `Owner Complaints: ${complaints.length}`;
        bar.append(rBadge, cBadge);
        serviceModalBody.appendChild(bar);

        if (!recalls.length) {
            const p = document.createElement("div");
            p.className = "text-muted-hud";
            p.textContent = "No NHTSA safety recalls listed for this model year.";
            serviceModalBody.appendChild(p);
        } else {
            recalls.forEach((rec) => {
                const card = document.createElement("div");
                card.className = "hud-safety-card";
                const t = document.createElement("div");
                t.className = "hud-safety-title";
                t.textContent = `${rec.NHTSACampaignNumber || "Recall"} — ${rec.Component || "Component"}`;
                const s = document.createElement("div");
                s.textContent = rec.Summary || "";
                card.append(t, s);
                if (rec.Remedy) {
                    const rem = document.createElement("div");
                    rem.className = "text-muted-hud";
                    rem.style.marginTop = "4px";
                    rem.textContent = `Remedy: ${rec.Remedy}`;
                    card.appendChild(rem);
                }
                serviceModalBody.appendChild(card);
            });
        }

        if (complaints.length) {
            const h = document.createElement("div");
            h.className = "hud-sidebar-label";
            h.style.marginTop = "6px";
            h.textContent = `Recent Complaints (Showing ${Math.min(5, complaints.length)} of ${complaints.length})`;
            serviceModalBody.appendChild(h);

            complaints.slice(0, 5).forEach((comp) => {
                const card = document.createElement("div");
                card.className = "hud-safety-card";
                const meta = document.createElement("div");
                meta.className = "font-mono";
                meta.style.color = "var(--accent-cyan)";
                meta.textContent = `${comp.components || "General"} (${comp.dateComplaintFiled || comp.dateOfIncident || "Date N/A"})`;
                const s = document.createElement("div");
                const txt = String(comp.summary || "").trim();
                s.textContent = txt.length > 260 ? `${txt.slice(0, 257)}...` : txt;
                card.append(meta, s);
                serviceModalBody.appendChild(card);
            });
        }
    }

    function closeServiceModal() {
        modalRequestId += 1;
        if (activeModalController) {
            activeModalController.abort();
            activeModalController = null;
        }
        serviceModal?.classList.remove("is-open");
    }

    async function handleNhtsaSafetyClick() {
        syncStateFromInputs();
        const { year, make, model } = vehicleState;
        if (!year || !make || !model) {
            const msg = "Enter a 17-character VIN (or fill Year, Make, Model under Vehicle Search) for NHTSA Recalls & Complaints.";
            showSummary(msg);
            appendLog("warn", msg);
            return;
        }
        if (activeModalController) activeModalController.abort();
        const ctrl = new AbortController();
        activeModalController = ctrl;
        const reqId = ++modalRequestId;
        const timeoutId = setTimeout(() => ctrl.abort(), 12000);

        reportClientMetric("search_site", "nhtsa_safety", "NHTSA Recalls & Complaints");
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent = "Loading official NHTSA recalls & complaints...";
        openServiceModal(`Checking NHTSA Safety — ${year} ${make} ${model}`, loading);

        const qs = new URLSearchParams({ make, model, modelYear: year }).toString();
        try {
            const [recResp, compResp] = await Promise.all([
                fetch(`https://api.nhtsa.gov/recalls/recallsByVehicle?${qs}`, { signal: ctrl.signal }),
                fetch(`https://api.nhtsa.gov/complaints/complaintsByVehicle?${qs}`, { signal: ctrl.signal }),
            ]);
            if (reqId !== modalRequestId) return;
            if (!recResp.ok && !compResp.ok) throw new Error("NHTSA safety database could not be reached.");
            const [recData, compData] = await Promise.all([
                recResp.ok ? recResp.json() : Promise.resolve({ results: [] }),
                compResp.ok ? compResp.json() : Promise.resolve({ results: [] }),
            ]);
            if (reqId !== modalRequestId) return;
            renderNhtsaSafetyModal(year, make, model, recData, compData);
            appendLog("ok", `NHTSA safety loaded for ${year} ${make} ${model}.`);
        } catch (err) {
            if (reqId !== modalRequestId) return;
            const message = err?.name === "AbortError"
                ? "NHTSA safety database timed out. Please try again."
                : (err?.message || "Could not load NHTSA safety records.");
            serviceModalTitle.textContent = "NHTSA Safety Lookup Unavailable";
            serviceModalBody.textContent = message;
            appendLog("err", message);
        } finally {
            clearTimeout(timeoutId);
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    function getVinOrNotify() {
        const vin = (vinInput?.value || "").trim().toUpperCase();
        if (STRICT_VIN_RE.test(vin)) return vin;
        const msg = vin.length === 17
            ? "Invalid VIN: 17-character VINs cannot contain letters I, O, or Q."
            : "Please enter a valid 17-character VIN first.";
        showSummary(msg);
        appendLog("warn", msg);
        return null;
    }

    function copyActiveVinNotice() {
        const raw = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        const toCopy = STRICT_VIN_RE.test(raw) ? raw : stripClassicVinFillers(raw).vin;
        if (!toCopy || toCopy.length < 5) return;
        navigator.clipboard?.writeText(toCopy).catch(() => {});
        appendLog("warn", `Copied VIN ${toCopy} to clipboard — paste on the opened page.`);
    }

    function reportClientMetric(eventType, target, label = "", overrideVin = "") {
        const candidate = (overrideVin || vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        const activeVin = STRICT_VIN_RE.test(candidate) ? candidate : "";
        trackTelemetryEvent({
            event_type: eventType,
            target: String(target || "").slice(0, 128),
            label: String(label || "").slice(0, 128),
            vin: activeVin,
            year: vehicleState.year || "",
            make: vehicleState.make || currentNHTSAMake || "",
            model: vehicleState.model || "",
            page: PAGE_ID,
        });
    }

    async function runNhtsaDecode(vin) {
        if (!vin || !STRICT_VIN_RE.test(vin)) return;
        if (vin === lastVinFetched && !activeDecodeController) {
            if (currentNHTSAMake) {
                applyMakeSelection(currentNHTSAMake);
                showSummary(lastSuccessfulOutputText || `Decoded VIN ${vin} (${currentNHTSAMake}).`);
            }
            return;
        }

        if (activeDecodeController) activeDecodeController.abort();
        const ctrl = new AbortController();
        activeDecodeController = ctrl;
        const gen = ++decodeGeneration;

        // Clear any prior VIN's state, trim banner, and cached vault cards immediately on direct 17-char switch
        if (vehicleState.vin !== vin || lastVinFetched !== vin) {
            currentNHTSAMake = "";
            resetVehicleState();
            const preWmiMake = getMakeFromVin(vin) || "";
            vehicleState.vin = vin;
            vehicleState.make = preWmiMake;
            syncInputsFromState();
            if (cachedVaultVin && cachedVaultVin !== vin) {
                cachedVaultVin = "";
                cachedVaultDocs = [];
                renderModuleMatrix();
            }
        }

        lastVinFetched = vin;
        saveRecentVin(vin);
        lastSuccessfulOutputText = "";
        if (nhtsaRawArea) nhtsaRawArea.value = `Decoding ${vin} via NHTSA...`;
        showSummary(`Decoding ${vin} via NHTSA...`);
        setActivePill("warn", `DECODING // ${vin}`);
        appendLog("info", `Decoding ${vin} via NHTSA...`);

        try {
            const result = await decodeVinBatch(vin, { signal: ctrl.signal });
            if (gen !== decodeGeneration || ctrl.signal.aborted) return;
            const vehicle = result?.Results?.[0];
            if (!vehicle) throw new Error("No detailed NHTSA results.");

            currentNHTSAMake = vehicle.Make || "";
            const disp = vehicle.DisplacementL ? `${parseFloat(vehicle.DisplacementL).toFixed(1)}L` : "";
            const cylRaw = vehicle.EngineCylinders || "";
            const cyl = cylRaw ? `${cylRaw}cyl` : "";
            const doors = vehicle.Doors ? `${vehicle.Doors}D` : "";

            vehicleState.vin = vin;
            vehicleState.year = vehicle.ModelYear || "";
            vehicleState.make = vehicle.Make || "";
            vehicleState.model = vehicle.Model || "";
            vehicleState.cylinders = cylRaw;
            vehicleState.displacementL = String(vehicle.DisplacementL || "").trim();
            vehicleState.driveType = String(vehicle.DriveType || "").trim();
            vehicleState.bodyClass = String(vehicle.BodyClass || "").trim();
            vehicleState.bodyCabType = String(vehicle.BodyCabType || "").trim();
            vehicleState.doors = String(vehicle.Doors || "").trim();
            vehicleState.fuelType = String(vehicle.FuelTypePrimary || "").trim();
            vehicleState.fuelTypeSecondary = String(vehicle.FuelTypeSecondary || "").trim();
            vehicleState.electrificationLevel = String(vehicle.ElectrificationLevel || "").trim();
            vehicleState.turbo = String(vehicle.Turbo || "").trim();
            vehicleState.engineModel = String(vehicle.EngineModel || "").trim();
            vehicleState.nhtsaTrim = vehicle.Trim || "";
            vehicleState.rawTrim = vehicle.Trim || "";
            if (!vehicleState.trimDefinitive && !userEditedTrim) {
                vehicleState.trim = "";
                vehicleState.displayTrim = "";
            }
            syncInputsFromState();
            crossVerifyTrimWithJdPower(vin, vehicle);

            const fuelTypes = [vehicle.FuelTypePrimary, vehicle.FuelTypeSecondary].filter(Boolean).join(" / ");
            const summaryParts = [
                [vehicle.ModelYear, vehicle.Make, vehicle.Model, vehicle.Series, vehicle.Trim].filter(Boolean).join(" "),
                [disp, fuelTypes].filter(Boolean).join(" "),
                cyl,
            ].filter(Boolean);
            const bodyParts = [
                [`${doors}${vehicle.BodyCabType || ""}`.trim(), vehicle.BodyClass].filter(Boolean).join(" "),
                vehicle.DriveType || "",
            ].filter(Boolean);
            lastSuccessfulOutputText = [
                summaryParts.join(", "),
                bodyParts.join(", "),
                "Source: NHTSA — verify trim and options independently.",
            ]
                .filter(Boolean)
                .join("\n");

            showSummary(lastSuccessfulOutputText);

            const pillSummary = [vehicle.ModelYear, vehicle.Make, vehicle.Model, disp || cyl].filter(Boolean).join(" ");
            setActivePill("ok", pillSummary || `DECODED // ${vin}`);
            saveRecentVin(vin, [vehicle.ModelYear, vehicle.Make, vehicle.Model].filter(Boolean).join(" "));

            if (nhtsaRawArea) {
                const lines = [];
                for (const [k, v] of Object.entries(vehicle)) {
                    if (v !== "" && v !== null && v !== undefined) {
                        lines.push(`${k}: ${v}`);
                    }
                }
                nhtsaRawArea.value = lines.join("\n");
            }

            applyMakeSelection(currentNHTSAMake || "ALL");
            reportClientMetric("vin_decode", "nhtsa_vpic", pillSummary || vin, vin);
            appendLog("ok", `NHTSA decoded: ${pillSummary || vin}`);
        } catch (err) {
            if (gen !== decodeGeneration || ctrl.signal.aborted) return;
            lastVinFetched = "";
            currentNHTSAMake = "";
            lastSuccessfulOutputText = "";
            const errCode = err?.code || (err?.isMaintenance ? "maintenance" : "error");
            const wmiMake = getMakeFromVin(vin);
            vehicleState.vin = vin;
            vehicleState.year = "";
            vehicleState.make = wmiMake || "";
            vehicleState.model = "";
            vehicleState.trim = "";
            vehicleState.rawTrim = "";
            vehicleState.cylinders = "";
            vehicleState.trimDefinitive = false;
            syncInputsFromState();
            if (wmiMake) {
                applyMakeSelection(wmiMake);
            }
            if (errCode === "maintenance") {
                if (nhtsaRawArea) {
                    nhtsaRawArea.value = `NHTSA is currently undergoing scheduled maintenance (HTTP ${err?.httpStatus || 503}).\nOEM window stickers and VIN links remain available.`;
                }
                showSummary(
                    `NHTSA is undergoing scheduled maintenance — OEM window stickers and VIN links remain active. Enter Year/Make/Model below if needed.`
                );
                setActivePill("warn", `NHTSA MAINTENANCE // ${wmiMake || vin}`);
                reportClientMetric("vin_decode", "nhtsa_vpic", "NHTSA maintenance", vin);
                appendLog("warn", `NHTSA undergoing scheduled maintenance (${vin}) — make detection & OEM links remain active.`);
            } else if (errCode === "offline") {
                if (nhtsaRawArea) nhtsaRawArea.value = `Offline — could not decode VIN ${vin}.\n${err.message}`;
                showSummary(`You appear to be offline — check your internet connection and press Enter to retry.`);
                setActivePill("err", `OFFLINE // ${vin}`);
                appendLog("err", `Device offline while decoding ${vin}.`);
            } else if (errCode === "timeout") {
                if (nhtsaRawArea) nhtsaRawArea.value = `NHTSA timed out for VIN: ${vin}.\n${err.message}`;
                showSummary(`NHTSA timed out for ${vin} — press Enter to retry.`);
                setActivePill("warn", `NHTSA TIMEOUT // ${vin}`);
                reportClientMetric("vin_decode", "nhtsa_vpic", "NHTSA timeout", vin);
                appendLog("warn", `NHTSA timed out for ${vin}.`);
            } else {
                if (nhtsaRawArea) nhtsaRawArea.value = `Could not retrieve NHTSA data for VIN: ${vin}.\n${err.message}`;
                showSummary(`NHTSA decode failed for ${vin} (${err.message}). Check the VIN or press Enter to retry.`);
                setActivePill("err", `NHTSA ERROR // ${vin}`);
                reportClientMetric("vin_decode", "nhtsa_vpic", "NHTSA error", vin);
                appendLog("err", `NHTSA failed for ${vin}: ${err.message}`);
            }
        } finally {
            if (activeDecodeController === ctrl) activeDecodeController = null;
        }
    }

    function cancelActiveDecodeAndClearIfStale() {
        if (activeDecodeController) {
            activeDecodeController.abort();
            activeDecodeController = null;
        }
        if (activeTrimVerifyController) {
            activeTrimVerifyController.abort();
            activeTrimVerifyController = null;
        }
        if (activeVaultController) {
            activeVaultController.abort();
            activeVaultController = null;
        }
        decodeGeneration += 1;
        lastVinFetched = "";
        vaultFetchGeneration += 1;
        cachedVaultVin = "";
        cachedVaultDocs = [];
        if (vehicleState.vin) {
            currentNHTSAMake = "";
            lastSuccessfulOutputText = "";
            resetVehicleState();
            if (nhtsaRawArea) {
                nhtsaRawArea.value = "";
                nhtsaRawArea.classList.add("is-hidden");
            }
            if (btnToggleRawNhtsa) btnToggleRawNhtsa.textContent = "Full NHTSA Data";
            showSummary("", false);
        }
    }

    function handleVinInput() {
        const cleaned = (vinInput?.value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
        if (vinInput && vinInput.value !== cleaned) {
            vinInput.value = cleaned;
        }
        const vinValue = cleaned;

        if (vinValue.length === 0) {
            cancelActiveDecodeAndClearIfStale();
            currentNHTSAMake = "";
            lastSuccessfulOutputText = "";
            resetVehicleState();
            if (nhtsaRawArea) {
                nhtsaRawArea.value = "";
                nhtsaRawArea.classList.add("is-hidden");
            }
            if (btnToggleRawNhtsa) btnToggleRawNhtsa.textContent = "Full NHTSA Data";
            showSummary("", false);
            setActivePill("ok", "READY // SCAN OR ENTER VIN");
            if (makeSelect) makeSelect.value = "ALL";
            renderModuleMatrix();
            return;
        }

        if (vinValue.length < 3) {
            cancelActiveDecodeAndClearIfStale();
            currentNHTSAMake = "";
            lastSuccessfulOutputText = "";
            resetVehicleState();
            if (nhtsaRawArea) {
                nhtsaRawArea.value = "";
                nhtsaRawArea.classList.add("is-hidden");
            }
            if (btnToggleRawNhtsa) btnToggleRawNhtsa.textContent = "Full NHTSA Data";
            showSummary("", false);
            setActivePill("warn", `ENTERING VIN (${vinValue.length}/17)`);
            if (makeSelect) makeSelect.value = "ALL";
            renderModuleMatrix();
            updateSearchLinks();
            return;
        }

        if (vinValue.length < 17) {
            cancelActiveDecodeAndClearIfStale();
        }

        // >= 3 characters: auto-detect make from WMI immediately
        const detectedMake = getMakeFromVin(vinValue);
        if (detectedMake) {
            applyMakeSelection(detectedMake);
            if (vinValue.length < 17) {
                setActivePill("ok", `${detectedMake} DETECTED (${vinValue.length}/17)`);
            }
        } else if (vinValue.length < 17) {
            if (makeSelect) makeSelect.value = "ALL";
            renderModuleMatrix();
            setActivePill("warn", `ENTERING VIN (${vinValue.length}/17)`);
        }

        updateSearchLinks();

        if (vinValue.length === 17) {
            if (!STRICT_VIN_RE.test(vinValue)) {
                cancelActiveDecodeAndClearIfStale();
                const msg = "Invalid VIN: 17-character VINs cannot contain letters I, O, or Q.";
                showSummary(msg);
                setActivePill("err", "INVALID VIN (I, O, OR Q)");
                appendLog("warn", msg);
                return;
            }
            runNhtsaDecode(vinValue);
            fetchVinVaultDocs(vinValue);
        }
    }

    vinInput?.addEventListener("paste", (e) => {
        const raw = e.clipboardData?.getData("text");
        if (!raw) return;
        e.preventDefault();
        const extracted = extractVinFromText(raw, { isOcr: false })?.vin;
        const fallback = raw
            .toUpperCase()
            .replace(/^\s*[VU]\.?\s*[I1]\.?\s*N\.?[\s:#=\-]*/i, "")
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 17);
        vinInput.value = extracted || fallback;
        lastVinFetched = "";
        handleVinInput();
    });

    vinInput?.addEventListener("input", handleVinInput);
    vinInput?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            const v = vinInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
            vinInput.value = v;
            if (STRICT_VIN_RE.test(v)) {
                lastVinFetched = "";
                runNhtsaDecode(v);
                fetchVinVaultDocs(v);
            } else if (v.length === 17) {
                const msg = "Invalid VIN: 17-character VINs cannot contain letters I, O, or Q.";
                showSummary(msg);
                appendLog("warn", msg);
            } else {
                appendLog("warn", "Please enter a complete 17-character VIN.");
            }
        }
    });

    let dispatchBusy = false;
    onlineStatusPill?.addEventListener("click", async () => {
        if (dispatchBusy) return;
        const rawVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(rawVin)) return;
        if (!ensureUnlockedOrPrompt(() => onlineStatusPill.click())) return;
        syncStateFromInputs();
        dispatchBusy = true;
        apiStatusDot?.classList.add("is-ping");
        try {
            await fetchApiJson("/api/v1/telemetry/dispatch", 15000, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    vin: rawVin,
                    year: vehicleState.year || "",
                    make: vehicleState.make || currentNHTSAMake || "",
                    model: vehicleState.model || "",
                    trim: vehicleState.trim || "",
                    cylinders: vehicleState.cylinders || "",
                    page: "main",
                }),
            });
            appendLog("ok", `Status sync sent for ${rawVin}.`);
        } catch (err) {
            appendLog("warn", `Status sync skipped: ${err.message}`);
        } finally {
            setTimeout(() => {
                apiStatusDot?.classList.remove("is-ping");
                dispatchBusy = false;
            }, 650);
        }
    });

    makeSelect?.addEventListener("change", () => {
        renderModuleMatrix();
        appendLog("info", `Selected make view -> ${makeSelect.value}`);
    });

    document.querySelectorAll("[data-mfilter]").forEach((chip) => {
        chip.addEventListener("click", () => {
            document.querySelectorAll("[data-mfilter]").forEach((c) => c.classList.remove("is-active"));
            chip.classList.add("is-active");
            currentFilter = chip.getAttribute("data-mfilter");
            renderModuleMatrix();
        });
    });

    document.getElementById("btnToggleFilters")?.addEventListener("click", () => {
        document.getElementById("searchFieldsBody")?.classList.toggle("is-hidden");
    });

    btnToggleRawNhtsa?.addEventListener("click", () => {
        if (!nhtsaRawArea) return;
        const hidden = nhtsaRawArea.classList.toggle("is-hidden");
        btnToggleRawNhtsa.textContent = hidden ? "Full NHTSA Data" : "Hide NHTSA Data";
    });

    document.getElementById("btnToggleManuals")?.addEventListener("click", (e) => {
        const el = document.getElementById("manualsGrid");
        if (!el) return;
        const hidden = el.style.display === "none";
        el.style.display = hidden ? "" : "none";
        e.target.textContent = hidden ? "Hide Manuals" : "Show Manuals";
    });

    document.getElementById("btnLaunchCarmax")?.addEventListener("click", () => {
        syncStateFromInputs();
        reportClientMetric("app_tool", "tool:carmax_filter_btn", "CarMax Inventory (Filter Button)");
        window.open(buildSearchUrl("carmax"), "_blank", "noopener");
        appendLog("ok", "Opened prefilled CarMax inventory search.");
    });

    async function ensurePricingPinUnlocked(onUnlocked, { initialError = "" } = {}) {
        if (!ensureUnlockedOrPrompt(() => ensurePricingPinUnlocked(onUnlocked, { initialError }))) {
            return false;
        }
        let pinConfigured = true;
        let errText = initialError;
        if (!initialError && getPricingPinToken()) {
            if (isPricingPinRecentlyVerified(60000)) {
                return true;
            }
            try {
                const st = await checkPricingPinStatus();
                if (st?.pin_configured && st?.unlocked) {
                    return true;
                }
                pinConfigured = st?.pin_configured !== false;
            } catch (err) {
                errText = err?.message || "";
            }
        } else if (!initialError) {
            try {
                const st = await checkPricingPinStatus();
                pinConfigured = st?.pin_configured !== false;
            } catch {
                // Allow prompt modal to render even if status precheck fails
            }
        }

        openServiceModal(
            "Pricing Access PIN Required",
            buildPricingPinPromptFragment({
                initialError: errText,
                pinConfigured,
                onVerify: async (pinVal) => {
                    await verifyPricingPin(pinVal);
                    appendLog("ok", "Session Pricing PIN unlocked for Retail & Wholesale Pricing.");
                    if (typeof onUnlocked === "function") {
                        await onUnlocked();
                    }
                },
            }),
        );
        return false;
    }

    async function runAutotempestEstimate(opts = {}) {
        const {
            mileage,
            trim = "",
            drivetrain,
            cabType,
            cabKeyword = "",
            engineId = "",
            engine = "",
            cylinders = "",
            fuelType = "",
            displacementL = "",
            force = false,
        } = opts;
        if (!(await ensurePricingPinUnlocked(() => runAutotempestEstimate(opts)))) return;
        syncStateFromInputs();
        const rawVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        const activeVin = STRICT_VIN_RE.test(rawVin) ? rawVin : "";
        if (mileage) vehicleState.mileage = String(mileage);
        if (drivetrain !== undefined) vehicleState.manualDrivetrain = String(drivetrain || "");
        if (cabType !== undefined) vehicleState.manualCabType = String(cabType || "");
        if (engineId) vehicleState.manualEngineId = String(engineId);
        if (trim && !vehicleState.trim) {
            vehicleState.trim = String(trim).trim();
            syncInputsFromState();
        }
        const isTruck = isPickupTruckVehicle(vehicleState);
        const fbCab = isTruck ? resolveTruckCabInfo(vehicleState) : null;
        const fbEng = isTruck ? resolveTruckEngineInfo(vehicleState) : null;
        const effCabType = cabType !== undefined ? cabType : (fbCab?.code || "");
        const effCabKeyword = cabKeyword || (effCabType ? (fbCab?.searchKeyword || "") : "");
        const effEngine = engine || (fbEng?.label || "");
        const effCylinders = cylinders || fbEng?.cylinders || vehicleState.cylinders;
        const effFuelType = fuelType || (fbEng?.fuel || "");
        const effDisplacementL = displacementL || (fbEng?.displacementL || "");
        if (activeModalController) activeModalController.abort();
        const ctrl = new AbortController();
        activeModalController = ctrl;
        const reqId = ++modalRequestId;
        const targetDesc =
            [vehicleState.year, vehicleState.make, vehicleState.model, trim || vehicleState.trim]
                .filter(Boolean)
                .join(" ")
                .trim() || activeVin;
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            "Querying Auction Browser server for clean-title dealer AutoTempest comps...";
        openServiceModal(`AutoTempest Retail Pricing — ${targetDesc}`, loading);
        try {
            const mergedOpts = Array.from(
                new Set([
                    ...(Array.isArray(vehicleState.wholesaleOptions) ? vehicleState.wholesaleOptions : []),
                    ...getSelectedCarMaxOptions(document),
                ]),
            );
            const data = await fetchAutotempestRetailLookup(
                {
                    vin: activeVin,
                    year: vehicleState.year,
                    make: vehicleState.make,
                    model: vehicleState.model,
                    trim: trim || vehicleState.trim,
                    mileage: vehicleState.mileage,
                    drivetrain: drivetrain || vehicleState.manualDrivetrain || vehicleState.driveType,
                    cabType: effCabType,
                    cabKeyword: effCabKeyword,
                    engine: effEngine,
                    cylinders: effCylinders,
                    fuelType: effFuelType,
                    displacementL: effDisplacementL,
                    options: mergedOpts,
                    force,
                },
                fetchApiJson,
                { signal: ctrl.signal },
            );
            if (reqId !== modalRequestId || ctrl.signal.aborted) return;
            const estPrice = Number(data?.estimate?.estimatedRetail) || 0;
            reportClientMetric(
                "service",
                "autotempest_retail",
                estPrice > 0
                    ? `AutoTempest Retail ($${estPrice.toLocaleString()})`
                    : "AutoTempest Retail (Search)",
                activeVin,
            );
            renderServiceResult("autotempest_retail", data);
            appendLog(
                "ok",
                estPrice > 0
                    ? `AutoTempest retail estimate loaded: $${estPrice.toLocaleString()} (${data?.estimate?.compCount || 0} comps).`
                    : `AutoTempest clean-title dealer search ready for ${targetDesc}.`,
            );
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            if (err?.code === "pricing_pin_required" || err?.code === "pricing_pin_not_configured") {
                await ensurePricingPinUnlocked(() => runAutotempestEstimate(opts), { initialError: err.message });
                return;
            }
            serviceModalTitle.textContent = "AutoTempest Retail Lookup Unavailable";
            serviceModalBody.textContent = err.message;
            appendLog("err", `AutoTempest retail lookup failed: ${err.message}`);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    async function runWholesaleEstimate(formVals) {
        if (!(await ensurePricingPinUnlocked(() => runWholesaleEstimate(formVals)))) return;
        syncStateFromInputs();
        const rawVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        const activeVin = STRICT_VIN_RE.test(rawVin) ? rawVin : "";
        vehicleState.mileage = String(formVals.mileage || "");
        vehicleState.manualDrivetrain = String(formVals.drivetrain || "");
        if (formVals.cabType !== undefined) vehicleState.manualCabType = String(formVals.cabType || "");
        if (formVals.engineId) vehicleState.manualEngineId = String(formVals.engineId);
        vehicleState.crScore = formVals.crScore !== null && formVals.crScore !== undefined ? String(formVals.crScore) : "";
        vehicleState.acGroup = String(formVals.acGroup || "Clean");
        vehicleState.adjMmr = formVals.adjMmr ? String(formVals.adjMmr) : "";
        vehicleState.cmbg = formVals.cmbg ? String(formVals.cmbg) : "";
        vehicleState.wholesaleOptions = Array.isArray(formVals.options) ? [...formVals.options] : [];
        if (formVals.trim && !vehicleState.trim) {
            vehicleState.trim = String(formVals.trim).trim();
            syncInputsFromState();
        }

        if (activeModalController) activeModalController.abort();
        const ctrl = new AbortController();
        activeModalController = ctrl;
        const reqId = ++modalRequestId;
        const effTrim = formVals.trim || vehicleState.trim;
        const targetDesc =
            [vehicleState.year, vehicleState.make, vehicleState.model, effTrim]
                .filter(Boolean)
                .join(" ")
                .trim() || activeVin;
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            "Calculating wholesale market value from Auction Browser warehouse...";
        openServiceModal(`Wholesale Market Value — ${targetDesc}`, loading);
        try {
            const data = await fetchWholesaleMarketEstimate(
                {
                    vin: activeVin,
                    year: vehicleState.year,
                    make: vehicleState.make,
                    model: vehicleState.model,
                    trim: effTrim,
                    drivetrain: formVals.drivetrain || vehicleState.driveType,
                    cabType: formVals.cabType || "",
                    cabKeyword: formVals.cabKeyword || "",
                    engine: formVals.engine || "",
                    cylinders: formVals.cylinders || vehicleState.cylinders || "",
                    fuelType: formVals.fuelType || "",
                    displacementL: formVals.displacementL || "",
                    mileage: formVals.mileage,
                    crScore: formVals.crScore,
                    acGroup: formVals.acGroup,
                    adjMmr: formVals.adjMmr,
                    cmbg: formVals.cmbg,
                    options: formVals.options,
                },
                fetchApiJson,
                { signal: ctrl.signal },
            );
            if (reqId !== modalRequestId || ctrl.signal.aborted) return;
            const hammer = Number(data?.estimate?.predictedHammer) || 0;
            reportClientMetric(
                "service",
                "wholesale_value",
                hammer > 0
                    ? `Wholesale Value ($${hammer.toLocaleString()})`
                    : "Wholesale Value (Offline/No Comps)",
                activeVin,
            );
            renderServiceResult("wholesale_value", data);
            appendLog(
                "ok",
                hammer > 0
                    ? `Wholesale market value estimated: $${hammer.toLocaleString()} (${data?.estimate?.compCount || 0} sold comps).`
                    : `Wholesale market lookup completed for ${targetDesc}.`,
            );
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            if (err?.code === "pricing_pin_required" || err?.code === "pricing_pin_not_configured") {
                await ensurePricingPinUnlocked(() => runWholesaleEstimate(formVals), { initialError: err.message });
                return;
            }
            serviceModalTitle.textContent = "Wholesale Market Lookup Unavailable";
            serviceModalBody.textContent = err.message;
            appendLog("err", `Wholesale market lookup failed: ${err.message}`);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    async function handleServiceClick(service, { refresh = false } = {}) {
        if (service === "nhtsa_safety") {
            await handleNhtsaSafetyClick();
            return;
        }
        if (service === "autotempest_retail") {
            syncStateFromInputs();
            const rawVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
            const activeVin = STRICT_VIN_RE.test(rawVin) ? rawVin : "";
            const hasYmm = Boolean(vehicleState.year && (vehicleState.make || vehicleState.model));
            if (!activeVin && !hasYmm) {
                const msg =
                    "Enter a 17-character VIN (or fill Year, Make, and Model under Vehicle Search) for AutoTempest Retail Pricing.";
                showSummary(msg);
                appendLog("warn", msg);
                return;
            }
            if (!(await ensurePricingPinUnlocked(() => handleServiceClick(service, { refresh })))) return;
            const targetDesc =
                [vehicleState.year, vehicleState.make, vehicleState.model, vehicleState.trim]
                    .filter(Boolean)
                    .join(" ")
                    .trim() || activeVin;
            const promptFrag = buildAutotempestRetailPromptFragment(vehicleState, createSpecList, {
                onOpenRedirect: (vals) => {
                    const { mileage, trim, drivetrain, cabType, cabKeyword, engineId, cylinders, fuelType, displacementL } = vals;
                    vehicleState.mileage = String(mileage);
                    if (drivetrain) vehicleState.manualDrivetrain = drivetrain;
                    if (cabType !== undefined) vehicleState.manualCabType = String(cabType || "");
                    if (engineId) vehicleState.manualEngineId = String(engineId);
                    if (trim && !vehicleState.trim) {
                        vehicleState.trim = trim;
                        syncInputsFromState();
                    }
                    const url = buildAutotempestCleanDealerUrl({
                        year: vehicleState.year,
                        make: vehicleState.make,
                        model: vehicleState.model,
                        trim: trim || vehicleState.trim,
                        mileage,
                        drivetrain,
                        cabKeyword,
                        cylinders,
                        fuelType,
                        displacementL,
                    });
                    reportClientMetric(
                        "search_site",
                        "autotempest_retail",
                        `AutoTempest Retail (${mileage.toLocaleString()} mi)`,
                        activeVin,
                    );
                    window.open(url, "_blank", "noopener");
                    closeServiceModal();
                    appendLog("ok", `Opened AutoTempest clean-title dealer comps (${mileage.toLocaleString()} mi).`);
                },
                onFetchEstimate: (vals) =>
                    runAutotempestEstimate({ ...vals, force: refresh }),
            });
            openServiceModal(`AutoTempest Retail Pricing — ${targetDesc}`, promptFrag);
            return;
        }
        if (service === "wholesale_value") {
            syncStateFromInputs();
            const rawVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
            const activeVin = STRICT_VIN_RE.test(rawVin) ? rawVin : "";
            const hasYmm = Boolean(vehicleState.year && (vehicleState.make || vehicleState.model));
            if (!activeVin && !hasYmm) {
                const msg =
                    "Enter a 17-character VIN (or fill Year, Make, and Model under Vehicle Search) for Wholesale Market Value.";
                showSummary(msg);
                appendLog("warn", msg);
                return;
            }
            if (!(await ensurePricingPinUnlocked(() => handleServiceClick(service, { refresh })))) return;
            const targetDesc =
                [vehicleState.year, vehicleState.make, vehicleState.model, vehicleState.trim]
                    .filter(Boolean)
                    .join(" ")
                    .trim() || activeVin;
            const promptFrag = buildWholesaleValuePromptFragment(vehicleState, createSpecList, {
                selectedCarMaxOpts: getSelectedCarMaxOptions(document),
                onSubmit: (vals) => runWholesaleEstimate(vals),
            });
            openServiceModal(`Wholesale Market Value — ${targetDesc}`, promptFrag);
            return;
        }
        if (service === "vinwiz") {
            if (!ensureUnlockedOrPrompt(() => handleServiceClick(service))) return;
            let rawInput = (vinInput?.value || vehicleState.vin || "").trim();
            if (stripClassicVinFillers(rawInput).vin.length < 5) {
                const entered = prompt("Enter a 1960–1980 classic VIN (4+ leading/trailing filler X's are stripped automatically):");
                if (!entered) return;
                rawInput = entered.trim();
            }
            const strippedInfo = stripClassicVinFillers(rawInput);
            if (strippedInfo.vin.length < 5) {
                const msg = "Classic VIN must be at least 5 alphanumeric characters after stripping fillers.";
                showSummary(msg);
                appendLog("warn", msg);
                return;
            }

            if (activeModalController) activeModalController.abort();
            const ctrl = new AbortController();
            activeModalController = ctrl;
            const reqId = ++modalRequestId;
            const loading = document.createElement("div");
            loading.className = "text-muted-hud";
            loading.textContent = strippedInfo.fillerStripped
                ? `Stripped fillers (${strippedInfo.originalVin} → ${strippedInfo.vin}) — querying VINwiz...`
                : `Decoding classic VIN ${strippedInfo.vin} via VINwiz...`;
            openServiceModal("Decoding Classic VIN (1960–1980)...", loading);

            try {
                const data = await fetchApiJson(
                    `/api/v1/vinwiz/${encodeURIComponent(strippedInfo.originalVin)}`,
                    75000,
                    { signal: ctrl.signal },
                );
                if (reqId !== modalRequestId || ctrl.signal.aborted) return;
                if (data?.decoded) {
                    if (data.year) vehicleState.year = String(data.year);
                    if (data.make) vehicleState.make = String(data.make).toUpperCase();
                    if (data.model) vehicleState.model = String(data.model);
                    syncInputsFromState();
                    if (data.make) applyMakeSelection(data.make);
                    const label = [data.year, data.make, data.model, data.engine].filter(Boolean).join(" ");
                    if (label) setActivePill("ok", `CLASSIC // ${label}`);
                }
                renderServiceResult("vinwiz", data);
                appendLog(
                    "ok",
                    `VINwiz lookup completed for ${strippedInfo.vin}${strippedInfo.fillerStripped ? ` (stripped from ${strippedInfo.originalVin})` : ""}.`,
                );
            } catch (err) {
                if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
                serviceModalTitle.textContent = "Classic VIN Lookup Unavailable";
                serviceModalBody.textContent = err.message;
                appendLog("err", `VINwiz lookup failed: ${err.message}`);
            } finally {
                if (activeModalController === ctrl) activeModalController = null;
            }
            return;
        }
        const vin = getVinOrNotify();
        if (!vin) return;

        if (service === "hyundai") {
            if (!ensureUnlockedOrPrompt(() => handleServiceClick(service))) return;
            const decodedModel = fModel?.value.trim();
            const model = decodedModel || prompt("Enter the Hyundai or Genesis model (e.g., Elantra, Tucson, GV70):", "Venue");
            if (!model) return;
            openPdfWrapper({
                kind: "service",
                id: "hyundai",
                vin,
                title: "Hyundai Monroney Sticker",
                year: vehicleState.year,
                make: vehicleState.make || "HYUNDAI",
                model,
            });
            appendLog("ok", `Opened Hyundai Monroney PDF wrapper (${model}).`);
            return;
        }

        if (service === "invoice") {
            if (!ensureUnlockedOrPrompt(() => handleServiceClick(service))) return;
            openPdfWrapper({
                kind: "service",
                id: "invoice",
                vin,
                title: "Invoice Guide PDF",
                year: vehicleState.year,
                make: vehicleState.make,
                model: vehicleState.model,
            });
            appendLog("ok", `Opened Invoice Guide PDF wrapper for ${vin}.`);
            return;
        }

        if (!ensureUnlockedOrPrompt(() => handleServiceClick(service))) return;

        if (activeModalController) activeModalController.abort();
        const ctrl = new AbortController();
        activeModalController = ctrl;
        const reqId = ++modalRequestId;

        const serviceLabel = formatServiceName(service);
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            service === "dealer_listing"
                ? (refresh
                    ? "Refreshing live retail listings (Auto.dev, Visor.VIN & CarMax)..."
                    : "Checking active retail listings (Auto.dev, Visor.VIN & CarMax)...")
                : service === "stored_cr"
                  ? "Checking archived Manheim CR order registry..."
                  : "Fetching official OEM specs (1–3s)...";
        openServiceModal(`Looking up ${serviceLabel}...`, loading);

        try {
            let data;
            if (service === "stored_cr") {
                data = await fetchStoredCrLookup(vin, fetchApiJson, { signal: ctrl.signal });
                reportClientMetric("service", "stored_cr", data?.found ? "Stored Order # CR (Found)" : "Stored Order # CR (Miss)", vin);
            } else {
                const qs = service === "dealer_listing" && refresh ? "?refresh=1" : "";
                data = await fetchApiJson(
                    `/api/v1/${encodeURIComponent(service)}/${encodeURIComponent(vin)}${qs}`,
                    75000,
                    { signal: ctrl.signal },
                );
            }
            if (reqId !== modalRequestId || ctrl.signal.aborted) return;
            const currentInputVin = (vinInput?.value || "").trim().toUpperCase();
            if (data && data.trim && (!currentInputVin || currentInputVin === vin)) {
                const modelForTrim = data.model || (data.vehicle ? data.vehicle.replace(/^\d{4}\s+/, "") : vehicleState.model);
                vehicleState.vin = vin;
                if (!vehicleState.year && data.year) vehicleState.year = String(data.year);
                if (!vehicleState.year && data.vehicle) {
                    const ym = data.vehicle.match(/^(\d{4})\s+(.+)$/);
                    if (ym) {
                        vehicleState.year = ym[1];
                        if (!vehicleState.model) vehicleState.model = ym[2];
                    }
                }
                if (!vehicleState.make) {
                    const fallbackMakes = {
                        honda: "HONDA",
                        subaru: "SUBARU",
                        acura: "ACURA",
                        vw: "VOLKSWAGEN",
                        kia: "KIA",
                        nissan: "NISSAN",
                        infiniti: "INFINITI",
                        shelby: "FORD",
                    };
                    vehicleState.make = data.make || fallbackMakes[service] || getMakeFromVin(vin) || "";
                }
                if (!vehicleState.model && data.model) vehicleState.model = data.model;
                vehicleState.rawTrim = data.trim;
                const screenOemTrim = extractDefinitiveTrim(data.trim, modelForTrim);
                vehicleState.displayTrim = screenOemTrim;
                if (!userEditedTrim) {
                    vehicleState.trim = normalizeTrimForSearch(screenOemTrim, {
                        make: vehicleState.make,
                        model: modelForTrim,
                        rawNhtsaTrim: vehicleState.nhtsaTrim,
                    }) || screenOemTrim;
                }
                vehicleState.trimDefinitive = true;
                syncInputsFromState();
                setActivePill("ok", `${vehicleState.year} ${vehicleState.make} ${vehicleState.model} • ${screenOemTrim || vehicleState.trim}`.trim());
            }
            renderServiceResult(service, data);
            appendLog("ok", `${serviceLabel} lookup succeeded for ${vin}.`);
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            serviceModalTitle.textContent = `${serviceLabel} Lookup Unavailable`;
            serviceModalBody.textContent = err.message;
            appendLog("err", `${serviceLabel} lookup failed: ${err.message}`);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    const WRAPPED_PDF_ACTIONS = new Set([
        "vw_audi_lane",
        "bmw_lane",
        "chrysler_sticker",
        "chrysler_build_sheet",
        "jeep_build_sheet",
        "dodge_build_sheet",
        "ford_sticker",
        "gm_sticker_retail",
        "gm_sticker_remarketing",
        "kia_sticker",
        "maserati_sticker",
        "mitsubishi_sticker",
        "nissan_sticker_ds",
        "nissan_sticker_ocr",
        "porsche_sticker",
        "subaru_sticker",
        "toyota_sticker_ddoa",
        "toyota_sticker_ds",
        "volvo_sticker",
        "jdpower_sticker",
        "velocity_sticker",
        "statvin_pdf",
    ]);

    function openPdfWrapper(cfg) {
        const qs = new URLSearchParams();
        Object.entries(cfg).forEach(([k, v]) => {
            if (v) qs.set(k, String(v));
        });
        const targetUrl = `./pdf-viewer.html?${qs.toString()}`;
        if (isStandaloneApp) {
            window.location.assign(targetUrl);
            return;
        }
        window.open(targetUrl, "_blank", "noopener");
    }

    async function handleActionClick(actionId, requireVin = true, meta = {}) {
        if (!ensureUnlockedOrPrompt(() => handleActionClick(actionId, requireVin, meta))) return;
        let vin = "";
        if (requireVin) {
            vin = getVinOrNotify();
            if (!vin) return;
        } else {
            const candidate = (vinInput?.value || "").trim().toUpperCase();
            if (STRICT_VIN_RE.test(candidate)) vin = candidate;
        }

        syncStateFromInputs();
        const params = {
            vin,
            year: vehicleState.year,
            make: vehicleState.make || currentNHTSAMake || "",
            model: vehicleState.model,
            trim: vehicleState.trim,
        };

        if (actionId === "mini_order_guide") {
            const myear = document.getElementById("myear")?.value.trim() || params.year;
            const mmodel = document.getElementById("mmodel")?.value.trim() || params.model;
            if (!myear || !mmodel) {
                alert("Enter both Year and Model to search MINI order & pricing guides.");
                return;
            }
            params.year = myear;
            params.model = mmodel;
        } else if (actionId === "tesla_packages") {
            params.year = params.year || prompt("Enter Tesla model year (e.g., 2023):") || "";
            params.model = params.model || prompt("Enter Tesla model (e.g., 3, Y, S, X, Cybertruck):") || "";
            if (!params.year || !params.model) {
                alert("Year and Model are required for Tesla trim search.");
                return;
            }
        } else if (actionId === "tesla_manual") {
            params.model = params.model || prompt("Enter Tesla model (e.g., 3, Y, S, X, Cybertruck):") || "";
            if (!params.model) {
                alert("Tesla model is required for the owner's manual.");
                return;
            }
        } else if (actionId === "hitcher") {
            if (!params.year || !params.make || !params.model) {
                alert("Year, Make, and Model are needed for eTrailer hitch lookup. Enter a VIN or fill them in under Vehicle Search above.");
                return;
            }
        } else if (
            ["chrysler_sticker", "chrysler_build_sheet", "jeep_build_sheet", "dodge_build_sheet"].includes(actionId)
        ) {
            const selectedSrv = fcaServerSelect?.value || "auto";
            params.server = selectedSrv === "alfa" && actionId !== "chrysler_sticker" ? "auto" : selectedSrv;
        }

        if ((meta.isPdf || WRAPPED_PDF_ACTIONS.has(actionId)) && actionId !== "tesla_manual") {
            openPdfWrapper({
                kind: "action",
                id: actionId,
                vin: params.vin,
                year: params.year,
                make: params.make,
                model: params.model,
                trim: params.trim,
                server: params.server || "",
                title: meta.docTitle || actionId.replace(/_/g, " ").toUpperCase(),
            });
            appendLog("ok", `Opened PDF wrapper -> ${actionId}${params.server ? ` (${params.server})` : ""}`);
            return;
        }

        const launchedUrl = await openActionRedirect(actionId, params, {
            onError: (err) => {
                showSummary(err.message);
                appendLog("warn", `Action ${actionId} unavailable: ${err.message}`);
            },
        });
        if (!launchedUrl) return;
        if (actionId === "cfx_history") {
            appendLog("ok", `Launched CFX History for ${vin} (partnered dealer inventory only).`);
        } else {
            appendLog("ok", `Launched action -> ${actionId}${params.server ? ` (${params.server})` : ""}`);
        }
    }

    // Delegated clicks for previous VIN recall, services, actions, search sites, and VIN copy
    document.addEventListener("click", (e) => {
        const recallTarget = e.target.closest("[data-recall-vin]");
        if (recallTarget) {
            e.preventDefault();
            const targetVin = recallTarget.getAttribute("data-recall-vin");
            if (targetVin) recallVin(targetVin);
            return;
        }
        const vaultTarget = e.target.closest("[data-vault-doc]");
        if (vaultTarget) {
            e.preventDefault();
            if (!ensureUnlockedOrPrompt(() => vaultTarget.click())) return;
            const docId = vaultTarget.getAttribute("data-vault-doc");
            const vVin = vaultTarget.getAttribute("data-vault-vin") || (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
            const title = vaultTarget.getAttribute("data-doc-title") || "Cached Window Sticker";
            reportClientMetric("app_tool", "vault:cached_pdf", title, vVin);
            openPdfWrapper({ vault_doc: docId, vin: vVin, title });
            appendLog("ok", `Opened cached PDF in PDF Viewer -> ${title}`);
            return;
        }
        const copyTarget = e.target.closest("[data-copy-vin='true']");
        const serviceTarget = e.target.closest("[data-service]");
        if (serviceTarget) {
            e.preventDefault();
            handleServiceClick(serviceTarget.getAttribute("data-service"));
            return;
        }
        const actionTarget = e.target.closest("[data-action]");
        if (actionTarget) {
            e.preventDefault();
            if (copyTarget) copyActiveVinNotice();
            const requireVin = actionTarget.getAttribute("data-no-vin") !== "true";
            handleActionClick(actionTarget.getAttribute("data-action"), requireVin, {
                isPdf: actionTarget.getAttribute("data-pdf") === "true",
                docTitle: actionTarget.getAttribute("data-doc-title") || "",
            });
            return;
        }
        const siteTarget = e.target.closest("[data-search-site]");
        if (siteTarget) {
            e.preventDefault();
            syncStateFromInputs();
            const site = siteTarget.getAttribute("data-search-site");
            const canonicalId = siteTarget.getAttribute("data-track-id") || site;
            const siteLabel =
                siteTarget.closest("tr")?.querySelector(".hud-cell-title")?.textContent?.trim() ||
                siteTarget.querySelector("span")?.textContent?.trim() ||
                site;
            reportClientMetric("search_site", canonicalId, siteLabel);
            window.open(buildSearchUrl(site), "_blank", "noopener");
            appendLog("ok", `Opened 1-click search -> ${site}`);
            return;
        }
        const carryAppTarget = e.target.closest("[data-carry-app]");
        if (carryAppTarget) {
            syncStateFromInputs();
            const baseApp = carryAppTarget.getAttribute("data-carry-app") || "";
            const appTrackId =
                carryAppTarget.getAttribute("data-track-id") ||
                INTERNAL_APP_TRACK_IDS[baseApp.split("?")[0]] ||
                `app:${baseApp.replace(/^\.\//, "")}`;
            const appLabel =
                carryAppTarget.querySelector("span")?.textContent?.trim() ||
                carryAppTarget.textContent?.trim() ||
                baseApp;
            reportClientMetric("app_tool", appTrackId, appLabel);
            const carryVin = (vinInput?.value || vehicleState.vin || "")
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "");
            carryAppTarget.setAttribute(
                "href",
                buildCarryOverAppUrl(baseApp, vehicleState, carryVin),
            );
            return;
        }
        const internalLink = e.target.closest("a[href^='./']");
        if (internalLink) {
            const rawHref = (internalLink.getAttribute("href") || "").split("?")[0];
            const appTrackId =
                internalLink.getAttribute("data-track-id") ||
                INTERNAL_APP_TRACK_IDS[rawHref] ||
                "";
            if (appTrackId) {
                const appLabel =
                    internalLink.querySelector("span")?.textContent?.trim() ||
                    internalLink.textContent?.trim() ||
                    rawHref;
                reportClientMetric("app_tool", appTrackId, appLabel);
            }
            return;
        }
        const extLink = e.target.closest("a[href^='http']");
        if (extLink) {
            if (copyTarget) copyActiveVinNotice();
            const linkLabel =
                extLink.closest("tr")?.querySelector(".hud-cell-title")?.textContent?.trim() ||
                extLink.querySelector("span")?.textContent?.trim() ||
                extLink.textContent?.trim() ||
                extLink.href;
            const explicitTrackId = extLink.getAttribute("data-track-id") || "";
            const explicitType = extLink.getAttribute("data-track-type") || "external_link";
            let hostTarget = explicitTrackId;
            if (!hostTarget) {
                hostTarget = extLink.href;
                try {
                    const u = new URL(extLink.href);
                    hostTarget = `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`.slice(0, 128);
                } catch {
                    // Use raw href if URL parsing fails
                }
            }
            reportClientMetric(explicitType, hostTarget, linkLabel);
            return;
        }
        if (copyTarget) {
            copyActiveVinNotice();
        }
    });

    // Modals close handlers
    document.getElementById("btnCloseServiceModal")?.addEventListener("click", closeServiceModal);
    serviceModal?.addEventListener("click", (e) => {
        if (e.target === serviceModal) closeServiceModal();
    });

    document.getElementById("btnOpenChangelog")?.addEventListener("click", async () => {
        changelogModal?.classList.add("is-open");
        if (!changelogBody) return;
        changelogBody.replaceChildren();
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent = "Loading updates...";
        changelogBody.appendChild(loading);
        try {
            const resp = await fetch("./updates.json");
            if (!resp.ok) throw new Error("Failed to load updates.json");
            const items = await resp.json();
            changelogBody.replaceChildren();
            items.forEach((item) => {
                const row = document.createElement("div");
                row.className = "hud-changelog-item";
                const d = document.createElement("span");
                d.className = "hud-changelog-date";
                d.textContent = `[${item.date}]`;
                const n = document.createElement("span");
                n.textContent = item.note;
                row.append(d, n);
                changelogBody.appendChild(row);
            });
        } catch (err) {
            changelogBody.textContent = `Could not load updates (${err.message}).`;
        }
    });
    document.getElementById("btnCloseChangelog")?.addEventListener("click", () => {
        changelogModal?.classList.remove("is-open");
    });
    changelogModal?.addEventListener("click", (e) => {
        if (e.target === changelogModal) changelogModal.classList.remove("is-open");
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeServiceModal();
            changelogModal?.classList.remove("is-open");
            pendingAuthRetry = null;
            authModal?.classList.remove("is-open");
        }
    });

    // Collapsible Execution Bar
    btnToggleExec?.addEventListener("click", () => {
        const collapsed = execBar.classList.toggle("is-collapsed");
        btnToggleExec.setAttribute("aria-expanded", String(!collapsed));
        btnToggleExec.innerHTML = collapsed ? "Expand &#9650;" : "Collapse &#9660;";
    });
    document.getElementById("btnClearLog")?.addEventListener("click", () => {
        if (execLogBody) execLogBody.replaceChildren();
        if (execLastMsg) execLastMsg.textContent = "Activity log cleared.";
    });

    // 6:20 Timer synced to Tab Title + Background-Safe Worker + Mild Timeout Chime
    const originalTitle = document.title;
    const SOUND_PREF_KEY = "linksai_timer_sound";
    const timerBox = document.getElementById("hudTimerBox");
    const timerValue = document.getElementById("hudTimerValue");
    const btnTimerToggle = document.getElementById("btnTimerToggle");
    const btnTimerReset = document.getElementById("btnTimerReset");
    const btnTimerSound = document.getElementById("btnTimerSound");
    const btnTimerSub10 = document.getElementById("btnTimerSub10");
    const btnTimerAdd10 = document.getElementById("btnTimerAdd10");
    const btnInstallApp = document.getElementById("btnInstallApp");
    const timerChime = createTimerChime();
    const timerTabId = createTimerTabId();
    let timerOwnerTabId = timerTabId;
    let fallbackChimeTimeout = null;
    let timerRunning = false;
    let endTime = null;
    let remainingMs = DURATION_MS;
    let expiredAlerted = false;
    let lastRenderKey = "";
    let soundEnabled = (() => {
        try {
            return localStorage.getItem(SOUND_PREF_KEY) !== "off";
        } catch {
            return true;
        }
    })();

    function clearFallbackChime() {
        if (fallbackChimeTimeout) {
            clearTimeout(fallbackChimeTimeout);
            fallbackChimeTimeout = null;
        }
    }

    // Unlock audio context on first interaction so this tab can chime as fallback if the starting tab closes
    const unlockChimeOnce = () => timerChime.unlock();
    window.addEventListener("pointerdown", unlockChimeOnce, { once: true, passive: true });
    window.addEventListener("keydown", unlockChimeOnce, { once: true, passive: true });

    function syncSoundButton() {
        if (!btnTimerSound) return;
        btnTimerSound.classList.toggle("is-muted", !soundEnabled);
        btnTimerSound.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
        btnTimerSound.title = soundEnabled
            ? "Timeout chime ON — click to mute"
            : "Timeout chime muted — click to enable & test";
        btnTimerSound.innerHTML = soundEnabled
            ? `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`
            : `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
    }

    function renderTimer(ms) {
        const { expired, tabStr, hudStr } = formatTimerValues(ms, timerRunning);
        const renderKey = `${timerRunning ? "1" : "0"}:${expired ? "1" : "0"}:${hudStr}`;
        if (renderKey === lastRenderKey) return;
        lastRenderKey = renderKey;

        if (timerValue) timerValue.textContent = expired ? `+${hudStr}` : hudStr;
        timerBox?.classList.toggle("is-expired", expired);
        if (!timerRunning) {
            document.title = originalTitle;
        } else if (expired) {
            document.title = `🔔 (+${tabStr}) ${originalTitle}`;
        } else {
            document.title = `(${tabStr}) ${originalTitle}`;
        }
    }

    function tickTimer() {
        if (!timerRunning || endTime === null) return;
        remainingMs = endTime - Date.now();
        renderTimer(remainingMs);
        if (remainingMs <= 0 && !expiredAlerted) {
            expiredAlerted = true;
            const targetEndTime = endTime;
            if (soundEnabled) {
                if (!timerOwnerTabId || timerOwnerTabId === timerTabId) {
                    if (timerChime.canPlay() && claimTimerChime(targetEndTime)) timerChime.play();
                } else {
                    // Fallback chime if the tab that started the timer was closed or could not play audio
                    clearFallbackChime();
                    fallbackChimeTimeout = setTimeout(() => {
                        fallbackChimeTimeout = null;
                        if (timerRunning && endTime === targetEndTime && soundEnabled && timerChime.canPlay() && claimTimerChime(targetEndTime)) {
                            timerChime.play();
                        }
                    }, 350);
                }
            }
            appendLog("warn", "6:20 timer reached 00:00 — counting overtime on tab.");
        }
    }

    const bgTicker = createBackgroundTicker(tickTimer, 250);

    function applySharedTimerState(state, fromSync = false) {
        if (!state || typeof state !== "object") return;
        if (fromSync && state.senderTabId && state.senderTabId === timerTabId) return;

        clearFallbackChime();
        timerOwnerTabId = state.ownerTabId || "";

        if (state.running && state.endTime !== null) {
            endTime = state.endTime;
            remainingMs = endTime - Date.now();
            timerRunning = true;
            expiredAlerted = remainingMs <= 0;
            lastRenderKey = "";
            timerBox?.classList.add("is-running");
            if (btnTimerToggle) btnTimerToggle.textContent = "Pause";
            bgTicker.start();
            renderTimer(remainingMs);
            return;
        }

        bgTicker.stop();
        timerRunning = false;
        endTime = null;
        remainingMs = Number.isFinite(Number(state.remainingMs)) ? Number(state.remainingMs) : DURATION_MS;
        expiredAlerted = false;
        lastRenderKey = "";
        timerBox?.classList.remove("is-running");
        const isReset = Math.abs(remainingMs - DURATION_MS) < 500;
        if (isReset) {
            timerBox?.classList.remove("is-expired");
        }
        if (btnTimerToggle) btnTimerToggle.textContent = isReset ? "Start" : "Resume";
        document.title = originalTitle;
        renderTimer(remainingMs);
    }

    function startTimer(source, { restart = false } = {}) {
        timerChime.unlock();
        clearFallbackChime();
        timerOwnerTabId = timerTabId;
        expiredAlerted = false;
        if (restart || remainingMs <= 0) remainingMs = DURATION_MS;
        endTime = Date.now() + remainingMs;
        timerRunning = true;
        lastRenderKey = "";
        timerBox?.classList.remove("is-expired");
        timerBox?.classList.add("is-running");
        if (btnTimerToggle) btnTimerToggle.textContent = "Pause";
        bgTicker.start();
        renderTimer(remainingMs);
        publishSharedTimerState({
            running: true,
            endTime,
            remainingMs,
            ownerTabId: timerOwnerTabId,
            senderTabId: timerTabId,
        });
        appendLog("ok", `6:20 timer ${restart ? "restarted" : "active"} on HUD + tab (${source}).`);
    }

    btnTimerSound?.addEventListener("click", () => {
        soundEnabled = !soundEnabled;
        try {
            localStorage.setItem(SOUND_PREF_KEY, soundEnabled ? "on" : "off");
        } catch {
            // Ignore private-mode storage restrictions
        }
        syncSoundButton();
        if (soundEnabled) {
            timerChime.unlock();
            timerChime.play();
            appendLog("info", "Timer timeout chime enabled.");
        } else {
            appendLog("info", "Timer timeout chime muted.");
        }
    });

    btnTimerToggle?.addEventListener("click", () => {
        if (timerRunning) {
            remainingMs = endTime - Date.now();
            clearFallbackChime();
            bgTicker.stop();
            timerRunning = false;
            endTime = null;
            lastRenderKey = "";
            timerBox?.classList.remove("is-running");
            btnTimerToggle.textContent = "Resume";
            document.title = originalTitle;
            publishSharedTimerState({
                running: false,
                endTime: null,
                remainingMs,
                ownerTabId: timerTabId,
                senderTabId: timerTabId,
            });
            appendLog("warn", `Timer paused at ${timerValue?.textContent || ""}.`);
            return;
        }
        startTimer("overlay button");
    });

    btnTimerReset?.addEventListener("click", () => {
        clearFallbackChime();
        bgTicker.stop();
        timerRunning = false;
        endTime = null;
        remainingMs = DURATION_MS;
        expiredAlerted = false;
        lastRenderKey = "";
        timerBox?.classList.remove("is-running", "is-expired");
        if (btnTimerToggle) btnTimerToggle.textContent = "Start";
        document.title = originalTitle;
        renderTimer(DURATION_MS);
        publishSharedTimerState({
            running: false,
            endTime: null,
            remainingMs: DURATION_MS,
            ownerTabId: timerTabId,
            senderTabId: timerTabId,
        });
        appendLog("info", "Timer reset to 06:20.");
    });

    function adjustTimerSeconds(deltaSecs) {
        const deltaMs = deltaSecs * 1000;
        clearFallbackChime();
        timerOwnerTabId = timerTabId;
        if (timerRunning && endTime !== null) {
            endTime += deltaMs;
            remainingMs = endTime - Date.now();
            if (remainingMs > 0) expiredAlerted = false;
            lastRenderKey = "";
            tickTimer();
        } else {
            remainingMs = Math.max(0, remainingMs + deltaMs);
            if (remainingMs > 0) expiredAlerted = false;
            lastRenderKey = "";
            renderTimer(remainingMs);
        }
        publishSharedTimerState({
            running: timerRunning,
            endTime,
            remainingMs,
            ownerTabId: timerOwnerTabId,
            senderTabId: timerTabId,
        });
        const sign = deltaSecs > 0 ? `+${deltaSecs}s` : `${deltaSecs}s`;
        appendLog("info", `Timer adjusted ${sign} -> ${timerValue?.textContent || ""}.`);
    }

    btnTimerSub10?.addEventListener("click", () => adjustTimerSeconds(-10));
    btnTimerAdd10?.addEventListener("click", () => adjustTimerSeconds(10));

    document.addEventListener("click", (e) => {
        if (window.getSelection?.().toString()) return;
        const targetEl = e.target instanceof Element ? e.target : e.target?.parentElement;
        if (
            !targetEl?.closest(
                "a, button, input, select, label, textarea, .hud-sidebar, .hud-panel, .hud-banner-overlay, .hud-command-bar, .hud-exec-bar, .hud-modal-backdrop"
            )
        ) {
            startTimer("background click", { restart: true });
        }
    });

    syncSoundButton();
    subscribeSharedTimerState((state) => applySharedTimerState(state, true));
    window.addEventListener("storage", (e) => {
        if (e.key === SOUND_PREF_KEY) {
            soundEnabled = e.newValue !== "off";
            syncSoundButton();
        }
    });
    const existingSharedTimer = readSharedTimerState();
    if (existingSharedTimer && (existingSharedTimer.running || existingSharedTimer.remainingMs !== DURATION_MS)) {
        applySharedTimerState(existingSharedTimer, false);
    } else {
        renderTimer(DURATION_MS);
    }

    // Camera VIN Barcode + OCR Scanner
    document.getElementById("btnScanVin")?.addEventListener("click", () => {
        reportClientMetric("app_tool", "tool:vin_scanner_open", "Scan VIN Open");
    });
    initVinScanner({
        onVinDetected: (scannedVin, sourceLabel) => {
            if (!vinInput) return;
            vinInput.value = scannedVin;
            if (soundEnabled) {
                timerChime.unlock();
                timerChime.play();
            }
            reportClientMetric("app_tool", "tool:vin_scanner_match", `Scan VIN (${sourceLabel || "Camera"})`, scannedVin);
            handleVinInput();
            appendLog("ok", `Scanned VIN via ${sourceLabel} -> ${scannedVin}`);
        },
        onLog: appendLog,
    });

    // Team Access Passcode Gate (rate-limit + anti-scraper protection)
    const btnAuthLock = document.getElementById("btnAuthLock");
    const authModal = document.getElementById("authModal");
    const authForm = document.getElementById("authForm");
    const authPasscodeInput = document.getElementById("authPasscodeInput");
    const authStatusMsg = document.getElementById("authStatusMsg");
    let authRequired = false;
    let isAuthenticated = true;
    let pendingAuthRetry = null;

    function syncAuthUi() {
        if (!btnAuthLock) return;
        if (!authRequired) {
            btnAuthLock.classList.add("is-hidden");
            return;
        }
        btnAuthLock.classList.remove("is-hidden");
        btnAuthLock.classList.toggle("hud-btn-primary", !isAuthenticated);
        btnAuthLock.textContent = isAuthenticated ? "Lock" : "Unlock";
        btnAuthLock.title = isAuthenticated
            ? "Session unlocked — click to lock"
            : "Access passcode required — click to unlock";
    }

    function openAuthModal(message = "", isError = false) {
        if (!authModal) return;
        if (authStatusMsg) {
            authStatusMsg.textContent = message;
            authStatusMsg.classList.toggle("is-hidden", !message);
            authStatusMsg.classList.toggle("is-err", isError);
        }
        authModal.classList.add("is-open");
        if (authPasscodeInput) {
            authPasscodeInput.value = "";
            setTimeout(() => authPasscodeInput.focus(), 50);
        }
    }

    function ensureUnlockedOrPrompt(retryFn) {
        if (!authRequired || (isAuthenticated && Boolean(getAuthToken()))) return true;
        isAuthenticated = false;
        syncAuthUi();
        pendingAuthRetry = retryFn || null;
        openAuthModal("Enter the team access passcode to unlock this lookup.");
        return false;
    }

    function clearVaultOnLock() {
        if (activeVaultController) {
            activeVaultController.abort();
            activeVaultController = null;
        }
        if (cachedVaultVin || cachedVaultDocs.length) {
            cachedVaultVin = "";
            cachedVaultDocs = [];
            renderModuleMatrix();
        }
    }

    function hydrateActiveVinAfterUnlock() {
        const curVin = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase();
        if (STRICT_VIN_RE.test(curVin)) {
            fetchVinVaultDocs(curVin);
        }
    }

    window.addEventListener("storage", (e) => {
        if (e.key === "linksai_auth_token") {
            isAuthenticated = !authRequired || Boolean(getAuthToken());
            syncAuthUi();
            if (!isAuthenticated) clearVaultOnLock();
            else hydrateActiveVinAfterUnlock();
        }
    });

    async function refreshAuthStatus() {
        try {
            const h = await fetchApiJson("/health", 6000, { skipAuthClear: true });
            setSystemOnlineState(true);
            if (h && typeof h.jdpower_mode === "string") {
                applyJdPowerStatus(h.jdpower_mode === "direct_link", h.jdpower_cooldown_seconds || 0);
            }
            authRequired = Boolean(h?.auth_required);
            if (!authRequired) {
                isAuthenticated = true;
                syncAuthUi();
                return;
            }
            if (!getAuthToken()) {
                isAuthenticated = false;
                syncAuthUi();
                return;
            }
            const st = await fetchApiJson("/api/v1/auth/status", 6000, { skipAuthClear: true });
            isAuthenticated = Boolean(st?.authenticated);
            if (!isAuthenticated) clearAuthToken();
            syncAuthUi();
        } catch {
            setSystemOnlineState(false);
        }
    }

    btnAuthLock?.addEventListener("click", () => {
        if (isAuthenticated && authRequired) {
            clearAuthToken();
            isAuthenticated = false;
            syncAuthUi();
            clearVaultOnLock();
            appendLog("info", "Session locked.");
        } else {
            openAuthModal("");
        }
    });

    document.getElementById("btnCloseAuthModal")?.addEventListener("click", () => {
        pendingAuthRetry = null;
        authModal?.classList.remove("is-open");
    });
    authModal?.addEventListener("click", (e) => {
        if (e.target === authModal) {
            pendingAuthRetry = null;
            authModal.classList.remove("is-open");
        }
    });

    authForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = (authPasscodeInput?.value || "").trim();
        if (!code) return;
        const submitBtn = document.getElementById("btnSubmitAuth");
        if (submitBtn) submitBtn.disabled = true;
        try {
            await loginWithPasscode(code);
            isAuthenticated = true;
            syncAuthUi();
            authModal?.classList.remove("is-open");
            appendLog("ok", "Access passcode verified — session unlocked for 30 days.");
            hydrateActiveVinAfterUnlock();
            const retry = pendingAuthRetry;
            pendingAuthRetry = null;
            if (retry) retry();
        } catch (err) {
            if (authStatusMsg) {
                authStatusMsg.textContent = err.message || "Invalid access passcode.";
                authStatusMsg.classList.remove("is-hidden");
                authStatusMsg.classList.add("is-err");
            }
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });

    window.addEventListener("linksai:auth-required", (e) => {
        authRequired = true;
        isAuthenticated = false;
        syncAuthUi();
        clearVaultOnLock();
        openAuthModal(e.detail || "Session expired — enter passcode to continue.", true);
    });

    refreshAuthStatus();

    // Auto-populate and decode ?vin= (plus carried-over ?year=&make=&model=&trim=&cyl=) when deep-linked
    const initSearchParams = new URLSearchParams(window.location.search);
    const initUrlVin = (initSearchParams.get("vin") || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 17);
    const initYear = (initSearchParams.get("year") || "").trim();
    const initMake = (initSearchParams.get("make") || "").trim().toUpperCase();
    const initModel = (initSearchParams.get("model") || "").trim();
    const initTrim = (initSearchParams.get("trim") || "").trim();
    const initCyl = (initSearchParams.get("cyl") || "").trim();
    if (/^[A-HJ-NPR-Z0-9]{17}$/.test(initUrlVin) && vinInput) {
        vinInput.value = initUrlVin;
        handleVinInput();
        if (initYear || initMake || initModel || initTrim || initCyl) {
            if (initYear) vehicleState.year = initYear;
            if (initMake) vehicleState.make = initMake;
            if (initModel) vehicleState.model = initModel;
            if (initCyl) vehicleState.cylinders = initCyl;
            if (initTrim) {
                vehicleState.trim = initTrim;
                userEditedTrim = true;
            }
            syncInputsFromState();
        }
    } else if (initUrlVin || initYear || initMake || initModel || initTrim || initCyl) {
        if (vinInput && initUrlVin) {
            vinInput.value = initUrlVin;
            handleVinInput();
        }
        if (initYear) vehicleState.year = initYear;
        if (initMake) vehicleState.make = initMake;
        if (initModel) vehicleState.model = initModel;
        if (initCyl) vehicleState.cylinders = initCyl;
        if (initTrim) {
            vehicleState.trim = initTrim;
            userEditedTrim = true;
        }
        syncInputsFromState();
    }

    // Kick off non-blocking registry fetch after all DOM event listeners are ready
    loadLinksRegistry();

    // Mobile PWA Installability (Service Worker + Android Prompt + iOS Guidance)
    if ("serviceWorker" in navigator) {
        navigator.serviceWorker
            .register("./sw.js", { scope: "./", updateViaCache: "none" })
            .then((reg) => reg.update().catch(() => {}))
            .catch(() => {});
    }

    const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    let deferredInstallPrompt = null;

    if (!isStandalone && isIos && btnInstallApp) {
        btnInstallApp.classList.remove("is-hidden");
        btnInstallApp.title = "Add VIN Links to iPhone / iPad Home Screen";
    }

    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (!isStandalone && btnInstallApp) {
            btnInstallApp.classList.remove("is-hidden");
            btnInstallApp.title = "Install VIN Links App";
        }
    });

    window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        btnInstallApp?.classList.add("is-hidden");
        appendLog("ok", "VIN Links installed as an app.");
    });

    btnInstallApp?.addEventListener("click", async () => {
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            if (choice?.outcome === "accepted") {
                btnInstallApp.classList.add("is-hidden");
            }
            return;
        }
        if (isIos) {
            const guide = document.createElement("div");
            guide.className = "hud-spec-list";
            guide.innerHTML =
                `<div class="hud-spec-row"><span class="hud-spec-key">Step 1</span><span class="hud-spec-val">Tap Safari's Share icon (square with up arrow).</span></div>` +
                `<div class="hud-spec-row"><span class="hud-spec-key">Step 2</span><span class="hud-spec-val">Scroll and tap "Add to Home Screen".</span></div>` +
                `<div class="hud-spec-row"><span class="hud-spec-key">Tip</span><span class="hud-spec-val">Once installed, Scan VIN opens the rear camera full-screen.</span></div>`;
            openServiceModal("Install on iPhone / iPad", guide);
        }
    });
});
