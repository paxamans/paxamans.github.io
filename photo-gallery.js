const viewer = document.createElement("dialog");
viewer.className = "photo-viewer";
viewer.innerHTML = `
    <div class="photo-viewer-toolbar">
        <button class="photo-viewer-btn photo-viewer-zoom-out" type="button" aria-label="Zoom out" title="Zoom out (−)">−</button>
        <button class="photo-viewer-btn photo-viewer-zoom-reset" type="button" aria-label="Reset zoom" title="Reset zoom (0)">100%</button>
        <button class="photo-viewer-btn photo-viewer-zoom-in" type="button" aria-label="Zoom in" title="Zoom in (+)">+</button>
        <button class="photo-viewer-btn photo-viewer-download" type="button" aria-label="Download photo" title="Download photo">↓</button>
        <button class="photo-viewer-close" type="button" aria-label="Close photo" title="Close (Esc)">×</button>
    </div>
    <button class="photo-viewer-nav photo-viewer-previous" type="button" aria-label="Previous photo">‹</button>
    <figure>
        <img alt="" draggable="false">
        <figcaption aria-live="polite"></figcaption>
    </figure>
    <button class="photo-viewer-nav photo-viewer-next" type="button" aria-label="Next photo">›</button>
`;
document.body.append(viewer);

const viewerFigure = viewer.querySelector("figure");
const viewerImage = viewer.querySelector("img");
const viewerCaption = viewer.querySelector("figcaption");
const zoomOutBtn = viewer.querySelector(".photo-viewer-zoom-out");
const zoomResetBtn = viewer.querySelector(".photo-viewer-zoom-reset");
const zoomInBtn = viewer.querySelector(".photo-viewer-zoom-in");
const downloadBtn = viewer.querySelector(".photo-viewer-download");
const allPhotos = [...document.querySelectorAll("details img, .photo-grid img")];

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.5;

let activePhotos = allPhotos;
let currentPhotoIndex = 0;
let scale = 1;
let panX = 0;
let panY = 0;

function clampPan() {
    if (scale <= 1) {
        panX = 0;
        panY = 0;
        return;
    }
    const maxX = Math.max(0, (viewerImage.offsetWidth * (scale - 1)) / 2 + 40);
    const maxY = Math.max(0, (viewerImage.offsetHeight * (scale - 1)) / 2 + 40);
    panX = Math.max(-maxX, Math.min(maxX, panX));
    panY = Math.max(-maxY, Math.min(maxY, panY));
}

function applyZoom(animate = false) {
    clampPan();
    viewerImage.style.transition = animate ? "transform 160ms ease-out" : "none";
    viewerImage.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
    zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
    zoomOutBtn.disabled = scale <= MIN_SCALE;
    zoomInBtn.disabled = scale >= MAX_SCALE;
}

function setZoom(nextScale, animate = true) {
    scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(nextScale * 100) / 100));
    if (scale <= 1) {
        panX = 0;
        panY = 0;
    }
    applyZoom(animate);
}

function resetZoom(animate = false) {
    scale = 1;
    panX = 0;
    panY = 0;
    applyZoom(animate);
}

function resetSwipeTransform(animate) {
    viewerFigure.classList.remove("is-dragging");
    viewerFigure.style.transition = animate ? "transform 180ms ease-out, opacity 180ms ease-out" : "none";
    viewerFigure.style.transform = "translateX(0px)";
    viewerFigure.style.opacity = "1";
}

function showPhoto(index, direction = 0) {
    if (!activePhotos.length) return;
    currentPhotoIndex = (index + activePhotos.length) % activePhotos.length;
    const image = activePhotos[currentPhotoIndex];
    viewerImage.src = image.currentSrc || image.src;
    viewerImage.alt = image.alt;
    viewerCaption.textContent = `${image.alt} (${currentPhotoIndex + 1} of ${activePhotos.length})`;
    resetZoom(false);

    if (direction !== 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        viewerFigure.style.transition = "none";
        viewerFigure.style.transform = `translateX(${direction > 0 ? 48 : -48}px)`;
        viewerFigure.style.opacity = "0.35";
        requestAnimationFrame(() => {
            requestAnimationFrame(() => resetSwipeTransform(true));
        });
    } else {
        resetSwipeTransform(false);
    }
}

