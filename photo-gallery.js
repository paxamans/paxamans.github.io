const viewer = document.createElement("dialog");
viewer.className = "photo-viewer";
viewer.innerHTML = `
    <button class="photo-viewer-nav photo-viewer-previous" type="button" aria-label="Previous photo">‹</button>
    <button class="photo-viewer-close" type="button" aria-label="Close photo">×</button>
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
const allPhotos = [...document.querySelectorAll("details img, .photo-grid img")];

let activePhotos = allPhotos;
let currentPhotoIndex = 0;

function resetTransform(animate) {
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

    if (direction !== 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        viewerFigure.style.transition = "none";
        viewerFigure.style.transform = `translateX(${direction > 0 ? 48 : -48}px)`;
        viewerFigure.style.opacity = "0.35";
        requestAnimationFrame(() => {
            requestAnimationFrame(() => resetTransform(true));
        });
    } else {
        resetTransform(false);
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

viewer.addEventListener("close", () => {
    document.documentElement.classList.remove("photo-viewer-open");
    resetTransform(false);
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

viewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPhoto(currentPhotoIndex - 1, -1);
    } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showPhoto(currentPhotoIndex + 1, 1);
    }
});

// Touch & mouse swipe inside the lightbox without scrolling the page horizontally.
let dragActive = false;
let dragMoved = false;
let startX = 0;
let startY = 0;
let lastX = 0;
let startTime = 0;

function beginDrag(x, y) {
    dragActive = true;
    dragMoved = false;
    startX = lastX = x;
    startY = y;
    startTime = performance.now();
    viewerFigure.classList.add("is-dragging");
    viewerFigure.style.transition = "none";
}

function moveDrag(x, y, event) {
    if (!dragActive) return;
    const dx = x - startX;
    const dy = y - startY;
    lastX = x;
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
        resetTransform(true);
    }
}

viewer.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1) {
        dragActive = false;
        return;
    }
    if (event.target.closest("button")) return;
    const touch = event.touches[0];
    beginDrag(touch.clientX, touch.clientY);
}, { passive: true });

viewer.addEventListener("touchmove", (event) => {
    if (!dragActive || event.touches.length !== 1) return;
    const touch = event.touches[0];
    moveDrag(touch.clientX, touch.clientY, event);
}, { passive: false });

viewer.addEventListener("touchend", endDrag, { passive: true });
viewer.addEventListener("touchcancel", () => {
    dragActive = false;
    resetTransform(true);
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
    resetTransform(true);
});

// Trackpad horizontal swipe inside the open viewer steps one photo at a time.
let lastWheelStep = 0;
viewer.addEventListener("wheel", (event) => {
    if (!viewer.open) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && Math.abs(event.deltaX) > 20) {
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
