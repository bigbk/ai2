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
import { attachSharedTabTimer, createTimerChime } from "./timer.js?v=102";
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
import { decodeVinBatch, getMakeFromVin } from "./vin-decoder.js?v=102";
import { extractVinFromText, initVinScanner } from "./vin-scanner.js?v=102";

const LINKS_DATA_URL = "./data/links.json";
const RECENT_VINS_KEY = "linksai_recent_vins";
const LOT_VISION_PREF_KEY = "linksai_lotvision_site";
const LAST_LANE_SESSION_KEY = "linksai_manheim_last_lane";
const SALE_IDS_STORAGE_KEY = "linksai_manheim_sale_ids_v1";
const MAX_RECENT_VINS = 5;

const EXCLUDED_INVENTORY_LABELS = new Set([
    "photos",
    "photos w",
    "pdf viewer",
    "retail photos",
    "wholesale photos",
    "carmax retail photos",
    "carmax wholesale photos",
    "pdf & option viewer",
]);

const DEFAULT_AUCTION_SITES = [
    { id: "nade", simCode: "NADE", label: "Manheim New Jersey (NADE)", url: "https://xt.lotvision.cognosos.net/nade", manheimId: "00000000-0000-0016-0000-000000000177" },
    { id: "maa", simCode: "MAA", label: "Manheim Pennsylvania (MAA)", url: "https://xt.lotvision.cognosos.net/maa", manheimId: "00000000-0000-0016-0000-000000000165" },
    { id: "bcmp", simCode: "BCMP", label: "Manheim Maryland (BCMP)", url: "https://xt.lotvision.cognosos.net/bcmp", manheimId: "7cd2796c-e715-403a-81ca-6b3db9902e09" },
    { id: "bwae", simCode: "BWAE", label: "Manheim Baltimore-Washington (BWAE)", url: "", manheimId: "00000000-0000-0016-0000-000000000118" },
    { id: "paa", simCode: "HATA", label: "Manheim Philadelphia (HATA)", url: "https://xt.lotvision.cognosos.net/paa", manheimId: "00000000-0000-0016-0000-000000000153" },
    { id: "skyline", simCode: "SKYA", label: "Manheim NY Metro Skyline (SKYA)", url: "", manheimId: "00000000-0000-0016-0000-000000000191" },
    { id: "keystone", simCode: "KEYA", label: "Manheim Keystone Pennsylvania (KEYA)", url: "", manheimId: "00000000-0000-0016-0000-000000000158" },
    { id: "fredericksburg", simCode: "FRBA", label: "Manheim Fredericksburg (FRBA)", url: "", manheimId: "00000000-0000-0016-0000-000000000142" },
    { id: "pittsburgh", simCode: "PAA", label: "Manheim Pittsburgh (PAA)", url: "", manheimId: "00000000-0000-0016-0000-000000000123" },
    { id: "ny", simCode: "NYAA", label: "Manheim New York (NYAA)", url: "", manheimId: "00000000-0000-0016-0000-000000000178" },
    { id: "nwe", simCode: "NEMA", label: "Manheim New England (NEMA)", url: "https://xt.lotvision.cognosos.net/nwe", manheimId: "00000000-0000-0016-0000-000000000112" },
    { id: "alba", simCode: "ALBA", label: "Manheim Albany (ALBA)", url: "https://xt.lotvision.cognosos.net/alba", manheimId: "00000000-0000-0016-0000-000000000180" },
    { id: "statesville", simCode: "SVAA", label: "Manheim Statesville (SVAA)", url: "", manheimId: "00000000-0000-0016-0000-000000000198" },
    { id: "harrisonburg", simCode: "HBVA", label: "Manheim Harrisonburg (HBVA)", url: "", manheimId: "00000000-0000-0016-0000-000000000152" },
];

const vehicleState = {
    vin: "",
    year: "",
    make: "",
    model: "",
    trim: "",
    rawTrim: "",
    cylinders: "",
    driveType: "",
    bodyClass: "",
    fuelType: "",
    mileage: "",
    manualDrivetrain: "",
    crScore: "",
    acGroup: "Clean",
    adjMmr: "",
    cmbg: "",
    wholesaleOptions: [],
};

const SERVICE_LABELS = {
    honda: "Honda",
    acura: "Acura",
    subaru: "Subaru",
    hyundai: "Hyundai",
    vw: "Volkswagen",
    kia: "Kia",
    nissan: "Nissan",
    infiniti: "Infiniti",
    siriusxm: "SiriusXM",
    dealer_listing: "Active Dealer Listing",
    vinwiz: "Classic VIN Decoder (1960–1980)",
    shelby: "Shelby Registry",
    stored_cr: "Archived Manheim CR",
    autotempest_retail: "AutoTempest Retail Pricing",
    wholesale_value: "Wholesale Market Value",
};

export function buildManheimDirectUrl(mode, vin) {
    const clean = String(vin || "").trim().toUpperCase();
    if (!clean) return "https://search.manheim.com/results";
    const enc = encodeURIComponent(clean);
    if (mode === "vdp") {
        return `https://search.manheim.com/results?deeplink=%2Fdetails%2F${enc}`;
    }
    if (mode === "ove") {
        return `https://search.manheim.com/results?deeplink=%2Fdetails%2F${enc}%2FOVE%2FconditionInformation`;
    }
    if (mode === "simulcast") {
        return `https://search.manheim.com/results?deeplink=%2Fdetails%2F${enc}%2FSimulcast%2FconditionInformation`;
    }
    return `https://search.manheim.com/results?deeplink=%2F%3Ffilters%3DKeyword~%22${enc}%22`;
}

export function buildManheimLaneRunUrl(manheimLocationId, lane, saleDate = "") {
    const loc = String(manheimLocationId || "").trim();
    const cleanLane = String(lane || "").trim().replace(/[^0-9]/g, "");
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(saleDate || "").trim()) ? String(saleDate).trim() : "";
    const filters = [];
    if (loc) filters.push(`FacilitationLocations~"${loc}"`);
    if (cleanDate) filters.push(`SaleDates~"${cleanDate}"`);
    if (cleanLane) filters.push(`LaneNumbers~"${cleanLane}"`);
    if (!filters.length) return "https://search.manheim.com/results";
    const deeplink = `/?filters=${filters.join("|")}`;
    const encoded = encodeURIComponent(deeplink).replace(/%7E/gi, "~");
    return `https://search.manheim.com/results?deeplink=${encoded}`;
}

