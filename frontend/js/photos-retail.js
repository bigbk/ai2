import { trackTelemetryEvent } from "./api.js?v=101";

const MAX_UV_IMAGES = 40;
const MAX_REGULAR_IMAGES = 50;
const MAX_THUMBNAILS_DISPLAY = 8;
const IMAGES_TO_PRELOAD = 4;
const MAX_INITIAL_PROBE_STEPS = 3;

const CARMAX_BASE_IMAGE_URL = "https://img2.carmax.com/assets/";

function makeHudPlaceholderSvg(text, width = 800, height = 600, bg = "#0B1523", fg = "#7FA3B8", fontSize = 24) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" font-family="monospace, sans-serif" font-size="${fontSize}">${text}</text></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const PLACEHOLDER_MAIN_IMAGE = makeHudPlaceholderSvg("Image Not Available");
const PLACEHOLDER_THUMBNAIL = makeHudPlaceholderSvg("N/A", 160, 120, "#122134", "#7FA3B8", 18);
const INITIAL_PLACEHOLDER_IMAGE = makeHudPlaceholderSvg("Enter 8-Digit Stock #");

let currentUVIndex = 1;
let currentRegularIndex = 10;
let currentStockNumber = "";
const streamGeneration = { uv: 0, regular: 0 };

function createSafeModalController(modalEl) {
    if (!modalEl) return { show() {}, hide() {} };
    if (window.bootstrap?.Modal) {
        return new window.bootstrap.Modal(modalEl);
    }
    const hide = () => {
        modalEl.classList.remove("show");
        modalEl.style.display = "none";
        modalEl.setAttribute("aria-hidden", "true");
    };
    const show = () => {
        modalEl.classList.add("show");
        modalEl.style.display = "block";
        modalEl.style.backgroundColor = "rgba(7, 14, 24, 0.86)";
        modalEl.removeAttribute("aria-hidden");
    };
    modalEl.querySelectorAll("[data-bs-dismiss='modal']").forEach((btn) => btn.addEventListener("click", hide));
    modalEl.addEventListener("click", (e) => {
        if (e.target === modalEl) hide();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && modalEl.classList.contains("show")) hide();
    });
    return { show, hide };
}

const imageProbeMemo = new Map();
let memoStockNumber = "";

function loadImage(imageUrl) {
    if (currentStockNumber && currentStockNumber !== memoStockNumber) {
        imageProbeMemo.clear();
        memoStockNumber = currentStockNumber;
    }
    if (imageProbeMemo.has(imageUrl)) {
        return imageProbeMemo.get(imageUrl);
    }
    const probePromise = new Promise((resolve, reject) => {
        const img = new Image();
        let handled = false;
        const cleanup = () => {
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
        };
        const timer = setTimeout(() => {
            if (!handled) {
                handled = true;
                cleanup();
                imageProbeMemo.delete(imageUrl);
                reject(new Error("Image load timed out."));
            }
        }, 6500);

        img.onload = function () {
            if (handled) return;
            handled = true;
            cleanup();
            if (this.naturalWidth <= 11 && this.naturalHeight <= 11) {
                reject(new Error("Placeholder image."));
            } else {
                resolve(imageUrl);
            }
        };
        img.onerror = function () {
            if (handled) return;
            handled = true;
            cleanup();
            reject(new Error("Image failed to load."));
        };
        img.src = imageUrl;
    });
    if (imageProbeMemo.size > 160) {
        imageProbeMemo.clear();
    }
    imageProbeMemo.set(imageUrl, probePromise);
    return probePromise;
}

function preloadImages(stockNumber, imageType, startIndex, endIndex, prefix) {
    if (!stockNumber) return;
    const min = imageType === "uv" ? 1 : 10;
    const max = imageType === "uv" ? MAX_UV_IMAGES : MAX_REGULAR_IMAGES;
    const lo = Math.max(min, startIndex);
    const hi = Math.min(max, endIndex);
    for (let idx = lo; idx <= hi; idx++) {
        const url = `${CARMAX_BASE_IMAGE_URL}${stockNumber}/image/${prefix}${idx}.jpg`;
        loadImage(url).catch(() => {});
    }
}

function setInstruction(text, visible = true) {
    const el = document.getElementById("instructions");
    if (!el) return;
    el.textContent = text;
    el.style.display = visible ? "block" : "none";
}