function openPhoto(image) {
    const group = image.closest("details, .photo-grid");
    activePhotos = group ? [...group.querySelectorAll("img")] : allPhotos;
    showPhoto(activePhotos.indexOf(image));
    document.documentElement.classList.add("photo-viewer-open");
    viewer.showModal();
}

function closeViewer() {
    if (viewer.open) viewer.close();
}

function filenameFor(url, alt) {
    try {
        const parsed = new URL(url, window.location.href);
        const last = decodeURIComponent(parsed.pathname.split("/").pop() || "");
        if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return last;
    } catch {
        // fall through to alt-based name
    }
    const clean = (alt || "photo").replace(/[^a-z0-9._-]+/gi, "_").replace(/^_+|_+$/g, "");
    return `${clean || "photo"}.jpg`;
}

async function downloadCurrentPhoto() {
    const url = viewerImage.src;
    if (!url) return;
    const filename = filenameFor(url, viewerImage.alt);

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blobUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch {
        // Fallback when cross-origin CORS blocks fetch().
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.target = "_blank";
        link.rel = "noopener";
        document.body.append(link);
        link.click();
        link.remove();
    }
}

viewer.addEventListener("close", () => {
    document.documentElement.classList.remove("photo-viewer-open");
    resetZoom(false);
    resetSwipeTransform(false);
});

allPhotos.forEach((image) => {
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-label", `Open photo: ${image.alt}`);
    image.addEventListener("click", () => openPhoto(image));
    image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPhoto(image);
        }
    });
});

viewer.querySelector(".photo-viewer-previous").addEventListener("click", () => {
    showPhoto(currentPhotoIndex - 1, -1);
});
viewer.querySelector(".photo-viewer-next").addEventListener("click", () => {
    showPhoto(currentPhotoIndex + 1, 1);
});
viewer.querySelector(".photo-viewer-close").addEventListener("click", closeViewer);
zoomInBtn.addEventListener("click", () => setZoom(scale + ZOOM_STEP, true));
zoomOutBtn.addEventListener("click", () => setZoom(scale - ZOOM_STEP, true));
zoomResetBtn.addEventListener("click", () => resetZoom(true));
downloadBtn.addEventListener("click", downloadCurrentPhoto);

viewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPhoto(currentPhotoIndex - 1, -1);
    } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showPhoto(currentPhotoIndex + 1, 1);
    } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        setZoom(scale + ZOOM_STEP, true);
    } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        setZoom(scale - ZOOM_STEP, true);
    } else if (event.key === "0") {
        event.preventDefault();
        resetZoom(true);
    }
});

// Touch swipe (when 1x), pan (when zoomed), and 2-finger pinch-to-zoom.
let dragActive = false;
let dragMoved = false;
let startX = 0;
let startY = 0;
let lastX = 0;
let startPanX = 0;
let startPanY = 0;
let startTime = 0;

let pinchActive = false;
let pinchStartDist = 0;
let pinchStartScale = 1;
let lastTapTime = 0;

function touchDistance(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function beginDrag(x, y) {
    dragActive = true;
    dragMoved = false;
    startX = lastX = x;
    startY = y;
    startPanX = panX;
    startPanY = panY;
    startTime = performance.now();
    viewerFigure.classList.add("is-dragging");
    viewerFigure.style.transition = "none";
}

function moveDrag(x, y, event) {
    if (!dragActive) return;
    const dx = x - startX;
    const dy = y - startY;
    lastX = x;

    if (scale > 1) {
        if (Math.hypot(dx, dy) > 4) {
            dragMoved = true;
            if (event && event.cancelable) event.preventDefault();
            panX = startPanX + dx;
            panY = startPanY + dy;
            applyZoom(false);
        }
        return;
    }

    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        dragMoved = true;
        if (event && event.cancelable) event.preventDefault();
        viewerFigure.style.transform = `translateX(${dx}px)`;
        viewerFigure.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / (window.innerWidth * 0.9)));
    }
}