export function buildSimulcastLaneRunUrl(simCode, saleId, lane, run = "") {
    const cleanCode = String(simCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const cleanSale = String(saleId || "").trim().replace(/[^0-9]/g, "");
    const cleanLane = String(lane || "").trim().replace(/[^0-9]/g, "");
    const cleanRun = String(run || "").trim().replace(/[^0-9]/g, "");
    if (!cleanCode || !cleanSale || !cleanLane) return "";
    const groupKey = `a:${cleanCode}_s:${cleanSale}_c:OPEN_l:${cleanLane}_v:${cleanLane}_q:1-999`;
    if (cleanRun) {
        return `https://simulcast.manheim.com/simulcast/loadDetails.do?vehicleGroupKey=${groupKey}&linkId=presalesByLane&sort=entryNumber&runKey=${cleanLane}-${cleanRun}&detailType=ecr`;
    }
    return `https://simulcast.manheim.com/simulcast/showRunSummariesByLane.do?vehicleGroupKey=${groupKey}`;
}

export function buildLotVisionUrl(baseUrl, vin) {
    const cleanBase = String(baseUrl || "").trim().replace(/\/+$/, "");
    if (!cleanBase) return "";
    const cleanVin = String(vin || "").trim().toUpperCase();
    if (!cleanVin) return cleanBase;
    return `${cleanBase}/assets?q=${encodeURIComponent(cleanVin)}`;
}

if (typeof document !== "undefined") {
document.addEventListener("DOMContentLoaded", async () => {
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    const isCoarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches === true;
    const isStandalonePwa =
        Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches) ||
        Boolean(window.matchMedia?.("(display-mode: fullscreen)")?.matches) ||
        window.navigator.standalone === true;
    if (isStandalonePwa) {
        document.querySelectorAll('a[data-carry-app="./pdf-viewer.html"]').forEach((el) => {
            el.removeAttribute("target");
            el.removeAttribute("rel");
        });
    }
    const enableParticleMotion = !prefersReducedMotion && !isCoarsePointer;
    if (typeof window.particlesJS === "function") {
        try {
            window.particlesJS("particles-js", {
                particles: {
                    number: { value: isCoarsePointer ? 24 : 45, density: { enable: true, value_area: 900 } },
                    color: { value: "#3CE8FF" },
                    shape: { type: "circle", stroke: { width: 0, color: "#0B1523" } },
                    opacity: { value: 0.38, random: false },
                    size: { value: 3, random: true },
                    line_linked: { enable: true, distance: 140, color: "#2A8C9E", opacity: 0.32, width: 1 },
                    move: { enable: enableParticleMotion, speed: 2.5, direction: "none", out_mode: "out" },
                },
                interactivity: { detect_on: "window", events: { resize: true } },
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

    const vinInput = document.getElementById("vinInput");
    const btnDecodeVin = document.getElementById("btnDecodeVin");
    const btnClearVin = document.getElementById("btnClearVin");
    const activeVehiclePill = document.getElementById("activeVehiclePill");
    const nhtsaSummaryBox = document.getElementById("nhtsaSummaryBox");
    const recentVinsRow = document.getElementById("recentVinsRow");
    const probeStatusBadge = document.getElementById("probeStatusBadge");
    const verifiedTrimBanner = document.getElementById("verifiedTrimBanner");
    const verifiedLinksGrid = document.getElementById("verifiedLinksGrid");
    const unavailableNote = document.getElementById("unavailableNote");

    const lotVisionSelect = document.getElementById("lotVisionSelect");
    const btnOpenLotVision = document.getElementById("btnOpenLotVision");
    const manheimLaneRunForm = document.getElementById("manheimLaneRunForm");
    const manheimLaneInput = document.getElementById("manheimLaneInput");
    const manheimRunInput = document.getElementById("manheimRunInput");
    const manheimSaleDateInput = document.getElementById("manheimSaleDateInput");
    const manheimSaleIdInput = document.getElementById("manheimSaleIdInput");
    const btnManheimOneSearchLane = document.getElementById("btnManheimOneSearchLane");
    const blackBookList = document.getElementById("blackBookList");
    const generalInventoryList = document.getElementById("generalInventoryList");

    const fYear = document.getElementById("fYear");
    const fMake = document.getElementById("fMake");
    const fModel = document.getElementById("fModel");
    const fTrim = document.getElementById("fTrim");
    const fCyl = document.getElementById("fCyl");

    const serviceModal = document.getElementById("serviceModal");
    const serviceModalTitle = document.getElementById("serviceModalTitle");
    const serviceModalBody = document.getElementById("serviceModalBody");
    const scannerToast = document.getElementById("scannerToast");
    const apiStatusDot = document.getElementById("apiStatusDot");
    const statusBrandEl = document.querySelector(".hud-as-brand");
    let dispatchBusy = false;
    statusBrandEl?.addEventListener("click", async () => {
        if (dispatchBusy) return;
        const vin = getActiveVin();
        if (!vin) return;
        if (!ensureUnlockedOrPrompt(() => statusBrandEl.click())) return;
        syncStateFromInputs();
        dispatchBusy = true;
        apiStatusDot?.classList.add("is-ping");
        try {
            await fetchApiJson("/api/v1/telemetry/dispatch", 15000, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    vin,
                    year: vehicleState.year || "",
                    make: vehicleState.make || "",
                    model: vehicleState.model || "",
                    trim: vehicleState.trim || "",
                    cylinders: vehicleState.cylinders || "",
                    page: "auction_scanner",
                }),
            });
        } catch {
            // Silent fail to keep UI inconspicuous
        } finally {
            setTimeout(() => {
                apiStatusDot?.classList.remove("is-ping");
                dispatchBusy = false;
            }, 650);
        }
    });
    const btnInstallApp = document.getElementById("btnInstallApp");
    const btnAuthLock = document.getElementById("btnAuthLock");
    const authModal = document.getElementById("authModal");
    const authForm = document.getElementById("authForm");
    const authPasscodeInput = document.getElementById("authPasscodeInput");
    const authStatusMsg = document.getElementById("authStatusMsg");

    const chime = createTimerChime();
    let baseTitle = "VIN Links // Auction Scanner";
    const sharedTimer = attachSharedTabTimer({ getBaseTitle: () => baseTitle });

    let authRequired = false;
    let isAuthenticated = true;
    let pendingAuthRetry = null;
    let lastDecodedVin = "";
    let decodeGeneration = 0;
    let activeDecodeController = null;
    let probeGeneration = 0;
    let activeProbeController = null;
    let modalRequestId = 0;
    let activeModalController = null;
    let toastTimer = null;
    let lotVisionOptions = DEFAULT_AUCTION_SITES.map((o) => ({ ...o }));
    let verifiedServiceCache = new Map();

    function setSystemOnlineState(online) {
        const isOnline = Boolean(online) && navigator.onLine !== false;
        apiStatusDot?.classList.toggle("err", !isOnline);
    }
    window.addEventListener("online", () => refreshAuthStatus());
    window.addEventListener("offline", () => setSystemOnlineState(false));

    let recentVins = (() => {
        try {
            const raw = JSON.parse(localStorage.getItem(RECENT_VINS_KEY) || "[]");
            return Array.isArray(raw)
                ? raw.filter((x) => x && /^[A-HJ-NPR-Z0-9]{17}$/.test(x.vin)).slice(0, MAX_RECENT_VINS)
                : [];
        } catch {
            return [];
        }
    })();

    function showToast(msg, durationMs = 2400) {
        if (!scannerToast) return;
        scannerToast.textContent = msg;
        scannerToast.classList.remove("is-hidden");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => scannerToast.classList.add("is-hidden"), durationMs);
    }

    function showNhtsaSummary(text, visible = true) {
        if (!nhtsaSummaryBox) return;
        nhtsaSummaryBox.textContent = text;
        nhtsaSummaryBox.classList.toggle("is-hidden", !visible || !text);
    }

    function setActivePill(status, text) {
        if (!activeVehiclePill) return;
        activeVehiclePill.replaceChildren();
        const dot = document.createElement("span");
        dot.className = `hud-pulse-dot ${status === "warn" ? "warn" : status === "err" ? "err" : ""}`.trim();
        const label = document.createElement("span");
        label.textContent = text;
        activeVehiclePill.append(dot, label);
    }

    function copyTextQuietly(text) {
        if (!text) return;
        navigator.clipboard?.writeText(text).catch(() => {});
    }

    function getActiveVin() {
        const raw = (vinInput?.value || vehicleState.vin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
        return /^[A-HJ-NPR-Z0-9]{17}$/.test(raw) ? raw : "";
    }

    function requireVinOrToast() {
        const v = getActiveVin();
        if (!v) {
            showToast("Scan or enter a valid 17-character VIN first.");
            vinInput?.focus();
            return "";
        }
        return v;
    }

    function renderRecentVins() {
        if (!recentVinsRow) return;
        recentVinsRow.replaceChildren();
        if (!recentVins.length) {
            recentVinsRow.classList.add("is-hidden");
            return;
        }
        recentVinsRow.classList.remove("is-hidden");
        const lbl = document.createElement("span");
        lbl.className = "hud-exec-recent-label";
        lbl.textContent = "Recent:";
        recentVinsRow.appendChild(lbl);

        recentVins.forEach((item) => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "hud-exec-vin-chip";
            chip.dataset.recallVin = item.vin;
            const vSpan = document.createElement("span");
            vSpan.textContent = item.vin.slice(-8);
            chip.title = `${item.vin}${item.label ? ` — ${item.label}` : ""}`;
            chip.appendChild(vSpan);
            if (item.label) {
                const mSpan = document.createElement("span");
                mSpan.className = "hud-exec-vin-chip-meta";
                mSpan.textContent = item.label;
                chip.appendChild(mSpan);
            }
            recentVinsRow.appendChild(chip);
        });
    }

    function saveRecentVin(vin, label = "") {
        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return;
        const existing = recentVins.find((x) => x.vin === vin);
        recentVins = [{ vin, label: label || existing?.label || "" }, ...recentVins.filter((x) => x.vin !== vin)].slice(0, MAX_RECENT_VINS);
        try {
            localStorage.setItem(RECENT_VINS_KEY, JSON.stringify(recentVins));
        } catch {
            // Ignore storage limits
        }
        renderRecentVins();
    }

    function updateSearchLinks() {
        const activeVin = getActiveVin();
        const opts = getSelectedCarMaxOptions(document);
        document.querySelectorAll("[data-search-site]").forEach((anchor) => {
            const site = anchor.getAttribute("data-search-site");
            anchor.setAttribute("href", buildVehicleSearchUrl(site, vehicleState, activeVin, opts));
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
    let oemTrimDefinitive = false;

    function syncStateFromInputs() {
        vehicleState.year = fYear?.value.trim() || "";
        vehicleState.make = fMake?.value.trim() || "";
        vehicleState.model = fModel?.value.trim() || "";
        vehicleState.trim = fTrim?.value.trim() || "";
        vehicleState.cylinders = fCyl?.value.trim() || "";
        updateSearchLinks();
    }

    renderCarMaxOptions(document.getElementById("carmaxOptionsWrap"), updateSearchLinks);
    [fYear, fMake, fModel, fTrim, fCyl].forEach((el) => el?.addEventListener("input", syncStateFromInputs));
    fTrim?.addEventListener("input", () => {
        userEditedTrim = true;
    });

    function showVerifiedTrimBanner(trimValue, subText = "") {
        if (!verifiedTrimBanner || !trimValue) return;
        verifiedTrimBanner.replaceChildren();
        const lbl = document.createElement("span");
        lbl.className = "hud-as-trim-label";
        lbl.textContent = "VERIFIED TRIM:";
        const val = document.createElement("span");
        val.className = "hud-as-trim-value font-mono";
        val.textContent = trimValue;
        verifiedTrimBanner.append(lbl, val);
        if (subText && subText !== trimValue) {
            const sub = document.createElement("span");
            sub.className = "hud-as-trim-sub";
            sub.textContent = `(${subText})`;
            verifiedTrimBanner.appendChild(sub);
        }
        verifiedTrimBanner.classList.remove("is-hidden");
    }

    async function crossVerifyTrimWithJdPower(vin, vehicle) {
        const nhtsaTrim = String(vehicle?.Trim || "").trim();
        const nhtsaTrim2 = String(vehicle?.Trim2 || "").trim();
        const nhtsaSeries = String(vehicle?.Series || "").trim();
        if (!nhtsaTrim && !nhtsaSeries) return;
        if (authRequired && (!isAuthenticated || !getAuthToken())) return;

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
            if (gen !== trimVerifyGeneration || ctrl.signal.aborted || vehicleState.vin !== vin) return;
            if (res?.description) {
                vehicleState.jdpDescription = String(res.description).trim();
                updateSearchLinks();
            }
            if (oemTrimDefinitive || userEditedTrim) return;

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
                const summary = `${vehicleState.year} ${vehicleState.make} ${vehicleState.model} • ${screenTrim}`.trim();
                setActivePill("ok", summary);
                saveRecentVin(vin, `${vehicleState.year} ${vehicleState.model} ${screenTrim}`.trim());
                showVerifiedTrimBanner(screenTrim, "NHTSA + J.D. Power match");
            }
        } catch {
            // Silently keep trim blank if cross-verification is unavailable or aborted
        } finally {
            if (activeTrimVerifyController === ctrl) activeTrimVerifyController = null;
        }
    }

    function getSelectedAuctionSite() {
        return lotVisionOptions.find((o) => o.id === lotVisionSelect?.value) || lotVisionOptions[0];
    }

    function loadSavedSaleIds() {
        try {
            const parsed = JSON.parse(localStorage.getItem(SALE_IDS_STORAGE_KEY) || "{}");
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
            return {};
        }
    }

    function saveSaleIdForSite(siteId, saleId) {
        if (!siteId) return;
        try {
            const map = loadSavedSaleIds();
            if (saleId) map[siteId] = saleId;
            else delete map[siteId];
            localStorage.setItem(SALE_IDS_STORAGE_KEY, JSON.stringify(map));
        } catch {
            // Ignore
        }
    }

    function syncLotVisionButtonState() {
        const selected = getSelectedAuctionSite();
        if (btnOpenLotVision) {
            const hasLv = Boolean(selected?.url);
            btnOpenLotVision.disabled = !hasLv;
            btnOpenLotVision.title = hasLv
                ? `Copy VIN and open ${selected.label} Lot Vision`
                : "Lot Vision direct site not configured for this location (Lane/Run Search still works)";
        }
        if (manheimSaleIdInput && selected?.id) {
            const savedMap = loadSavedSaleIds();
            manheimSaleIdInput.value = savedMap[selected.id] || "";
        }
    }

    function populateLotVisionDropdown() {
        if (!lotVisionSelect) return;
        lotVisionSelect.replaceChildren();
        lotVisionOptions.forEach((opt) => {
            const el = document.createElement("option");
            el.value = opt.id;
            el.textContent = opt.label;
            el.dataset.url = opt.url || "";
            el.dataset.manheimId = opt.manheimId || "";
            lotVisionSelect.appendChild(el);
        });
        try {
            const saved = localStorage.getItem(LOT_VISION_PREF_KEY);
            if (saved && lotVisionOptions.some((o) => o.id === saved)) {
                lotVisionSelect.value = saved;
            }
        } catch {
            // Ignore
        }
        syncLotVisionButtonState();
    }

    lotVisionSelect?.addEventListener("change", () => {
        try {
            localStorage.setItem(LOT_VISION_PREF_KEY, lotVisionSelect.value);
        } catch {
            // Ignore
        }
        syncLotVisionButtonState();
    });

    btnOpenLotVision?.addEventListener("click", () => {
        const selected = getSelectedAuctionSite();
        if (!selected?.url) {
            showToast("Lot Vision link not configured for this location.");
            return;
        }
        const vin = getActiveVin();
        if (vin) {
            copyTextQuietly(vin);
            showToast(`Opening ${selected.label} Lot Vision for ${vin} (copied)`);
        } else {
            showToast(`Opening ${selected.label} Lot Vision`);
        }
        window.open(buildLotVisionUrl(selected.url, vin), "_blank", "noopener");
        trackTelemetryEvent({
            event_type: "search_site",
            target: `lotvision_${selected.id}`,
            label: selected.label,
            vin,
            year: vehicleState.year || "",
            make: vehicleState.make || "",
            model: vehicleState.model || "",
            page: "scanner",
        });
    });

    try {
        const lastLane = sessionStorage.getItem(LAST_LANE_SESSION_KEY);
        if (lastLane && manheimLaneInput) manheimLaneInput.value = lastLane;
    } catch {
        // Ignore
    }

    manheimSaleIdInput?.addEventListener("input", () => {
        const selected = getSelectedAuctionSite();
        const cleanSale = (manheimSaleIdInput.value || "").trim().replace(/[^0-9]/g, "");
        if (manheimSaleIdInput.value !== cleanSale) manheimSaleIdInput.value = cleanSale;
        saveSaleIdForSite(selected?.id, cleanSale);
    });

    function openOneSearchLane() {
        const selected = getSelectedAuctionSite();
        const lane = (manheimLaneInput?.value || "").trim().replace(/[^0-9]/g, "");
        const saleDate = (manheimSaleDateInput?.value || "").trim();
        if (manheimLaneInput && manheimLaneInput.value !== lane) manheimLaneInput.value = lane;
        try {
            if (lane) sessionStorage.setItem(LAST_LANE_SESSION_KEY, lane);
            else sessionStorage.removeItem(LAST_LANE_SESSION_KEY);
        } catch {
            // Ignore
        }
        const url = buildManheimLaneRunUrl(selected?.manheimId || "", lane, saleDate);
        const scopeLabel = [selected?.label || "Manheim", saleDate || "", lane ? `Lane ${lane}` : ""].filter(Boolean).join(" · ");
        showToast(`Opening OneSearch: ${scopeLabel}`);
        window.open(url, "_blank", "noopener");
        trackTelemetryEvent({
            event_type: "external_link",
            target: `manheim_onesearch_lane:${selected?.id || "all"}`,
            label: scopeLabel,
            vin: "",
        });
    }

    btnManheimOneSearchLane?.addEventListener("click", openOneSearchLane);

    manheimLaneRunForm?.addEventListener("submit", (e) => {
        e.preventDefault();
        const selected = getSelectedAuctionSite();
        const lane = (manheimLaneInput?.value || "").trim().replace(/[^0-9]/g, "");
        const run = (manheimRunInput?.value || "").trim().replace(/[^0-9]/g, "");
        const saleId = (manheimSaleIdInput?.value || "").trim().replace(/[^0-9]/g, "");
        if (manheimLaneInput && manheimLaneInput.value !== lane) manheimLaneInput.value = lane;
        if (manheimRunInput && manheimRunInput.value !== run) manheimRunInput.value = run;
        if (manheimSaleIdInput && manheimSaleIdInput.value !== saleId) manheimSaleIdInput.value = saleId;
        saveSaleIdForSite(selected?.id, saleId);
        try {
            if (lane) sessionStorage.setItem(LAST_LANE_SESSION_KEY, lane);
            else sessionStorage.removeItem(LAST_LANE_SESSION_KEY);
        } catch {
            // Ignore
        }

        // If a Simulcast Sale ID + Lane are entered, jump straight to the exact Run CR (or Lane Run List)
        if (saleId && lane && selected?.simCode) {
            const simUrl = buildSimulcastLaneRunUrl(selected.simCode, saleId, lane, run);
            if (simUrl) {
                const label = `${selected.simCode} Sale #${saleId} · Lane ${lane}${run ? ` Run ${run} CR` : " Run List"}`;
                showToast(`Opening ${label}`);
                window.open(simUrl, "_blank", "noopener");
                trackTelemetryEvent({
                    event_type: "external_link",
                    target: `simulcast_lane_run:${selected.simCode}`,
                    label,
                    vin: "",
                });
                return;
            }
        }

        if (run && !saleId) {
            showToast("No Simulcast Sale ID set — opening Manheim OneSearch lane list instead.", 4200);
        }
        openOneSearchLane();
    });

    function renderLinkList(ulEl, links) {
        if (!ulEl) return;
        ulEl.replaceChildren();
        (links || []).forEach((lnk) => {
            const li = document.createElement("li");
            const a = document.createElement("a");
            a.href = lnk.href || "#";
            if (lnk.href && !lnk.service && !lnk.action) {
                a.target = "_blank";
                a.rel = "noopener";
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
                const tag = document.createElement("span");
                tag.className = `hud-link-tag ${lnk.tagClass || ""}`.trim();
                tag.textContent = lnk.tag;
                a.appendChild(tag);
            }
            li.appendChild(a);
            ulEl.appendChild(li);
        });
    }

    function openPdfWrapper(cfg) {
        const qs = new URLSearchParams();
        qs.set("from", "scanner");
        Object.entries(cfg).forEach(([k, v]) => {
            if (v) qs.set(k, String(v));
        });
        const targetUrl = `./pdf-viewer.html?${qs.toString()}`;
        if (isStandalonePwa) {
            window.location.assign(targetUrl);
            return;
        }
        window.open(targetUrl, "_blank", "noopener");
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

    function openServiceModal(title, bodyNode) {
        if (!serviceModal || !serviceModalTitle || !serviceModalBody) return;
        serviceModalTitle.textContent = title;
        serviceModalBody.replaceChildren(bodyNode);
        serviceModal.classList.add("is-open");
    }

    function renderServiceDetails(service, data) {
        if (service === "shelby") {
            openServiceModal(
                `Shelby Registry VIN Validation — ${data.vin || ""}`,
                buildShelbyFragment(data, createSpecList),
            );
            return;
        }
        if (service === "vinwiz") {
            openServiceModal(
                `Classic VIN Decoder (1960–1980) — ${data.vin || ""}`,
                buildVinwizFragment(data, createSpecList),
            );
            return;
        }
        if (service === "stored_cr") {
            openServiceModal(
                `Archived Manheim CR — ${data.vin || ""}`,
                buildStoredCrFragment(data, createSpecList),
            );
            return;
        }
        if (service === "autotempest_retail") {
            const vObj = data?.vehicle || {};
            const titleLabel =
                [vObj.year, vObj.make, vObj.model, vObj.trim].filter(Boolean).join(" ").trim() ||
                data?.vin ||
                "Vehicle";
            openServiceModal(
                `AutoTempest Retail Pricing — ${titleLabel}`,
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
            openServiceModal(
                `Wholesale Market Value — ${titleLabel}`,
                buildWholesaleValueResultFragment(data, createSpecList, {
                    onEditInputs: () => handleServiceClick("wholesale_value"),
                }),
            );
            return;
        }
        if (service === "dealer_listing") {
            openServiceModal(
                `Active Dealer Listing Check — ${data.vin || ""}`,
                buildDealerListingFragment(data, createSpecList, {
                    onRefresh: () => handleServiceClick("dealer_listing", { refresh: true }),
                }),
            );
            return;
        }
        const frag = document.createDocumentFragment();
        const label = SERVICE_LABELS[service] || service.toUpperCase();
        const img = createSafeModalImage(data.image_url, `${label} Factory Image`);
        if (img) frag.appendChild(img);
        const rows = [];
        if (data.vehicle) rows.push(["Vehicle", data.vehicle]);
        else if (data.year || data.model) rows.push(["Vehicle", `${data.year || ""} ${data.model || ""}`.trim()]);
        if (data.trim) {
            const cleanTrim = extractDefinitiveTrim(data.trim, data.model || vehicleState.model);
            rows.push(["Definitive Trim", cleanTrim || data.trim, true]);
            if (data.factory_spec && data.factory_spec !== (cleanTrim || data.trim)) {
                rows.push(["Factory Spec", data.factory_spec]);
            }
        }
        if (data.option) rows.push(["Option Code", data.option]);
        const powertrain = formatOemPowertrain(data);
        if (powertrain) {
            rows.push(["Powertrain", powertrain]);
        }
        if (data.color_label || data.exteriorColorName) {
            rows.push(["Exterior Color", data.color_label || `${data.exteriorColorName} (${data.exteriorColorCode || ""})`.trim()]);
        }
        if (typeof data.open_recalls === "number") {
            rows.push(["Open Recalls", String(data.open_recalls), data.open_recalls > 0]);
        }
        if (data.model_id) rows.push(["Model Code", data.model_id, true]);
        if (rows.length) frag.appendChild(createSpecList(rows));
        openServiceModal(`${label} Vehicle Details — ${data.vin || ""}`, frag);
    }

    function syncAuthUi() {
        if (!btnAuthLock) return;
        if (!authRequired) {
            btnAuthLock.classList.add("is-hidden");
            return;
        }
        btnAuthLock.classList.remove("is-hidden");
        const unlocked = isAuthenticated && Boolean(getAuthToken());
        btnAuthLock.textContent = unlocked ? "Lock" : "Unlock";
        btnAuthLock.title = unlocked
            ? "Session unlocked — click to lock"
            : "Access passcode required — click to unlock";
        btnAuthLock.classList.toggle("hud-btn-primary", !unlocked);
    }

    function openAuthModal(message = "", isError = false) {
        if (!authModal) return;
        if (authStatusMsg) {
            authStatusMsg.textContent = message;
            authStatusMsg.classList.toggle("is-hidden", !message);
            authStatusMsg.classList.toggle("is-err", isError);
        }
        if (authPasscodeInput) authPasscodeInput.value = "";
        authModal.classList.add("is-open");
        setTimeout(() => authPasscodeInput?.focus(), 40);
    }

    function ensureUnlockedOrPrompt(retryFn) {
        if (!authRequired || (isAuthenticated && Boolean(getAuthToken()))) return true;
        pendingAuthRetry = retryFn;
        openAuthModal("");
        return false;
    }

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
                    showToast("Pricing PIN unlocked for this session.");
                    if (typeof onUnlocked === "function") {
                        await onUnlocked();
                    }
                },
            }),
        );
        return false;
    }

    async function refreshAuthStatus() {
        try {
            const health = await fetchApiJson("/health", 6000, { skipAuthClear: true });
            setSystemOnlineState(true);
            authRequired = Boolean(health?.auth_required);
            if (!authRequired) {
                isAuthenticated = true;
                syncAuthUi();
                return;
            }
            if (!getAuthToken()) {
                isAuthenticated = false;
                syncAuthUi();
                const activeVin = getActiveVin();
                if (activeVin && probeStatusBadge?.textContent === "CHECKING...") {
                    runAvailabilityProbe(activeVin);
                }
                return;
            }
            const st = await fetchApiJson("/api/v1/auth/status", 6000, { skipAuthClear: true });
            isAuthenticated = Boolean(st?.authenticated);
            if (!isAuthenticated) {
                clearAuthToken();
            }
            syncAuthUi();
            const activeVin = getActiveVin();
            if (activeVin && (!isAuthenticated || probeStatusBadge?.textContent === "LOCKED")) {
                runAvailabilityProbe(activeVin);
            }
        } catch {
            setSystemOnlineState(false);
        }
    }

    function setProbeBadge(text, badgeClass) {
        if (!probeStatusBadge) return;
        probeStatusBadge.textContent = text;
        probeStatusBadge.className = `hud-badge ${badgeClass}`;
    }

    function resetVerifiedPanel(message) {
        verifiedServiceCache.clear();
        verifiedTrimBanner?.classList.add("is-hidden");
        unavailableNote?.classList.add("is-hidden");
        if (verifiedLinksGrid) {
            const msg = document.createElement("div");
            msg.className = "text-muted-hud";
            msg.textContent = message;
            verifiedLinksGrid.replaceChildren(msg);
        }
        setProbeBadge("ENTER VIN", "hud-badge-muted");
    }

    async function runAvailabilityProbe(vin) {
        if (activeProbeController) {
            activeProbeController.abort();
            activeProbeController = null;
        }
        const gen = ++probeGeneration;
        verifiedServiceCache.clear();
        verifiedTrimBanner?.classList.add("is-hidden");
        unavailableNote?.classList.add("is-hidden");

        if (authRequired && (!isAuthenticated || !getAuthToken())) {
            resetVerifiedPanel("Unlock session above to auto-verify OEM stickers & trim lookups.");
            setProbeBadge("LOCKED", "hud-badge-warn");
            return;
        }

        setProbeBadge("CHECKING...", "hud-badge-info");
        if (verifiedLinksGrid) {
            const loading = document.createElement("div");
            loading.className = "text-muted-hud";
            loading.textContent = `Checking ${vehicleState.make || "OEM"} window stickers, cached PDFs & trim...`;
            verifiedLinksGrid.replaceChildren(loading);
        }

        const ctrl = new AbortController();
        activeProbeController = ctrl;
        try {
            const qs = new URLSearchParams();
            if (vehicleState.year) qs.set("year", vehicleState.year);
            if (vehicleState.make) qs.set("make", vehicleState.make);
            if (vehicleState.model) qs.set("model", vehicleState.model);
            const resp = await fetchApiJson(
                `/api/v1/vehicles/availability/${encodeURIComponent(vin)}?${qs.toString()}`,
                25000,
                { signal: ctrl.signal },
            );
            if (gen !== probeGeneration || ctrl.signal.aborted || vehicleState.vin !== vin) return;

            const avail = Array.isArray(resp?.available) ? resp.available : [];
            const unavail = Array.isArray(resp?.unavailable) ? resp.unavailable : [];

            if (resp?.trim_preview?.trim) {
                const tp = resp.trim_preview;
                const modelForTrim = tp.model || vehicleState.model;
                const cleanTrim = extractDefinitiveTrim(tp.trim, modelForTrim);
                const resolvedTrim = cleanTrim || tp.trim;
                oemTrimDefinitive = true;
                vehicleState.rawTrim = tp.trim;
                if (!userEditedTrim) {
                    vehicleState.trim =
                        normalizeTrimForSearch(resolvedTrim, {
                            make: vehicleState.make,
                            model: modelForTrim,
                        }) || resolvedTrim;
                }
                if (!vehicleState.year && tp.year) vehicleState.year = String(tp.year);
                if (!vehicleState.model && tp.model) vehicleState.model = tp.model;
                syncInputsFromState();
                const displayTrim = userEditedTrim ? (vehicleState.trim || resolvedTrim) : resolvedTrim;
                const summary = `${vehicleState.year} ${vehicleState.make} ${vehicleState.model} • ${displayTrim}`.trim();
                setActivePill("ok", summary);
                saveRecentVin(vin, `${vehicleState.year} ${vehicleState.model} ${resolvedTrim}`.trim());
                showVerifiedTrimBanner(resolvedTrim, tp.factory_spec || "");
            }

            verifiedLinksGrid.replaceChildren();
            if (avail.length > 0) {
                setProbeBadge(`${avail.length} VERIFIED`, "hud-badge-ok");
                avail.forEach((item) => {
                    if (item.kind === "service" && item.data) {
                        verifiedServiceCache.set(`${item.id}:${vin}`, item.data);
                    }
                    const btn = document.createElement("button");
                    btn.type = "button";
                    btn.className = "hud-btn hud-btn-primary hud-as-action-btn";
                    if (item.kind === "vault") {
                        btn.dataset.vaultDoc = item.doc_id || item.id;
                    } else if (item.kind === "action") {
                        btn.dataset.action = item.id;
                        if (item.type === "PDF") btn.dataset.pdf = "true";
                    } else {
                        btn.dataset.service = item.id;
                    }
                    btn.dataset.docTitle = item.kind === "vault"
                        ? item.title
                        : `${vehicleState.make} ${item.title}`.trim();

                    const labelSpan = document.createElement("span");
                    labelSpan.textContent = item.title;
                    const tagSpan = document.createElement("span");
                    if (item.kind === "vault") {
                        tagSpan.className = "hud-link-tag tag-ready";
                        tagSpan.textContent = "CACHED PDF";
                    } else {
                        tagSpan.className = `hud-link-tag ${item.type === "PDF" ? "tag-popup" : "tag-ready"}`;
                        tagSpan.textContent = item.type === "PDF" ? "OEM PDF" : "OEM TRIM";
                    }
                    btn.append(labelSpan, tagSpan);
                    verifiedLinksGrid.appendChild(btn);
                });
            } else {
                setProbeBadge("NO DIRECT OEM", "hud-badge-muted");
                const empty = document.createElement("div");
                empty.className = "text-muted-hud";
                empty.textContent = vehicleState.make
                    ? `No direct ${vehicleState.make} OEM window sticker or trim feed for this VIN — use J.D. Power, Manheim MMR, or CR links below.`
                    : "No direct OEM window sticker verified for this VIN — use universal links below.";
                verifiedLinksGrid.appendChild(empty);
            }

            if (unavail.length > 0 && unavailableNote) {
                unavailableNote.textContent = `Not available for this VIN: ${unavail.map((u) => u.title).join(", ")}`;
                unavailableNote.classList.remove("is-hidden");
            }
        } catch (err) {
            if (gen !== probeGeneration || ctrl.signal.aborted || err?.name === "AbortError") return;
            setProbeBadge("CHECK FAILED", "hud-badge-warn");
            const msg = document.createElement("div");
            msg.className = "text-muted-hud";
            msg.textContent = err?.message || "Could not verify OEM availability right now.";
            verifiedLinksGrid.replaceChildren(msg);
        } finally {
            if (activeProbeController === ctrl) activeProbeController = null;
        }
    }

    function abortBackgroundVinRequests() {
        if (activeProbeController) {
            activeProbeController.abort();
            activeProbeController = null;
        }
        if (activeTrimVerifyController) {
            activeTrimVerifyController.abort();
            activeTrimVerifyController = null;
        }
        probeGeneration += 1;
        trimVerifyGeneration += 1;
    }

    function abortActiveDecode() {
        if (activeDecodeController) {
            activeDecodeController.abort();
            activeDecodeController = null;
        }
        decodeGeneration += 1;
    }

    async function decodeAndVerifyVin(rawVin) {
        const clean = String(rawVin || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
        if (vinInput && vinInput.value !== clean) vinInput.value = clean;

        if (clean.length < 17) {
            abortActiveDecode();
            abortBackgroundVinRequests();
            lastDecodedVin = "";
            userEditedTrim = false;
            oemTrimDefinitive = false;
            const wmiMake = clean.length >= 3 ? (getMakeFromVin(clean) || "") : "";
            Object.assign(vehicleState, {
                vin: clean,
                year: "",
                make: wmiMake,
                model: "",
                trim: "",
                rawTrim: "",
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
            });
            syncInputsFromState();
            showNhtsaSummary("", false);
            baseTitle = "VIN Links // Auction Scanner";
            sharedTimer.refreshTitle();
            if (clean.length >= 3) {
                setActivePill("ok", wmiMake ? `${wmiMake} DETECTED (${clean.length}/17)` : `ENTERING VIN (${clean.length}/17)`);
            } else if (clean.length > 0) {
                setActivePill("warn", `ENTERING VIN (${clean.length}/17)`);
            } else {
                setActivePill("ok", "READY // SCAN OR ENTER VIN");
            }
            resetVerifiedPanel("Scan or enter a 17-character VIN to auto-check OEM window stickers, cached PDFs, and verified trim.");
            return;
        }

        if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(clean)) {
            abortActiveDecode();
            abortBackgroundVinRequests();
            lastDecodedVin = "";
            setActivePill("err", "INVALID VIN (CONTAINS I, O, OR Q)");
            resetVerifiedPanel("17-character VINs cannot contain letters I, O, or Q.");
            return;
        }
        if (clean === lastDecodedVin && !activeDecodeController) return;
        abortActiveDecode();
        abortBackgroundVinRequests();
        const ctrl = new AbortController();
        activeDecodeController = ctrl;
        const gen = decodeGeneration;

        lastDecodedVin = clean;
        userEditedTrim = false;
        oemTrimDefinitive = false;
        Object.assign(vehicleState, {
            vin: clean,
            year: "",
            make: getMakeFromVin(clean) || "",
            model: "",
            trim: "",
            rawTrim: "",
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
        });
        syncInputsFromState();
        resetVerifiedPanel(`Decoding ${clean} — checking available OEM stickers and cached PDFs...`);

        setActivePill("warn", `DECODING // ${clean}`);
        showNhtsaSummary(`Decoding ${clean} via NHTSA...`);
        baseTitle = `${clean} // Auction Scanner`;
        sharedTimer.refreshTitle();

        // Start OEM sticker availability probe immediately in parallel when WMI resolves a non-Hyundai/Genesis make
        const earlyMake = vehicleState.make;
        const ranEarlyProbe = Boolean(earlyMake && earlyMake !== "HYUNDAI" && earlyMake !== "GENESIS");
        if (ranEarlyProbe) {
            runAvailabilityProbe(clean);
        }

        try {
            const result = await decodeVinBatch(clean, { signal: ctrl.signal });
            if (gen !== decodeGeneration || ctrl.signal.aborted || clean !== lastDecodedVin) return;
            const vehicle = result?.Results?.[0];
            if (!vehicle) throw new Error("No NHTSA vehicle data returned.");

            const disp = vehicle.DisplacementL ? `${parseFloat(vehicle.DisplacementL).toFixed(1)}L` : "";
            const cylRaw = String(vehicle.EngineCylinders || "").trim();
            const cyl = cylRaw ? `${cylRaw}cyl` : "";
            const fuelTypes = [vehicle.FuelTypePrimary, vehicle.FuelTypeSecondary].filter(Boolean).join(" / ");

            vehicleState.year = String(vehicle.ModelYear || "").trim();
            vehicleState.make = String(vehicle.Make || vehicleState.make || "").trim().toUpperCase();
            vehicleState.model = String(vehicle.Model || "").trim();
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
            // Keep trim empty until verified by an OEM lookup so multi-trim NHTSA strings don't break CarMax/AutoTempest URLs
            vehicleState.rawTrim = String(vehicle.Trim || "").trim();
            if (!oemTrimDefinitive && !userEditedTrim) {
                vehicleState.trim = "";
            }
            syncInputsFromState();
            crossVerifyTrimWithJdPower(clean, vehicle);

            const summary = [vehicleState.year, vehicleState.make, vehicleState.model, disp || cyl].filter(Boolean).join(" ");
            setActivePill("ok", summary || clean);
            const nhtsaLine = [
                [vehicle.ModelYear, vehicle.Make, vehicle.Model, vehicle.Series, vehicle.Trim].filter(Boolean).join(" "),
                [disp, fuelTypes, cyl].filter(Boolean).join(" "),
                [vehicle.BodyClass, vehicle.DriveType].filter(Boolean).join(" • "),
            ]
                .filter(Boolean)
                .join(" | ");
            showNhtsaSummary(nhtsaLine);

            baseTitle = `${summary || clean} // Auction Scanner`;
            sharedTimer.refreshTitle();
            saveRecentVin(clean, [vehicleState.year, vehicleState.make, vehicleState.model].filter(Boolean).join(" "));
            trackTelemetryEvent({
                event_type: "vin_decode",
                target: "auction_scanner",
                label: summary,
                vin: clean,
                year: vehicleState.year,
                make: vehicleState.make,
                model: vehicleState.model,
            });
        } catch (err) {
            if (gen !== decodeGeneration || ctrl.signal.aborted) return;
            const errCode = err?.code || (err?.isMaintenance ? "maintenance" : "error");
            if (errCode === "maintenance") {
                showNhtsaSummary(
                    `NHTSA is undergoing scheduled maintenance — OEM window stickers and VIN links remain active. Enter Year/Make/Model below if needed.`
                );
                setActivePill("warn", `NHTSA MAINTENANCE // ${vehicleState.make || clean}`);
            } else if (errCode === "offline") {
                showNhtsaSummary(`Device offline — check connection or fill Year/Make/Model below.`);
                setActivePill("err", `OFFLINE // ${clean}`);
            } else if (errCode === "timeout") {
                showNhtsaSummary(`NHTSA timed out for ${clean} — retry or fill Year/Make/Model below.`);
                setActivePill("warn", `NHTSA TIMEOUT // ${vehicleState.make || clean}`);
            } else {
                showNhtsaSummary(`NHTSA decode error for ${clean} (${err?.message || "unavailable"}) — fill Year/Make/Model below if needed.`);
                setActivePill("warn", `${vehicleState.make || "VIN"} // ${clean}`);
            }
            saveRecentVin(clean, vehicleState.make);
        } finally {
            if (activeDecodeController === ctrl) activeDecodeController = null;
        }

        if (gen === decodeGeneration && clean === lastDecodedVin && !ranEarlyProbe) {
            runAvailabilityProbe(clean);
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
        const nextVal = extracted || fallback;
        vinInput.value = nextVal;
        lastDecodedVin = "";
        decodeAndVerifyVin(nextVal);
    });

    vinInput?.addEventListener("input", () => {
        const clean = vinInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17);
        if (vinInput.value !== clean) vinInput.value = clean;
        decodeAndVerifyVin(clean);
    });

    vinInput?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            lastDecodedVin = "";
            decodeAndVerifyVin(vinInput.value);
        }
    });

    btnDecodeVin?.addEventListener("click", () => {
        lastDecodedVin = "";
        decodeAndVerifyVin(vinInput?.value || "");
    });

    btnClearVin?.addEventListener("click", () => {
        abortActiveDecode();
        abortBackgroundVinRequests();
        lastDecodedVin = "";
        userEditedTrim = false;
        oemTrimDefinitive = false;
        if (vinInput) vinInput.value = "";
        Object.assign(vehicleState, {
            vin: "",
            year: "",
            make: "",
            model: "",
            trim: "",
            rawTrim: "",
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
        });
        syncInputsFromState();
        showNhtsaSummary("", false);
        baseTitle = "VIN Links // Auction Scanner";
        sharedTimer.refreshTitle();
        setActivePill("ok", "READY // SCAN OR ENTER VIN");
        resetVerifiedPanel("Scan or enter a 17-character VIN to auto-check OEM window stickers, cached PDFs, and verified trim.");
        vinInput?.focus();
    });

    document.getElementById("btnToggleFilters")?.addEventListener("click", () => {
        document.getElementById("searchFieldsBody")?.classList.toggle("is-hidden");
    });

    function reportScannerMetric(eventType, target, label = "", overrideVin = "") {
        const activeVin = overrideVin || getActiveVin() || "";
        trackTelemetryEvent({
            event_type: eventType,
            target: String(target || "").slice(0, 128),
            label: String(label || "").slice(0, 128),
            vin: activeVin,
            year: vehicleState.year || "",
            make: vehicleState.make || "",
            model: vehicleState.model || "",
            page: "scanner",
        });
    }

    document.getElementById("btnLaunchCarmax")?.addEventListener("click", () => {
        syncStateFromInputs();
        reportScannerMetric("app_tool", "tool:carmax_filter_btn", "CarMax Inventory (Filter Button)");
        const url = buildVehicleSearchUrl("carmax", vehicleState, getActiveVin(), getSelectedCarMaxOptions(document));
        window.open(url, "_blank", "noopener");
    });

    function closeServiceModal() {
        modalRequestId += 1;
        if (activeModalController) {
            activeModalController.abort();
            activeModalController = null;
        }
        serviceModal?.classList.remove("is-open");
    }

    function applyOemServiceTrim(serviceId, vin, data) {
        if (!data || !data.trim || getActiveVin() !== vin) return;
        const modelForTrim = data.model || (data.vehicle ? data.vehicle.replace(/^\d{4}\s+/, "") : vehicleState.model);
        const cleanTrim = extractDefinitiveTrim(data.trim, modelForTrim) || String(data.trim).trim();
        if (!cleanTrim) return;

        if (!vehicleState.year && data.year) vehicleState.year = String(data.year);
        if (!vehicleState.year && data.vehicle) {
            const ym = String(data.vehicle).match(/^(\d{4})\s+(.+)$/);
            if (ym) {
                vehicleState.year = ym[1];
                if (!vehicleState.model) vehicleState.model = ym[2];
            }
        }
        if (!vehicleState.make) {
            const fallbackMakes = {
                subaru: "SUBARU",
                acura: "ACURA",
                vw: "VOLKSWAGEN",
                kia: "KIA",
                nissan: "NISSAN",
                infiniti: "INFINITI",
                honda: "HONDA",
            };
            vehicleState.make = data.make || fallbackMakes[serviceId] || "";
        }
        if (!vehicleState.model && data.model) vehicleState.model = data.model;

        oemTrimDefinitive = true;
        vehicleState.rawTrim = String(data.trim);
        if (!userEditedTrim) {
            vehicleState.trim = cleanTrim;
        }
        syncInputsFromState();
        const displayTrim = vehicleState.trim || cleanTrim;
        const summary = `${vehicleState.year} ${vehicleState.make} ${vehicleState.model} • ${displayTrim}`.trim();
        setActivePill("ok", summary);
        saveRecentVin(vin, `${vehicleState.year} ${vehicleState.model} ${cleanTrim}`.trim());
        showVerifiedTrimBanner(cleanTrim, data.factory_spec || SERVICE_LABELS[serviceId] || "");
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
        const activeVin = getActiveVin();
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
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            "Querying Auction Browser server for clean-title dealer AutoTempest comps...";
        const targetDesc =
            [vehicleState.year, vehicleState.make, vehicleState.model, trim || vehicleState.trim]
                .filter(Boolean)
                .join(" ")
                .trim() || activeVin;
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
            renderServiceDetails("autotempest_retail", data);
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            if (err?.code === "pricing_pin_required" || err?.code === "pricing_pin_not_configured") {
                await ensurePricingPinUnlocked(
                    () =>
                        runAutotempestEstimate({
                            mileage,
                            trim,
                            drivetrain,
                            cabType,
                            cabKeyword,
                            engineId,
                            engine,
                            cylinders,
                            fuelType,
                            displacementL,
                            force,
                        }),
                    { initialError: err.message },
                );
                return;
            }
            const errNode = document.createElement("div");
            errNode.className = "text-muted-hud";
            errNode.textContent = err?.message || "AutoTempest retail lookup unavailable.";
            openServiceModal("AutoTempest Retail Unavailable", errNode);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    async function runWholesaleEstimate(formVals) {
        if (!(await ensurePricingPinUnlocked(() => runWholesaleEstimate(formVals)))) return;
        syncStateFromInputs();
        const activeVin = getActiveVin();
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
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            "Calculating wholesale market value from Auction Browser warehouse...";
        const targetDesc =
            [vehicleState.year, vehicleState.make, vehicleState.model, effTrim]
                .filter(Boolean)
                .join(" ")
                .trim() || activeVin;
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
            renderServiceDetails("wholesale_value", data);
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            if (err?.code === "pricing_pin_required" || err?.code === "pricing_pin_not_configured") {
                await ensurePricingPinUnlocked(() => runWholesaleEstimate(formVals), { initialError: err.message });
                return;
            }
            const errNode = document.createElement("div");
            errNode.className = "text-muted-hud";
            errNode.textContent = err?.message || "Wholesale market lookup unavailable.";
            openServiceModal("Wholesale Market Value Unavailable", errNode);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    async function handleServiceClick(serviceId, { refresh = false } = {}) {
        if (serviceId === "autotempest_retail") {
            syncStateFromInputs();
            const activeVin = getActiveVin();
            const hasYmm = Boolean(vehicleState.year && (vehicleState.make || vehicleState.model));
            if (!activeVin && !hasYmm) {
                showToast("Scan/enter a 17-character VIN or fill Year, Make, and Model first.");
                vinInput?.focus();
                return;
            }
            if (!(await ensurePricingPinUnlocked(() => handleServiceClick(serviceId, { refresh })))) return;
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
                    trackTelemetryEvent({
                        event_type: "search_site",
                        target: "autotempest_retail",
                        label: `AutoTempest Retail (${mileage.toLocaleString()} mi)`,
                        vin: activeVin,
                        year: vehicleState.year,
                        make: vehicleState.make,
                        model: vehicleState.model,
                    });
                    window.open(url, "_blank", "noopener");
                    closeServiceModal();
                },
                onFetchEstimate: (vals) =>
                    runAutotempestEstimate({ ...vals, force: refresh }),
            });
            openServiceModal(`AutoTempest Retail Pricing — ${targetDesc}`, promptFrag);
            return;
        }
        if (serviceId === "wholesale_value") {
            syncStateFromInputs();
            const activeVin = getActiveVin();
            const hasYmm = Boolean(vehicleState.year && (vehicleState.make || vehicleState.model));
            if (!activeVin && !hasYmm) {
                showToast("Scan/enter a 17-character VIN or fill Year, Make, and Model first.");
                vinInput?.focus();
                return;
            }
            if (!(await ensurePricingPinUnlocked(() => handleServiceClick(serviceId, { refresh })))) return;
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

        if (serviceId === "vinwiz") {
            if (!ensureUnlockedOrPrompt(() => handleServiceClick(serviceId))) return;
            let rawInput = (vinInput?.value || vehicleState.vin || "").trim();
            if (stripClassicVinFillers(rawInput).vin.length < 5) {
                const entered = prompt("Enter a 1960–1980 classic VIN (4+ leading/trailing filler X's are stripped automatically):");
                if (!entered) return;
                rawInput = entered.trim();
            }
            const strippedInfo = stripClassicVinFillers(rawInput);
            if (strippedInfo.vin.length < 5) {
                showToast("Classic VIN must be at least 5 alphanumeric characters.");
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
                    const label = [data.year, data.make, data.model, data.engine].filter(Boolean).join(" ");
                    if (label) setActivePill("ok", `CLASSIC // ${label}`);
                }
                renderServiceDetails("vinwiz", data);
            } catch (err) {
                if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
                const errNode = document.createElement("div");
                errNode.className = "text-muted-hud";
                errNode.textContent = err?.message || "Classic VIN lookup unavailable.";
                openServiceModal("Lookup Unavailable", errNode);
            } finally {
                if (activeModalController === ctrl) activeModalController = null;
            }
            return;
        }

        const vin = requireVinOrToast();
        if (!vin) return;
        if (!ensureUnlockedOrPrompt(() => handleServiceClick(serviceId, { refresh }))) return;

        if (serviceId === "hyundai") {
            const decodedModel = (vehicleState.model || document.getElementById("fModel")?.value || "").trim();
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
            return;
        }

        if (serviceId === "invoice") {
            openPdfWrapper({
                kind: "service",
                id: "invoice",
                vin,
                title: "Invoice Guide PDF",
                year: vehicleState.year,
                make: vehicleState.make,
                model: vehicleState.model,
            });
            return;
        }

        const cacheKey = `${serviceId}:${vin}`;
        const cached = !refresh ? verifiedServiceCache.get(cacheKey) : null;
        if (cached) {
            applyOemServiceTrim(serviceId, vin, cached);
            renderServiceDetails(serviceId, cached);
            return;
        }

        if (activeModalController) activeModalController.abort();
        const ctrl = new AbortController();
        activeModalController = ctrl;
        const reqId = ++modalRequestId;
        const loading = document.createElement("div");
        loading.className = "text-muted-hud";
        loading.textContent =
            serviceId === "stored_cr"
                ? "Checking archived Manheim CR order registry..."
                : serviceId === "dealer_listing"
                  ? (refresh
                      ? "Refreshing live retail listings (Auto.dev, Visor.VIN & CarMax)..."
                      : "Checking active retail listings (Auto.dev, Visor.VIN & CarMax)...")
                  : "Fetching official OEM specs (1–3s)...";
        openServiceModal(`Looking up ${SERVICE_LABELS[serviceId] || serviceId}...`, loading);
        try {
            let data;
            if (serviceId === "stored_cr") {
                data = await fetchStoredCrLookup(vin, fetchApiJson, { signal: ctrl.signal });
                trackTelemetryEvent({
                    event_type: "service",
                    target: "stored_cr",
                    label: data?.found ? "Stored Order # CR (Found)" : "Stored Order # CR (Miss)",
                    vin,
                    year: vehicleState.year,
                    make: vehicleState.make,
                    model: vehicleState.model,
                });
            } else {
                const suffix = serviceId === "dealer_listing" && refresh ? "?refresh=1" : "";
                data = await fetchApiJson(
                    `/api/v1/${encodeURIComponent(serviceId)}/${encodeURIComponent(vin)}${suffix}`,
                    75000,
                    { signal: ctrl.signal },
                );
            }
            if (reqId !== modalRequestId || ctrl.signal.aborted) return;
            verifiedServiceCache.set(cacheKey, data);
            if (serviceId !== "stored_cr") {
                applyOemServiceTrim(serviceId, vin, data);
            }
            renderServiceDetails(serviceId, data);
        } catch (err) {
            if (reqId !== modalRequestId || ctrl.signal.aborted || err?.name === "AbortError") return;
            const errNode = document.createElement("div");
            errNode.className = "text-muted-hud";
            errNode.textContent = err?.message || "Lookup unavailable.";
            openServiceModal("Lookup Unavailable", errNode);
        } finally {
            if (activeModalController === ctrl) activeModalController = null;
        }
    }

    function handleActionClick(actionId, requireVin, isPdf, docTitle) {
        if (!ensureUnlockedOrPrompt(() => handleActionClick(actionId, requireVin, isPdf, docTitle))) return;
        let vin = "";
        if (requireVin) {
            vin = requireVinOrToast();
            if (!vin) return;
        } else {
            vin = getActiveVin();
        }
        syncStateFromInputs();

        if (isPdf) {
            let fcaSrv = "";
            if (["chrysler_sticker", "chrysler_build_sheet", "jeep_build_sheet", "dodge_build_sheet"].includes(actionId)) {
                let savedSrv = "auto";
                try {
                    savedSrv = localStorage.getItem("linksai_fca_server") || "auto";
                } catch {
                    savedSrv = "auto";
                }
                fcaSrv = savedSrv === "alfa" && actionId !== "chrysler_sticker" ? "auto" : savedSrv;
            }
            openPdfWrapper({
                kind: "action",
                id: actionId,
                vin,
                year: vehicleState.year,
                make: vehicleState.make,
                model: vehicleState.model,
                trim: vehicleState.trim,
                server: fcaSrv,
                title: docTitle || actionId.replace(/_/g, " ").toUpperCase(),
            });
            return;
        }

        openActionRedirect(
            actionId,
            {
                vin,
                year: vehicleState.year,
                make: vehicleState.make,
                model: vehicleState.model,
                trim: vehicleState.trim,
            },
            {
                onError: (err) => showToast(err?.message || "Action unavailable right now.", 3800),
            },
        );
    }

    document.addEventListener("click", (e) => {
        const recall = e.target.closest("[data-recall-vin]");
        if (recall) {
            e.preventDefault();
            lastDecodedVin = "";
            decodeAndVerifyVin(recall.getAttribute("data-recall-vin"));
            return;
        }

        const manheimBtn = e.target.closest("[data-manheim-mode]");
        if (manheimBtn) {
            e.preventDefault();
            const mode = manheimBtn.getAttribute("data-manheim-mode");
            const vin = requireVinOrToast();
            if (!vin) return;
            copyTextQuietly(vin);
            const url = buildManheimDirectUrl(mode, vin);
            window.open(url, "_blank", "noopener");
            trackTelemetryEvent({ event_type: "external_link", target: `manheim_${mode}`, label: `Manheim ${mode}`, vin });
            return;
        }

        const copyTarget = e.target.closest("[data-copy-vin='true']");
        const vaultEl = e.target.closest("[data-vault-doc]");
        if (vaultEl) {
            e.preventDefault();
            if (!ensureUnlockedOrPrompt(() => vaultEl.click())) return;
            const docId = vaultEl.getAttribute("data-vault-doc");
            const vin = getActiveVin();
            if (docId) {
                const docTitle = vaultEl.getAttribute("data-doc-title") || "Cached Window Sticker";
                reportScannerMetric("app_tool", "vault:cached_pdf", docTitle, vin);
                openPdfWrapper({
                    vault_doc: docId,
                    vin,
                    year: vehicleState.year,
                    make: vehicleState.make,
                    model: vehicleState.model,
                    title: docTitle,
                });
            }
            return;
        }

        const serviceEl = e.target.closest("[data-service]");
        if (serviceEl) {
            e.preventDefault();
            handleServiceClick(serviceEl.getAttribute("data-service"));
            return;
        }

        const actionEl = e.target.closest("[data-action]");
        if (actionEl) {
            e.preventDefault();
            if (copyTarget) {
                const v = getActiveVin();
                if (v) {
                    copyTextQuietly(v);
                    showToast(`Copied ${v} to clipboard`);
                }
            }
            handleActionClick(
                actionEl.getAttribute("data-action"),
                actionEl.getAttribute("data-no-vin") !== "true",
                actionEl.getAttribute("data-pdf") === "true",
                actionEl.getAttribute("data-doc-title") || "",
            );
            return;
        }

        const siteEl = e.target.closest("[data-search-site]");
        if (siteEl) {
            e.preventDefault();
            syncStateFromInputs();
            const site = siteEl.getAttribute("data-search-site");
            const canonicalId = siteEl.getAttribute("data-track-id") || site;
            const siteLabel =
                siteEl.querySelector("span")?.textContent?.trim() ||
                siteEl.textContent?.trim() ||
                site;
            reportScannerMetric("search_site", canonicalId, siteLabel);
            const url = buildVehicleSearchUrl(site, vehicleState, getActiveVin(), getSelectedCarMaxOptions(document));
            window.open(url, "_blank", "noopener");
            return;
        }

        const carryAppEl = e.target.closest("[data-carry-app]");
        if (carryAppEl) {
            syncStateFromInputs();
            const baseApp = carryAppEl.getAttribute("data-carry-app") || "";
            const appTrackId = carryAppEl.getAttribute("data-track-id") || "app:main_page";
            reportScannerMetric("app_tool", appTrackId, carryAppEl.textContent?.trim() || baseApp);
            const carryVin = (vinInput?.value || vehicleState.vin || "")
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "");
            carryAppEl.setAttribute(
                "href",
                buildCarryOverAppUrl(baseApp, vehicleState, carryVin),
            );
            return;
        }

        const extEl = e.target.closest("a[href^='http']");
        if (extEl) {
            if (copyTarget) {
                const v = getActiveVin();
                if (v) {
                    copyTextQuietly(v);
                    showToast(`Copied ${v} to clipboard`);
                }
            }
            const linkLabel =
                extEl.querySelector("span")?.textContent?.trim() ||
                extEl.textContent?.trim() ||
                extEl.href;
            const explicitTrackId = extEl.getAttribute("data-track-id") || "";
            const explicitType = extEl.getAttribute("data-track-type") || "external_link";
            let hostTarget = explicitTrackId;
            if (!hostTarget) {
                hostTarget = extEl.href;
                try {
                    const u = new URL(extEl.href);
                    hostTarget = `${u.hostname.replace(/^www\./, "")}${u.pathname === "/" ? "" : u.pathname}`.slice(0, 128);
                } catch {
                    // Fallback to raw href
                }
            }
            reportScannerMetric(explicitType, hostTarget, linkLabel);
            return;
        }

        if (copyTarget) {
            const v = getActiveVin();
            if (v) {
                copyTextQuietly(v);
                showToast(`Copied ${v} to clipboard`);
            }
        }
    });

    document.getElementById("btnCloseServiceModal")?.addEventListener("click", closeServiceModal);
    serviceModal?.addEventListener("click", (e) => {
        if (e.target === serviceModal) closeServiceModal();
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
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeServiceModal();
            pendingAuthRetry = null;
            authModal?.classList.remove("is-open");
        }
    });
    btnAuthLock?.addEventListener("click", () => {
        if (isAuthenticated && getAuthToken()) {
            clearAuthToken();
            isAuthenticated = false;
            syncAuthUi();
            resetVerifiedPanel("Unlock session above to auto-verify OEM stickers & trim lookups.");
            setProbeBadge("LOCKED", "hud-badge-warn");
            showToast("Session locked.");
        } else {
            ensureUnlockedOrPrompt(null);
        }
    });
    window.addEventListener("storage", (e) => {
        if (e.key === "linksai_auth_token") {
            isAuthenticated = !authRequired || Boolean(getAuthToken());
            syncAuthUi();
            const activeVin = getActiveVin();
            if (!isAuthenticated) {
                resetVerifiedPanel("Unlock session above to auto-verify OEM stickers & trim lookups.");
                setProbeBadge("LOCKED", "hud-badge-warn");
            } else if (activeVin) {
                runAvailabilityProbe(activeVin);
            }
        }
    });
    authForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = authPasscodeInput?.value.trim() || "";
        if (!code) return;
        const submitBtn = document.getElementById("btnSubmitAuth");
        if (submitBtn) submitBtn.disabled = true;
        try {
            await loginWithPasscode(code);
            isAuthenticated = true;
            authModal?.classList.remove("is-open");
            syncAuthUi();
            const retry = pendingAuthRetry;
            pendingAuthRetry = null;
            if (typeof retry === "function") retry();
            const activeVin = getActiveVin();
            if (activeVin && (!retry || probeStatusBadge?.textContent === "LOCKED" || probeStatusBadge?.textContent === "ENTER VIN")) {
                runAvailabilityProbe(activeVin);
            }
        } catch (err) {
            if (authStatusMsg) {
                authStatusMsg.textContent = err?.message || "Invalid passcode.";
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
        resetVerifiedPanel("Unlock session above to auto-verify OEM stickers & trim lookups.");
        setProbeBadge("LOCKED", "hud-badge-warn");
        openAuthModal(e.detail || "Session expired — enter passcode to continue.", true);
    });

    // Bind Camera VIN Scanner immediately (never wait on network /health or links.json)
    document.getElementById("btnScanVin")?.addEventListener("click", () => {
        reportScannerMetric("app_tool", "tool:vin_scanner_open", "Scan VIN Open");
    });
    initVinScanner({
        onVinDetected: (scannedVin, sourceLabel) => {
            chime.unlock();
            chime.play();
            reportScannerMetric("app_tool", "tool:vin_scanner_match", `Scan VIN (${sourceLabel || "Camera"})`, scannedVin);
            lastDecodedVin = "";
            decodeAndVerifyVin(scannedVin);
            showToast(`Scanned VIN: ${scannedVin}`);
        },
        onLog: () => {},
    });

    populateLotVisionDropdown();
    renderRecentVins();
    updateSearchLinks();

    // Load links.json asynchronously without blocking ?vin= deep-links, auth status, or PWA install listeners
    (async () => {
        try {
            const resp = await fetch(LINKS_DATA_URL);
            if (!resp.ok) return;
            const cfg = await resp.json();
            const bbSec = (cfg.sidebarRight || []).find((s) => s.id === "blackbook_div");
            const invSec = (cfg.sidebarLeft || []).find((s) => s.id === "inventory_div");
            const aucSec = (cfg.sidebarRight || []).find((s) => s.id === "auction_div");

            renderLinkList(blackBookList, bbSec?.links || []);
            const filteredInv = (invSec?.links || []).filter(
                (lnk) => !EXCLUDED_INVENTORY_LABELS.has(String(lnk.label || "").trim().toLowerCase()),
            );
            renderLinkList(generalInventoryList, filteredInv);

            const lotLinks = (aucSec?.links || []).filter((lnk) => /lotvision\.cognosos\.net/i.test(lnk.href || ""));
            if (lotLinks.length) {
                lotLinks.forEach((lnk) => {
                    const slug = ((lnk.href || "").replace(/\/+$/, "").split("/").pop() || lnk.label).toLowerCase();
                    const existing = lotVisionOptions.find((o) => o.id === slug);
                    if (existing) {
                        existing.url = lnk.href;
                    } else {
                        lotVisionOptions.push({ id: slug, label: lnk.label, url: lnk.href, manheimId: "" });
                    }
                });
                populateLotVisionDropdown();
            }
            updateSearchLinks();
        } catch {
            // Keep defaults
        }
    })();

    // Optional local Auction Bridge probe (127.0.0.1:8787) — auto-fills active Manheim Sale IDs on desktop workstations
    (async () => {
        const isTouchHttpsDevice =
            window.location.protocol === "https:" &&
            (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ||
                Boolean(window.matchMedia?.("(pointer: coarse)")?.matches));
        let forceLocalBridge = false;
        try {
            forceLocalBridge = localStorage.getItem("linksai_enable_local_bridge") === "1";
        } catch {
            // Ignore storage errors
        }
        if (isTouchHttpsDevice && !forceLocalBridge) return;

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 800);
        try {
            const resp = await fetch("http://127.0.0.1:8787/api/v1/sales/active", { signal: ctrl.signal, mode: "cors" });
            if (!resp.ok) return;
            const payload = await resp.json();
            const mapBySim = {};
            const liveSession = payload?.liveSession || payload?.activeSession || {};
            if (liveSession.auctionCode && liveSession.simulcastSaleId) {
                mapBySim[String(liveSession.auctionCode).toUpperCase()] = String(liveSession.simulcastSaleId).replace(/[^0-9]/g, "");
            }
            const latestMap = payload?.latestSaleByAuctionCode || {};
            Object.entries(latestMap).forEach(([k, entry]) => {
                const code = String(entry?.auctionCode || k || "").toUpperCase();
                const sid = String(entry?.simulcastSaleId || "").replace(/[^0-9]/g, "");
                if (code && sid && !mapBySim[code]) mapBySim[code] = sid;
            });
            (payload?.recentSales || payload?.knownSales || []).forEach((s) => {
                const code = String(s?.auctionCode || "").toUpperCase();
                const sid = String(s?.simulcastSaleId || s?.saleId || "").replace(/[^0-9]/g, "");
                if (code && sid && !mapBySim[code]) mapBySim[code] = sid;
            });
            let updated = false;
            lotVisionOptions.forEach((site) => {
                const sid = site.simCode ? mapBySim[site.simCode.toUpperCase()] : "";
                if (sid) {
                    saveSaleIdForSite(site.id, sid);
                    updated = true;
                }
            });
            const candidateDate = String(liveSession.auctionDate || liveSession.saleDate || "");
            if (manheimSaleDateInput && !manheimSaleDateInput.value && /^\d{4}-\d{2}-\d{2}$/.test(candidateDate)) {
                manheimSaleDateInput.value = candidateDate;
            }
            if (updated) syncLotVisionButtonState();
        } catch {
            // Silent when not on local Auction Controller workstation
        } finally {
            clearTimeout(timer);
        }
    })();

    // Check backend health & auth status asynchronously (non-blocking)
    refreshAuthStatus();

    // Standalone Mobile PWA Install Prompt (separate from main app via auction-scanner.webmanifest)
    let deferredInstallPrompt = null;
    const isStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
    const isIos =
        (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos && !isStandalone && btnInstallApp) {
        btnInstallApp.classList.remove("is-hidden");
    }
    window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (!isStandalone && btnInstallApp) btnInstallApp.classList.remove("is-hidden");
    });
    window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        btnInstallApp?.classList.add("is-hidden");
    });
    btnInstallApp?.addEventListener("click", async () => {
        if (deferredInstallPrompt) {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            if (choice?.outcome === "accepted") {
                btnInstallApp.classList.add("is-hidden");
            }
        } else if (isIos) {
            showToast("In Safari: tap Share -> Add to Home Screen to install Auction Scan.", 4500);
        }
    });

    if ("serviceWorker" in navigator) {
        navigator.serviceWorker
            .register("./sw.js", { scope: "./", updateViaCache: "none" })
            .then((reg) => reg.update().catch(() => {}))
            .catch(() => {});
    }

    // Auto-load ?vin= (plus carried-over ?year=&make=&model=&trim=&cyl=) if passed in query string
    const initSearchParams = new URLSearchParams(window.location.search);
    const initVin = (initSearchParams.get("vin") || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 17);
    const initYear = (initSearchParams.get("year") || "").trim();
    const initMake = (initSearchParams.get("make") || "").trim().toUpperCase();
    const initModel = (initSearchParams.get("model") || "").trim();
    const initTrim = (initSearchParams.get("trim") || "").trim();
    const initCyl = (initSearchParams.get("cyl") || "").trim();
    if (initVin) {
        decodeAndVerifyVin(initVin);
    }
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

    window.addEventListener("pagehide", (e) => {
        if (!e.persisted) sharedTimer.destroy();
    });
});
}
