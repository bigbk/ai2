import { trackTelemetryEvent } from "./api.js?v=103";

const MAX_IMAGE_INDEX = 40;
const MAX_THUMBNAILS = 8;
const CARMAX_ASSETS_BASE_URL = "https://img2.carmax.com/assets/";
const CARMAX_LEGACY_BASE_URL = "https://img2.carmax.com/img/vehicles/";

function makeHudPlaceholderSvg(text, width = 800, height = 600, bg = "#0B1523", fg = "#7FA3B8", fontSize = 24) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" font-family="monospace, sans-serif" font-size="${fontSize}">${text}</text></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const PLACEHOLDER_MAIN_IMAGE = makeHudPlaceholderSvg("Image Not Available");
const PLACEHOLDER_THUMBNAIL = makeHudPlaceholderSvg("N/A", 160, 120, "#122134", "#7FA3B8", 18);
const INITIAL_PLACEHOLDER_IMAGE = makeHudPlaceholderSvg("Enter 8-Digit Stock #");

let currentImageIndex = 1;
let currentStockNumber = "";
let loadGeneration = 0;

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

export function parseWholesaleStockUrl(rawInput) {
    const val = String(rawInput || "").trim();
    if (!val) return null;
    if (/^\d{8}$/.test(val)) {
        return { stockNumber: val, imageIndex: 1 };
    }
    const patterns = [
        /\/assets\/(\d{8})\/image\/(?:UV)?(\d+)\.jpe?g/i,
        /\/assets\/(\d{8})(?:\/(\d+))?/i,
        /\/vehicles\/(\d{8})(?:\/(\d+))?/i,
        /carmax\.com\/car\/(\d{8})/i,
    ];
    for (const rx of patterns) {
        const m = val.match(rx);
        if (m?.[1]) {
            const idx = Math.max(1, Math.min(parseInt(m[2], 10) || 1, MAX_IMAGE_INDEX));
            return { stockNumber: m[1], imageIndex: idx };
        }
    }
    return null;
}

function buildCandidateUrls(stockNumber, index, isThumb = false) {
    const qs = isThumb ? "?width=160&height=120" : "";
    return [
        `${CARMAX_ASSETS_BASE_URL}${stockNumber}/image/${index}.jpg${qs}`,
        `${CARMAX_LEGACY_BASE_URL}${stockNumber}/${index}.jpg${qs}`,
    ];
}

function probeFirstValidUrl(urls, timeoutMs = 6500) {
    return new Promise((resolve, reject) => {
        let idx = 0;
        const tryNext = () => {
            if (idx >= urls.length) {
                reject(new Error("Image unavailable"));
                return;
            }
            const url = urls[idx++];
            const img = new Image();
            let done = false;
            const cleanup = () => {
                clearTimeout(timer);
                img.onload = null;
                img.onerror = null;
            };
            const timer = setTimeout(() => {
                if (done) return;
                done = true;
                cleanup();
                tryNext();
            }, timeoutMs);
            img.onload = function () {
                if (done) return;
                done = true;
                cleanup();
                if (this.naturalWidth <= 11 && this.naturalHeight <= 11) {
                    tryNext();
                } else {
                    resolve(url);
                }
            };
            img.onerror = function () {
                if (done) return;
                done = true;
                cleanup();
                tryNext();
            };
            img.src = url;
        };
        tryNext();
    });
}

function setInstruction(text, visible = true) {
    const el = document.getElementById("instructions");
    if (!el) return;
    el.textContent = text;
    el.style.display = visible ? "block" : "none";
}

function updateThumbnails() {
    const container = document.getElementById("thumbnail-container");
    if (!container) return;
    container.replaceChildren();
    const expectedStock = currentStockNumber;

    let startIndex = Math.max(1, currentImageIndex - Math.floor(MAX_THUMBNAILS / 2));
    startIndex = Math.min(startIndex, MAX_IMAGE_INDEX - MAX_THUMBNAILS + 1);
    startIndex = Math.max(1, startIndex);

    for (let i = 0; i < MAX_THUMBNAILS; i++) {
        const imageIndex = startIndex + i;
        const col = document.createElement("div");
        col.className = "col-3 col-sm-3 col-md-3 col-thumbnails mb-2";
        const wrapper = document.createElement("div");
        wrapper.className = "thumbnail-wrapper";

        const img = document.createElement("img");
        img.className = "img-fluid rounded thumbnail-img no-image-available";
        img.alt = `Thumbnail ${imageIndex}`;
        img.dataset.imageIndex = String(imageIndex);
        img.src = PLACEHOLDER_THUMBNAIL;

        if (expectedStock) {
            if (imageIndex === currentImageIndex) img.classList.add("active-thumbnail");
            probeFirstValidUrl(buildCandidateUrls(expectedStock, imageIndex, true), 5000)
                .then((validUrl) => {
                    if (currentStockNumber !== expectedStock) return;
                    img.onerror = null;
                    img.src = validUrl;
                    img.classList.remove("no-image-available");
                })
                .catch(() => {
                    if (currentStockNumber !== expectedStock) return;
                    img.onerror = null;
                    img.src = PLACEHOLDER_THUMBNAIL;
                    img.classList.add("no-image-available");
                });
        }

        wrapper.appendChild(img);
        col.appendChild(wrapper);
        container.appendChild(col);
    }
}