function endDrag() {
    if (!dragActive) return;
    dragActive = false;
    viewerFigure.classList.remove("is-dragging");

    if (scale > 1) {
        applyZoom(false);
        return;
    }

    const dx = lastX - startX;
    const elapsed = Math.max(1, performance.now() - startTime);
    const velocity = Math.abs(dx) / elapsed;
    const shouldStep = Math.abs(dx) >= 45 || (Math.abs(dx) >= 20 && velocity > 0.35);

    if (shouldStep && activePhotos.length > 1) {
        if (dx < 0) {
            showPhoto(currentPhotoIndex + 1, 1);
        } else {
            showPhoto(currentPhotoIndex - 1, -1);
        }
    } else {
        resetSwipeTransform(true);
    }
}

viewer.addEventListener("touchstart", (event) => {
    if (event.target.closest("button")) return;
    if (event.touches.length === 2) {
        dragActive = false;
        pinchActive = true;
        pinchStartDist = touchDistance(event.touches[0], event.touches[1]);
        pinchStartScale = scale;
        resetSwipeTransform(false);
        return;
    }
    if (event.touches.length === 1) {
        pinchActive = false;
        const touch = event.touches[0];
        beginDrag(touch.clientX, touch.clientY);
    }
}, { passive: true });

viewer.addEventListener("touchmove", (event) => {
    if (pinchActive && event.touches.length === 2) {
        if (event.cancelable) event.preventDefault();
        const dist = touchDistance(event.touches[0], event.touches[1]);
        if (pinchStartDist > 0) {
            setZoom(pinchStartScale * (dist / pinchStartDist), false);
        }
        return;
    }
    if (dragActive && event.touches.length === 1) {
        const touch = event.touches[0];
        moveDrag(touch.clientX, touch.clientY, event);
    }
}, { passive: false });

viewer.addEventListener("touchend", (event) => {
    if (pinchActive && event.touches.length < 2) {
        pinchActive = false;
        return;
    }
    if (dragActive) {
        const wasTap = !dragMoved;
        endDrag();
        if (wasTap && !event.target.closest("button") && event.target !== viewer) {
            const now = performance.now();
            if (now - lastTapTime < 300) {
                lastTapTime = 0;
                setZoom(scale > 1 ? 1 : 2.5, true);
            } else {
                lastTapTime = now;
            }
        }
    }
}, { passive: true });

viewer.addEventListener("touchcancel", () => {
    dragActive = false;
    pinchActive = false;
    resetSwipeTransform(true);
}, { passive: true });

viewer.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    if (event.target.closest("button")) return;
    beginDrag(event.clientX, event.clientY);
});

viewer.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !dragActive) return;
    moveDrag(event.clientX, event.clientY, event);
});

viewer.addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch") return;
    endDrag();
});

viewer.addEventListener("pointercancel", (event) => {
    if (event.pointerType === "touch") return;
    dragActive = false;
    resetSwipeTransform(true);
});

viewerFigure.addEventListener("dblclick", (event) => {
    event.preventDefault();
    setZoom(scale > 1 ? 1 : 2.5, true);
});

// Wheel: vertical wheel / pinch zooms; horizontal trackpad swipe steps photo at 1x.
let lastWheelStep = 0;
viewer.addEventListener("wheel", (event) => {
    if (!viewer.open) return;
    if (event.ctrlKey || Math.abs(event.deltaY) >= Math.abs(event.deltaX)) {
        if (Math.abs(event.deltaY) > 0) {
            event.preventDefault();
            const delta = event.deltaY < 0 ? 0.25 : -0.25;
            setZoom(scale + delta, false);
        }
        return;
    }
    if (scale === 1 && Math.abs(event.deltaX) > 20) {
        event.preventDefault();
        const now = performance.now();
        if (now - lastWheelStep < 320) return;
        lastWheelStep = now;
        if (event.deltaX > 0) {
            showPhoto(currentPhotoIndex + 1, 1);
        } else {
            showPhoto(currentPhotoIndex - 1, -1);
        }
    }
}, { passive: false });

viewer.addEventListener("click", (event) => {
    if (dragMoved) {
        dragMoved = false;
        return;
    }
    if (event.target === viewer) closeViewer();
});
