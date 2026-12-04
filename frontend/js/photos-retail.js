const MAX_UV_IMAGES = 40;
const MAX_REGULAR_IMAGES = 50;
const MAX_THUMBNAILS_DISPLAY = 8;
const IMAGES_TO_PRELOAD = 5;

const CARMAX_BASE_IMAGE_URL = "https://img2.carmax.com/assets/";
const PLACEHOLDER_MAIN_IMAGE = "https://placehold.co/800x600/0B1523/7FA3B8?text=Image+Not+Available";
const PLACEHOLDER_THUMBNAIL = "https://placehold.co/100x75/122134/7FA3B8?text=N/A";
const INITIAL_PLACEHOLDER_IMAGE = "https://placehold.co/800x600/0B1523/7FA3B8?text=Enter+Stock+%23";

let currentUVIndex = 1;
let currentRegularIndex = 10;
let currentStockNumber = "";
let isLoading = false;

function loadImage(imageUrl) {
    return new Promise((resolve, reject) => {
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
                reject(new Error("Image load timed out."));
            }
        }, 7000);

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
}

function preloadImages(imageType, startIndex, endIndex, prefix) {
    const min = imageType === "uv" ? 1 : 10;
    const max = imageType === "uv" ? MAX_UV_IMAGES : MAX_REGULAR_IMAGES;
    for (let i = startIndex; i <= endIndex; i++) {
        const idx = Math.max(min, Math.min(i, max));
        const url = `${CARMAX_BASE_IMAGE_URL}${currentStockNumber}/image/${prefix}${idx}.jpg`;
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
            if (currentStockNumber && imgIndex === currentIdx) {
                img.classList.add("active-thumbnail");
            }
            wrapper.appendChild(img);
            col.appendChild(wrapper);
            gallery.appendChild(col);

            if (currentStockNumber) {
                const thumbUrl = `${CARMAX_BASE_IMAGE_URL}${currentStockNumber}/image/${typePrefix}${imgIndex}.jpg`;
                loadImage(thumbUrl)
                    .then(() => {
                        img.src = thumbUrl;
                        img.classList.remove("no-image-available");
                        img.style.cursor = "pointer";
                    })
                    .catch(() => {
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

async function displayImage(imageType, requestedIndex) {
    if (isLoading) return;
    isLoading = true;

    const isUv = imageType === "uv";
    const mainEl = document.getElementById(isUv ? "dispframeUV" : "dispframeRegular");
    const zoomEl = document.getElementById("zoomImage");
    const maxImages = isUv ? MAX_UV_IMAGES : MAX_REGULAR_IMAGES;
    const prefix = isUv ? "UV" : "";

    if (isUv) {
        currentUVIndex = Math.max(1, Math.min(requestedIndex, MAX_UV_IMAGES));
    } else {
        currentRegularIndex = Math.max(10, Math.min(requestedIndex, MAX_REGULAR_IMAGES));
    }
    const idx = isUv ? currentUVIndex : currentRegularIndex;
    const imageUrl = `${CARMAX_BASE_IMAGE_URL}${currentStockNumber}/image/${prefix}${idx}.jpg`;

    mainEl.style.opacity = "0.5";
    setInstruction("Loading image...", true);

    try {
        await loadImage(imageUrl);
        mainEl.src = imageUrl;
        zoomEl.src = imageUrl;
        mainEl.style.opacity = "1";
        mainEl.classList.remove("no-image-available");
        zoomEl.classList.remove("no-image-available");
        setInstruction("", false);

        preloadImages(imageType, idx - IMAGES_TO_PRELOAD, idx + IMAGES_TO_PRELOAD, prefix);
    } catch {
        mainEl.src = PLACEHOLDER_MAIN_IMAGE;
        zoomEl.src = PLACEHOLDER_MAIN_IMAGE;
        mainEl.classList.add("no-image-available");
        zoomEl.classList.add("no-image-available");
        if (idx < maxImages) {
            isLoading = false;
            return displayImage(imageType, idx + 1);
        }
        setInstruction(`No additional ${imageType.toUpperCase()} photos for Stock #${currentStockNumber}.`, true);
    } finally {
        isLoading = false;
        updateThumbnails(imageType);
    }
}

document.addEventListener("DOMContentLoaded", () => {
    const mainUv = document.getElementById("dispframeUV");
    const mainReg = document.getElementById("dispframeRegular");
    const zoomImg = document.getElementById("zoomImage");
    const zoomModal = new window.bootstrap.Modal(document.getElementById("zoomModal"));

    [mainUv, mainReg, zoomImg].forEach((el) => {
        el.src = INITIAL_PLACEHOLDER_IMAGE;
        el.classList.add("no-image-available");
    });
    updateThumbnails();

    async function handleSearch() {
        const val = document.getElementById("VINbar").value.trim();
        if (/^\d{8}$/.test(val)) {
            currentStockNumber = val;
            currentUVIndex = 1;
            currentRegularIndex = 10;
            setInstruction("", false);
            await displayImage("uv", currentUVIndex);
            await displayImage("regular", currentRegularIndex);
        } else {
            currentStockNumber = "";
            setInstruction("Please enter a valid 8-digit Stock #.", true);
            [mainUv, mainReg, zoomImg].forEach((el) => {
                el.src = INITIAL_PLACEHOLDER_IMAGE;
                el.classList.add("no-image-available");
            });
            updateThumbnails();
        }
    }

    document.getElementById("btn_submit").addEventListener("click", handleSearch);
    document.getElementById("VINbar").addEventListener("keyup", (e) => {
        if (e.key === "Enter") handleSearch();
    });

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
        if (main && currentStockNumber && !main.src.includes("placehold.co")) {
            zoomImg.src = main.src;
            zoomImg.classList.remove("no-image-available", "zoomed");
            zoomModal.show();
        }
    });

    zoomImg.addEventListener("click", () => zoomImg.classList.toggle("zoomed"));
});