function updateThumbnails(imageTypeToUpdate = null) {
    const expectedStock = currentStockNumber;
    const updateSection = (containerId, currentIdx, maxIdx, typePrefix, minIdx) => {
        const gallery = document.getElementById(containerId);
        if (!gallery) return;
        gallery.replaceChildren();

        let startIndex = Math.max(minIdx, currentIdx - Math.floor(MAX_THUMBNAILS_DISPLAY / 2));
        startIndex = Math.min(startIndex, maxIdx - MAX_THUMBNAILS_DISPLAY + 1);
        startIndex = Math.max(minIdx, startIndex);

        for (let i = 0; i < MAX_THUMBNAILS_DISPLAY; i++) {
            const imgIndex = startIndex + i;
            const col = document.createElement("div");
            col.className = "col-3 col-sm-3 col-md-3 col-thumbnails mb-2";
            const wrapper = document.createElement("div");
            wrapper.className = "thumbnail-wrapper";
            const img = document.createElement("img");
            img.className = "img-fluid rounded thumbnail-img no-image-available";
            img.src = PLACEHOLDER_THUMBNAIL;
            img.alt = `Thumbnail ${typePrefix} ${imgIndex}`;
            img.dataset.imageType = typePrefix === "UV" ? "uv" : "regular";
            img.dataset.imageIndex = String(imgIndex);
            if (expectedStock && imgIndex === currentIdx) {
                img.classList.add("active-thumbnail");
            }
            wrapper.appendChild(img);
            col.appendChild(wrapper);
            gallery.appendChild(col);

            if (expectedStock) {
                const thumbUrl = `${CARMAX_BASE_IMAGE_URL}${expectedStock}/image/${typePrefix}${imgIndex}.jpg`;
                loadImage(thumbUrl)
                    .then(() => {
                        if (currentStockNumber !== expectedStock) return;
                        img.src = thumbUrl;
                        img.classList.remove("no-image-available");
                        img.style.cursor = "pointer";
                    })
                    .catch(() => {
                        if (currentStockNumber !== expectedStock) return;
                        img.src = PLACEHOLDER_THUMBNAIL;
                        img.classList.add("no-image-available");
                        img.style.cursor = "not-allowed";
                    });
            }
        }
    };

    if (!imageTypeToUpdate || imageTypeToUpdate === "uv") {
        updateSection("uvThumbnails", currentUVIndex, MAX_UV_IMAGES, "UV", 1);
    }
    if (!imageTypeToUpdate || imageTypeToUpdate === "regular") {
        updateSection("regularThumbnails", currentRegularIndex, MAX_REGULAR_IMAGES, "", 10);
    }
}

