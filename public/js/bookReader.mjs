import * as pdfjsLib from "/vendor/pdfjs/pdf.min.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "/vendor/pdfjs/pdf.worker.min.mjs";

const reader = document.getElementById("bookReader");
const viewport = document.getElementById("readerViewport");
const canvas = document.getElementById("pdfCanvas");
const context = canvas.getContext("2d");

const status = document.getElementById("readerStatus");
const previousButton = document.getElementById("previousPage");
const nextButton = document.getElementById("nextPage");
const pageInput = document.getElementById("pageNumber");
const pageCount = document.getElementById("pageCount");
const zoomOutButton = document.getElementById("zoomOut");
const zoomInButton = document.getElementById("zoomIn");
const zoomLevel = document.getElementById("zoomLevel");
const fitButton = document.getElementById("fitPage");
const fullscreenButton = document.getElementById("fullscreen");

let pdfDocument = null;
let currentPage = 1;
let zoom = 1;
let rendering = false;
let queuedPage = null;
let resizeTimer;

function showStatus(message) {
  status.textContent = message;
  status.hidden = false;
}

function hideStatus() {
  status.hidden = true;
}

function updateControls() {
  const ready = Boolean(pdfDocument);

  previousButton.disabled =
    !ready || currentPage <= 1;

  nextButton.disabled =
    !ready || currentPage >= pdfDocument.numPages;

  pageInput.disabled = !ready;
  zoomOutButton.disabled = !ready || zoom <= 0.75;
  zoomInButton.disabled = !ready || zoom >= 2.5;
  fitButton.disabled = !ready;

  pageInput.value = currentPage;

  zoomLevel.textContent =
    `${Math.round(zoom * 100)}%`;
}

async function renderPage(pageNumber) {
  if (!pdfDocument) {
    return;
  }

  if (rendering) {
    queuedPage = pageNumber;
    return;
  }

  rendering = true;

  try {
    const page = await pdfDocument.getPage(pageNumber);

    const originalViewport = page.getViewport({
      scale: 1,
    });

    const availableWidth = Math.max(
      viewport.clientWidth - 32,
      100
    );

    const fitScale =
      Math.min(availableWidth, 900) /
      originalViewport.width;

    const pageViewport = page.getViewport({
      scale: fitScale * zoom,
    });

    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      2,
      Math.sqrt(
        16000000 /
        (pageViewport.width * pageViewport.height)
      ),
      4096 / pageViewport.width,
      4096 / pageViewport.height
    );

    canvas.width = Math.max(
      1,
      Math.floor(pageViewport.width * pixelRatio)
    );

    canvas.height = Math.max(
      1,
      Math.floor(pageViewport.height * pixelRatio)
    );

    canvas.style.width =
      `${pageViewport.width}px`;

    canvas.style.height =
      `${pageViewport.height}px`;

    await page.render({
      canvasContext: context,
      viewport: pageViewport,
      transform: pixelRatio === 1
        ? null
        : [pixelRatio, 0, 0, pixelRatio, 0, 0],
    }).promise;

    canvas.hidden = false;

    canvas.setAttribute(
      "aria-label",
      `Publication page ${pageNumber} of ${pdfDocument.numPages}`
    );

    hideStatus();
  } catch (error) {
    console.error("Page rendering failed:", error);

    canvas.hidden = true;

    showStatus(
      "Unable to display this page. Please try again."
    );
  } finally {
    rendering = false;

    if (queuedPage !== null) {
      const nextPage = queuedPage;
      queuedPage = null;

      renderPage(nextPage);
    }
  }
}

function goToPage(number) {
  if (!pdfDocument || !Number.isFinite(number)) {
    return;
  }

  currentPage = Math.max(
    1,
    Math.min(
      Math.trunc(number),
      pdfDocument.numPages
    )
  );

  viewport.scrollTop = 0;
  viewport.scrollLeft = 0;

  updateControls();
  renderPage(currentPage);
}

function changeZoom(amount) {
  if (!pdfDocument) {
    return;
  }

  zoom = Math.max(
    0.75,
    Math.min(
      2.5,
      Math.round((zoom + amount) * 100) / 100
    )
  );

  updateControls();
  renderPage(currentPage);
}

previousButton.addEventListener("click", () => {
  goToPage(currentPage - 1);
});

nextButton.addEventListener("click", () => {
  goToPage(currentPage + 1);
});

pageInput.addEventListener("change", () => {
  goToPage(Number(pageInput.value));
});

pageInput.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    goToPage(Number(pageInput.value));
  }
});

zoomOutButton.addEventListener("click", () => {
  changeZoom(-0.25);
});

zoomInButton.addEventListener("click", () => {
  changeZoom(0.25);
});

fitButton.addEventListener("click", () => {
  zoom = 1;

  updateControls();
  renderPage(currentPage);
});

fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (reader.requestFullscreen) {
      await reader.requestFullscreen();
    }
  } catch (error) {
    console.error("Fullscreen unavailable:", error);
  }
});

if (!reader.requestFullscreen) {
  fullscreenButton.hidden = true;
}

document.addEventListener("fullscreenchange", () => {
  fullscreenButton.textContent =
    document.fullscreenElement
      ? "Exit Fullscreen"
      : "Fullscreen";

  if (pdfDocument) {
    renderPage(currentPage);
  }
});

viewport.addEventListener("keydown", event => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    goToPage(currentPage + 1);
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    goToPage(currentPage - 1);
  }
});

window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);

  resizeTimer = setTimeout(() => {
    if (pdfDocument) {
      renderPage(currentPage);
    }
  }, 200);
});

async function initialiseReader() {
  try {
    const response = await fetch(
      reader.dataset.pdfUrl,
      {
        credentials: "same-origin",
        cache: "no-store",
      }
    );

    if (!response.ok || response.redirected) {
      throw new Error(
        "Publication access or retrieval failed."
      );
    }

    const contentType =
      response.headers.get("content-type") || "";

    if (!contentType.includes("application/pdf")) {
      throw new Error(
        "Invalid publication response."
      );
    }

    const data = new Uint8Array(
      await response.arrayBuffer()
    );

    pdfDocument = await pdfjsLib.getDocument({
      data,
      isEvalSupported: false,
      enableXfa: false,
    }).promise;

    pageCount.textContent =
      pdfDocument.numPages;

    pageInput.max =
      pdfDocument.numPages;

    updateControls();

    await renderPage(currentPage);
  } catch (error) {
    console.error(
      "Reader initialisation failed:",
      error
    );

    showStatus(
      "Unable to open this publication. Refresh the page or contact TCEM support if the problem continues."
    );
  }
}

initialiseReader();