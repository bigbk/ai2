const MAX_IMAGE_INDEX = 40;
const MAX_THUMBNAILS = 8;
const CARMAX_BASE_IMAGE_URL = "https://img2.carmax.com/img/vehicles/";
const PLACEHOLDER_MAIN_IMAGE = "https://placehold.co/800x600/0B1523/7FA3B8?text=Image+Not+Available";
const PLACEHOLDER_THUMBNAIL = "https://placehold.co/100x75/122134/7FA3B8?text=N/A";
const INITIAL_PLACEHOLDER_IMAGE = "https://placehold.co/800x600/0B1523/7FA3B8?text=Enter+Stock+%23";

let currentImageIndex = 1;
let currentStockNumber = "";
let isLoading = false;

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
        img.className = "img-fluid rounded thumbnail-img";
        img.alt = `Thumbnail ${imageIndex}`;
        img.dataset.imageIndex = String(imageIndex);

        if (!currentStockNumber) {
            img.src = PLACEHOLDER_THUMBNAIL;
            img.classList.add("no-image-available");
        } else {
            img.src = `${CARMAX_BASE_IMAGE_URL}${currentStockNumber}/${imageIndex}.jpg?width=100&height=75`;
            if (imageIndex === currentImageIndex) img.classList.add("active-thumbnail");

            img.onload = function () {
                if (this.naturalWidth <= 11 && this.naturalHeight <= 11) {
                    this.src = PLACEHOLDER_THUMBNAIL;
                    this.classList.add("no-image-available");
                }
            };
            img.onerror = function () {
                this.src = PLACEHOLDER_THUMBNAIL;
                this.classList.add("no-image-available");
            };
        }

        wrapper.appendChild(img);
        col.appendChild(wrapper);
        container.appendChild(col);
    }
}

function displayImage(requestedIndex) {
    if (isLoading) return;
    isLoading = true;

    const mainImage = document.getElementById("dispframe");
    const zoomedImage = document.getElementById("zoomedImage");
    const kmxLink = document.getElementById("kmxlink");

    mainImage.style.opacity = "0.5";
    currentImageIndex = Math.max(1, Math.min(requestedIndex, MAX_IMAGE_INDEX));
    const imageUrl = `${CARMAX_BASE_IMAGE_URL}${currentStockNumber}/${currentImageIndex}.jpg`;

    let handled = false;
    const timeout = setTimeout(() => {
        if (!handled) {
            handled = true;
            isLoading = false;
            mainImage.src = PLACEHOLDER_MAIN_IMAGE;
            zoomedImage.src = PLACEHOLDER_MAIN_IMAGE;
            mainImage.classList.add("no-image-available");
            setInstruction(`Photo timed out for Stock #${currentStockNumber}. Try Next or reload.`, true);
            updateThumbnails();
        }
    }, 7000);

    mainImage.onload = function () {
        if (handled) return;
        handled = true;
        clearTimeout(timeout);
        isLoading = false;
        if (this.naturalWidth <= 11 && this.naturalHeight <= 11) {
            mainImage.src = PLACEHOLDER_MAIN_IMAGE;
            zoomedImage.src = PLACEHOLDER_MAIN_IMAGE;
            mainImage.classList.add("no-image-available");
            setInstruction(`No additional photos for Stock #${currentStockNumber}.`, true);
        } else {
            mainImage.style.opacity = "1";
            mainImage.classList.remove("no-image-available");
            setInstruction("", false);
        }
        updateThumbnails();
    };

    mainImage.onerror = function () {
        if (handled) return;
        handled = true;
        clearTimeout(timeout);
        isLoading = false;
        mainImage.src = PLACEHOLDER_MAIN_IMAGE;
        zoomedImage.src = PLACEHOLDER_MAIN_IMAGE;
        mainImage.classList.add("no-image-available");
        setInstruction("Failed to load image.", true);
        updateThumbnails();
    };

    mainImage.src = imageUrl;
    zoomedImage.src = imageUrl;
    kmxLink.href = `https://www.carmax.com/car/${currentStockNumber}`;
}

document.addEventListener("DOMContentLoaded", () => {
    const mainImage = document.getElementById("dispframe");
    const zoomedImage = document.getElementById("zoomedImage");
    const zoomModal = new window.bootstrap.Modal(document.getElementById("imageZoomModal"));

    mainImage.src = INITIAL_PLACEHOLDER_IMAGE;
    zoomedImage.src = INITIAL_PLACEHOLDER_IMAGE;
    setInstruction("Enter an 8-digit Stock # above to load photos.", true);
    updateThumbnails();

    function submitStock() {
        const val = document.getElementById("VINbar").value.trim();
        if (/^\d{8}$/.test(val)) {
            currentStockNumber = val;
            currentImageIndex = 1;
            displayImage(currentImageIndex);
        } else {
            currentStockNumber = "";
            setInstruction("Please enter a valid 8-digit Stock #.", true);
            mainImage.src = INITIAL_PLACEHOLDER_IMAGE;
            zoomedImage.src = INITIAL_PLACEHOLDER_IMAGE;
            document.getElementById("kmxlink").href = "#";
            updateThumbnails();
        }
    }

    function submitLink() {
        const val = document.getElementById("LINKbar").value.trim();
        const match = val.match(/\/assets\/(\d{8})(?:\/(\d+))?/i) || val.match(/\/vehicles\/(\d{8})(?:\/(\d+))?/i);
        if (match && match[1]) {
            currentStockNumber = match[1];
            currentImageIndex = Math.min(parseInt(match[2], 10) || 1, MAX_IMAGE_INDEX);
            document.getElementById("VINbar").value = currentStockNumber;
            displayImage(currentImageIndex);
        } else {
            currentStockNumber = "";
            setInstruction("Invalid URL. Paste a valid image link.", true);
            updateThumbnails();
        }
    }

    document.getElementById("btn_submit").addEventListener("click", submitStock);
    document.getElementById("btn_submit2").addEventListener("click", submitLink);
    document.getElementById("VINbar").addEventListener("keyup", (e) => { if (e.key === "Enter") submitStock(); });
    document.getElementById("LINKbar").addEventListener("keyup", (e) => { if (e.key === "Enter") submitLink(); });

    document.getElementById("btn_prev").addEventListener("click", (e) => {
        e.preventDefault();
        if (currentStockNumber && currentImageIndex > 1) displayImage(currentImageIndex - 1);
    });
    document.getElementById("btn_next").addEventListener("click", (e) => {
        e.preventDefault();
        if (currentStockNumber && currentImageIndex < MAX_IMAGE_INDEX) displayImage(currentImageIndex + 1);
    });

    document.getElementById("thumbnail-container").addEventListener("click", (e) => {
        const thumb = e.target.closest(".thumbnail-img");
        if (thumb && !thumb.classList.contains("no-image-available") && currentStockNumber) {
            displayImage(parseInt(thumb.dataset.imageIndex, 10));
        }
    });

    mainImage.addEventListener("click", () => {
        if (currentStockNumber && !mainImage.classList.contains("no-image-available") && !mainImage.src.includes("placehold.co")) {
            zoomedImage.src = mainImage.src;
            zoomModal.show();
        }
    });
});