async function displayImage(imageType, requestedIndex, { allowInitialProbe = false, probeStep = 0 } = {}) {
    const isUv = imageType === "uv";
    const key = isUv ? "uv" : "regular";
    const gen = ++streamGeneration[key];
    const stockNumber = currentStockNumber;
    if (!stockNumber) return;

    const mainEl = document.getElementById(isUv ? "dispframeUV" : "dispframeRegular");
    const zoomEl = document.getElementById("zoomImage");
    const minImages = isUv ? 1 : 10;
    const maxImages = isUv ? MAX_UV_IMAGES : MAX_REGULAR_IMAGES;
    const prefix = isUv ? "UV" : "";

    const clampedIdx = Math.max(minImages, Math.min(requestedIndex, maxImages));
    if (isUv) currentUVIndex = clampedIdx;
    else currentRegularIndex = clampedIdx;

    const imageUrl = `${CARMAX_BASE_IMAGE_URL}${stockNumber}/image/${prefix}${clampedIdx}.jpg`;
    if (mainEl) mainEl.style.opacity = "0.55";
    setInstruction("Loading photos...", true);

    try {
        await loadImage(imageUrl);
        if (gen !== streamGeneration[key] || stockNumber !== currentStockNumber) return;
        if (mainEl) {
            mainEl.src = imageUrl;
            mainEl.style.opacity = "1";
            mainEl.classList.remove("no-image-available");
        }
        if (zoomEl) {
            const zoomModalOpen = document.getElementById("zoomModal")?.classList.contains("show");
            if (!zoomModalOpen) {
                zoomEl.src = imageUrl;
                zoomEl.classList.remove("no-image-available");
            }
        }
        setInstruction("", false);
        preloadImages(stockNumber, imageType, clampedIdx - IMAGES_TO_PRELOAD, clampedIdx + IMAGES_TO_PRELOAD, prefix);
        updateThumbnails(imageType);
    } catch {
        if (gen !== streamGeneration[key] || stockNumber !== currentStockNumber) return;
        if (allowInitialProbe && probeStep < MAX_INITIAL_PROBE_STEPS && clampedIdx < maxImages) {
            await displayImage(imageType, clampedIdx + 1, {
                allowInitialProbe: true,
                probeStep: probeStep + 1,
            });
            return;
        }
        if (mainEl) {
            mainEl.src = PLACEHOLDER_MAIN_IMAGE;
            mainEl.style.opacity = "1";
            mainEl.classList.add("no-image-available");
        }
        setInstruction(`Photo ${prefix}${clampedIdx} unavailable for Stock #${stockNumber}.`, true);
        updateThumbnails(imageType);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    const isCoarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches === true;
    const enableMotion = !prefersReducedMotion && !isCoarsePointer;
    if (typeof window.particlesJS === "function") {
        try {
            window.particlesJS("particles-js", {
                particles: {
                    number: { value: isCoarsePointer ? 24 : 55, density: { enable: true, value_area: 850 } },
                    color: { value: "#3CE8FF" },
                    opacity: { value: 0.4, random: false },
                    size: { value: 3, random: true },
                    line_linked: { enable: true, distance: 150, color: "#2A8C9E", opacity: 0.35, width: 1 },
                    move: { enable: enableMotion, speed: 3, out_mode: "out" },
                },
                interactivity: {
                    detect_on: "window",
                    events: {
                        onhover: { enable: enableMotion, mode: "grab" },
                        onclick: { enable: false, mode: "push" },
                        resize: true,
                    },
                    modes: { grab: { distance: 140, line_linked: { opacity: 0.8 } }, push: { particles_nb: 3 } },
                },
                retina_detect: true,
            });
        } catch (particlesErr) {
            console.warn("Particle background disabled:", particlesErr);
        }
    }
    document.addEventListener("visibilitychange", () => {
        const inst = window.pJSDom?.[0]?.pJS;
        if (document.hidden) inst?.fn?.pause?.();
        else inst?.fn?.resume?.();
    });

    const mainUv = document.getElementById("dispframeUV");
    const mainReg = document.getElementById("dispframeRegular");
    const zoomImg = document.getElementById("zoomImage");
    const zoomModal = createSafeModalController(document.getElementById("zoomModal"));

    [mainUv, mainReg, zoomImg].forEach((el) => {
        if (!el) return;
        el.src = INITIAL_PLACEHOLDER_IMAGE;
        el.style.opacity = "1";
        el.classList.add("no-image-available");
    });
    updateThumbnails();

    async function handleSearch() {
        const vinBar = document.getElementById("VINbar");
        const rawVal = (vinBar?.value || "").trim();
        const urlStockMatch = rawVal.match(/\b(\d{8})\b/);
        const val = /^\d{8}$/.test(rawVal) ? rawVal : (urlStockMatch ? urlStockMatch[1] : rawVal);
        if (vinBar && val !== rawVal && /^\d{8}$/.test(val)) {
            vinBar.value = val;
        }
        if (/^\d{8}$/.test(val)) {
            currentStockNumber = val;
            currentUVIndex = 1;
            currentRegularIndex = 10;
            trackTelemetryEvent({
                event_type: "app_tool",
                target: "photo_lookup:retail",
                label: `Retail Photos #${val}`,
                page: "photos_retail",
            });
            setInstruction("Loading UV + Regular photo streams...", true);
            await Promise.all([
                displayImage("uv", currentUVIndex, { allowInitialProbe: true }),
                displayImage("regular", currentRegularIndex, { allowInitialProbe: true }),
            ]);
        } else {
            currentStockNumber = "";
            streamGeneration.uv += 1;
            streamGeneration.regular += 1;
            setInstruction("Please enter a valid 8-digit Stock #.", true);
            [mainUv, mainReg, zoomImg].forEach((el) => {
                if (!el) return;
                el.src = INITIAL_PLACEHOLDER_IMAGE;
                el.style.opacity = "1";
                el.classList.add("no-image-available");
            });
            updateThumbnails();
        }
    }

    document.getElementById("btn_submit")?.addEventListener("click", handleSearch);
    document.getElementById("VINbar")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            handleSearch();
        }
    });

    const initStock = new URLSearchParams(window.location.search).get("stock");
    if (initStock && /^\d{8}$/.test(initStock.trim())) {
        const vinBar = document.getElementById("VINbar");
        if (vinBar) {
            vinBar.value = initStock.trim();
            handleSearch();
        }
    }

    document.addEventListener("click", (e) => {
        const nav = e.target.closest("[data-nav]");
        if (nav) {
            e.preventDefault();
            if (!currentStockNumber) {
                setInstruction("Enter an 8-digit Stock # above to load photos.", true);
                return;
            }
            const type = nav.dataset.type;
            const dir = nav.dataset.nav;
            if (type === "uv") {
                const next = dir === "next" ? currentUVIndex + 1 : currentUVIndex - 1;
                if (next >= 1 && next <= MAX_UV_IMAGES) displayImage("uv", next);
            } else {
                const next = dir === "next" ? currentRegularIndex + 1 : currentRegularIndex - 1;
                if (next >= 10 && next <= MAX_REGULAR_IMAGES) displayImage("regular", next);
            }
            return;
        }

        const thumb = e.target.closest(".thumbnail-img");
        if (thumb && !thumb.classList.contains("no-image-available") && currentStockNumber) {
            displayImage(thumb.dataset.imageType, parseInt(thumb.dataset.imageIndex, 10));
            return;
        }

        const main = e.target.closest("[data-zoom-type]");
        if (main && currentStockNumber && !main.classList.contains("no-image-available") && !main.src.startsWith("data:image/svg+xml")) {
            zoomImg.src = main.src;
            zoomImg.classList.remove("no-image-available", "zoomed");
            zoomModal.show();
        }
    });

    zoomImg?.addEventListener("click", () => zoomImg.classList.toggle("zoomed"));
});