async function displayImage(requestedIndex) {
    const stockNumber = currentStockNumber;
    if (!stockNumber) return;
    const gen = ++loadGeneration;

    const mainImage = document.getElementById("dispframe");
    const zoomedImage = document.getElementById("zoomedImage");
    const kmxLink = document.getElementById("kmxlink");

    currentImageIndex = Math.max(1, Math.min(requestedIndex, MAX_IMAGE_INDEX));
    if (mainImage) mainImage.style.opacity = "0.55";
    if (kmxLink) kmxLink.href = `https://www.carmax.com/car/${stockNumber}`;
    setInstruction(`Loading photo ${currentImageIndex} for Stock #${stockNumber}...`, true);

    try {
        const validUrl = await probeFirstValidUrl(buildCandidateUrls(stockNumber, currentImageIndex, false));
        if (gen !== loadGeneration || stockNumber !== currentStockNumber) return;
        if (mainImage) {
            mainImage.src = validUrl;
            mainImage.style.opacity = "1";
            mainImage.classList.remove("no-image-available");
        }
        if (zoomedImage) {
            zoomedImage.src = validUrl;
            zoomedImage.classList.remove("zoomed");
        }
        setInstruction("", false);
    } catch {
        if (gen !== loadGeneration || stockNumber !== currentStockNumber) return;
        if (mainImage) {
            mainImage.src = PLACEHOLDER_MAIN_IMAGE;
            mainImage.style.opacity = "1";
            mainImage.classList.add("no-image-available");
        }
        if (zoomedImage) {
            zoomedImage.src = PLACEHOLDER_MAIN_IMAGE;
            zoomedImage.classList.remove("zoomed");
        }
        setInstruction(`Photo #${currentImageIndex} unavailable for Stock #${stockNumber}.`, true);
    }
    updateThumbnails();
}

if (typeof document !== "undefined") {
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

    const mainImage = document.getElementById("dispframe");
    const zoomedImage = document.getElementById("zoomedImage");
    const zoomModal = createSafeModalController(document.getElementById("imageZoomModal"));

    if (mainImage) {
        mainImage.src = INITIAL_PLACEHOLDER_IMAGE;
        mainImage.style.opacity = "1";
        mainImage.classList.add("no-image-available");
    }
    if (zoomedImage) zoomedImage.src = INITIAL_PLACEHOLDER_IMAGE;
    setInstruction("Enter an 8-digit Stock # above to load photos.", true);
    updateThumbnails();

    function submitStock() {
        const val = document.getElementById("VINbar")?.value.trim() || "";
        if (/^\d{8}$/.test(val)) {
            currentStockNumber = val;
            currentImageIndex = 1;
            trackTelemetryEvent({
                event_type: "app_tool",
                target: "photo_lookup:wholesale",
                label: `Wholesale Photos #${val}`,
                page: "photos_wholesale",
            });
            displayImage(currentImageIndex);
        } else {
            currentStockNumber = "";
            loadGeneration += 1;
            setInstruction("Please enter a valid 8-digit Stock #.", true);
            if (mainImage) {
                mainImage.src = INITIAL_PLACEHOLDER_IMAGE;
                mainImage.style.opacity = "1";
                mainImage.classList.add("no-image-available");
            }
            if (zoomedImage) zoomedImage.src = INITIAL_PLACEHOLDER_IMAGE;
            const kmx = document.getElementById("kmxlink");
            if (kmx) kmx.href = "#";
            updateThumbnails();
        }
    }

    function submitLink() {
        const val = document.getElementById("LINKbar")?.value.trim() || "";
        const parsed = parseWholesaleStockUrl(val);
        if (parsed) {
            currentStockNumber = parsed.stockNumber;
            currentImageIndex = parsed.imageIndex;
            const vinBar = document.getElementById("VINbar");
            if (vinBar) vinBar.value = currentStockNumber;
            trackTelemetryEvent({
                event_type: "app_tool",
                target: "photo_lookup:wholesale",
                label: `Wholesale Photos URL #${currentStockNumber}`,
                page: "photos_wholesale",
            });
            displayImage(currentImageIndex);
        } else {
            currentStockNumber = "";
            loadGeneration += 1;
            setInstruction("Paste a valid CarMax photo URL or carmax.com/car/12345678 VDP link.", true);
            updateThumbnails();
        }
    }

    document.getElementById("btn_submit")?.addEventListener("click", submitStock);
    document.getElementById("btn_submit2")?.addEventListener("click", submitLink);
    document.getElementById("VINbar")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            submitStock();
        }
    });
    document.getElementById("LINKbar")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            submitLink();
        }
    });

    document.getElementById("btn_prev")?.addEventListener("click", (e) => {
        e.preventDefault();
        if (currentStockNumber && currentImageIndex > 1) displayImage(currentImageIndex - 1);
    });
    document.getElementById("btn_next")?.addEventListener("click", (e) => {
        e.preventDefault();
        if (currentStockNumber && currentImageIndex < MAX_IMAGE_INDEX) displayImage(currentImageIndex + 1);
    });

    document.getElementById("thumbnail-container")?.addEventListener("click", (e) => {
        const thumb = e.target.closest(".thumbnail-img");
        if (thumb && !thumb.classList.contains("no-image-available") && currentStockNumber) {
            displayImage(parseInt(thumb.dataset.imageIndex, 10));
        }
    });

    mainImage?.addEventListener("click", () => {
        if (currentStockNumber && !mainImage.classList.contains("no-image-available") && !mainImage.src.startsWith("data:image/svg+xml")) {
            zoomedImage.src = mainImage.src;
            zoomedImage.classList.remove("zoomed");
            zoomModal.show();
        }
    });

    zoomedImage?.addEventListener("click", () => zoomedImage.classList.toggle("zoomed"));
});
}
