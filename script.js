const imageInput = document.querySelector("#imageInput");
const tileWidthInput = document.querySelector("#tileWidth");
const tileHeightInput = document.querySelector("#tileHeight");
const presetButtons = document.querySelectorAll(".preset-btn");
const zoomInput = document.querySelector("#zoomInput");
const zoomValue = document.querySelector("#zoomValue");
const zoomButtons = document.querySelectorAll(".zoom-btn");
const showGridInput = document.querySelector("#showGrid");
const showLabelsInput = document.querySelector("#showLabels");
const coordinateFormatSelect = document.querySelector("#coordinateFormat");
const downloadBtn = document.querySelector("#downloadBtn");
const statusText = document.querySelector("#statusText");
const viewer = document.querySelector("#viewer");
const topRuler = document.querySelector("#topRuler");
const leftRuler = document.querySelector("#leftRuler");
const rulerCorner = document.querySelector(".ruler-corner");
const dropMessage = document.querySelector(".drop-message");
const imageStage = document.querySelector("#imageStage");
const canvas = document.querySelector("#canvas");
const overlayCanvas = document.querySelector("#overlayCanvas");
const coordinateTooltip = document.querySelector("#coordinateTooltip");
const copyToast = document.querySelector("#copyToast");
const ctx = canvas.getContext("2d");
const overlayCtx = overlayCanvas.getContext("2d");

const RULER_WIDTH = 40;
const RULER_HEIGHT = 24;
const idleHint = "Hover a tile to reveal its coordinate. Click a tile to copy it.";

let uploadedImage = null;
let hoveredTile = null;
let currentZoom = Number(zoomInput.value);
let dragDepth = 0;
let copyToastTimer = null;
let isPanning = false;
let panMoved = false;
let spacePressed = false;
let suppressNextClick = false;
let panStart = {
  x: 0,
  y: 0,
  scrollLeft: 0,
  scrollTop: 0,
};

imageInput.addEventListener("change", handleImageUpload);
tileWidthInput.addEventListener("input", handleTileSizeChange);
tileHeightInput.addEventListener("input", handleTileSizeChange);
zoomInput.addEventListener("input", handleZoomInput);
showGridInput.addEventListener("change", drawInteractiveOverlay);
showLabelsInput.addEventListener("change", drawInteractiveOverlay);
coordinateFormatSelect.addEventListener("change", handleCoordinateFormatChange);
downloadBtn.addEventListener("click", downloadCanvas);
viewer.addEventListener("dragenter", handleDragEnter);
viewer.addEventListener("dragover", handleDragOver);
viewer.addEventListener("dragleave", handleDragLeave);
viewer.addEventListener("drop", handleDrop);
viewer.addEventListener("wheel", handleViewerWheel, { passive: false });
viewer.addEventListener("scroll", handleViewerScroll);
imageStage.addEventListener("mousemove", handleStageMouseMove);
imageStage.addEventListener("mouseleave", handleStageMouseLeave);
imageStage.addEventListener("mousedown", handleStageMouseDown);
imageStage.addEventListener("click", copyTileCoordinate);
imageStage.addEventListener("auxclick", preventMiddleClickScroll);
window.addEventListener("resize", handleViewportResize);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", resetPanKeys);
presetButtons.forEach((button) => button.addEventListener("click", handlePresetClick));
zoomButtons.forEach((button) => button.addEventListener("click", handleZoomButtonClick));

updateZoomLabel();
updatePresetButtons();
updateZoomButtons();
drawRulers();
positionViewportOverlays();

function handleImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  loadImageFile(file);
}

function loadImageFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    statusText.textContent = "Choose an image file.";
    return;
  }

  const imageURL = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {
    uploadedImage = img;
    hoveredTile = null;
    hideCoordinateTooltip();
    hideCopyToast();
    sizeCanvases(img.width, img.height);
    drawImage();
    applyZoom();
    drawInteractiveOverlay();
    resetViewerScroll();
    drawRulers();
    statusText.textContent = idleHint;
    URL.revokeObjectURL(imageURL);
  };

  img.onerror = () => {
    URL.revokeObjectURL(imageURL);
    statusText.textContent = "Could not load that image.";
  };

  img.src = imageURL;
}

function handleTileSizeChange() {
  hoveredTile = null;
  hideCoordinateTooltip();
  updatePresetButtons();
  drawInteractiveOverlay();
  drawRulers();
  statusText.textContent = uploadedImage ? idleHint : statusText.textContent;
}

function handlePresetClick(event) {
  const size = Number(event.currentTarget.dataset.size);
  if (!Number.isFinite(size)) return;

  tileWidthInput.value = size;
  tileHeightInput.value = size;
  handleTileSizeChange();
}

function handleZoomInput() {
  setZoom(Number(zoomInput.value), { anchor: "center" });
}

function handleZoomButtonClick(event) {
  const requestedZoom = event.currentTarget.dataset.zoom;

  if (requestedZoom === "fit") {
    fitImageToViewer();
    return;
  }

  setZoom(Number(requestedZoom), { anchor: "center" });
}

function handleCoordinateFormatChange() {
  if (hoveredTile) {
    updateCoordinateTooltip(hoveredTile, getLastPointerForTile(hoveredTile));
  }
}

function handleStageMouseMove(event) {
  if (!uploadedImage || isPanning) return;

  const tile = getTileFromEvent(event);
  const pointer = getPointerFromEvent(event);
  updateCoordinateTooltip(tile, pointer);

  if (tilesMatch(tile, hoveredTile)) return;

  hoveredTile = tile;
  drawInteractiveOverlay();
  statusText.textContent = tile ? `Tile ${tile.x},${tile.y} - click to copy.` : idleHint;
}

function handleStageMouseLeave() {
  if (!uploadedImage || isPanning) return;

  hoveredTile = null;
  hideCoordinateTooltip();
  drawInteractiveOverlay();
  statusText.textContent = idleHint;
}

function handleStageMouseDown(event) {
  if (!uploadedImage) return;

  if (event.button === 1 || (spacePressed && event.button === 0)) {
    startPanning(event);
  }
}

function handleViewerWheel(event) {
  if (!uploadedImage || (!event.ctrlKey && !event.metaKey)) return;

  event.preventDefault();

  const direction = event.deltaY < 0 ? 1 : -1;
  const zoomStep = currentZoom >= 2 ? 0.5 : 0.15;
  setZoom(currentZoom + direction * zoomStep, {
    clientX: event.clientX,
    clientY: event.clientY,
  });
}

function handleViewerScroll() {
  if (!isPanning) hideCoordinateTooltip();
  positionViewportOverlays();
  drawRulers();
}

function handleViewportResize() {
  positionViewportOverlays();
  drawRulers();
}

function handleDragEnter(event) {
  if (!hasImageTransfer(event.dataTransfer)) return;

  event.preventDefault();
  dragDepth += 1;
  viewer.classList.add("is-dragging-over");
}

function handleDragOver(event) {
  if (!hasImageTransfer(event.dataTransfer)) return;

  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  viewer.classList.add("is-dragging-over");
}

function handleDragLeave(event) {
  if (event.relatedTarget && viewer.contains(event.relatedTarget)) return;

  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    clearDragState();
  }
}

function handleDrop(event) {
  if (!hasImageTransfer(event.dataTransfer)) {
    clearDragState();
    return;
  }

  event.preventDefault();
  clearDragState();

  const file = Array.from(event.dataTransfer.files).find((item) => item.type.startsWith("image/"));
  if (file) loadImageFile(file);
}

function clearDragState() {
  dragDepth = 0;
  viewer.classList.remove("is-dragging-over");
}

function hasImageTransfer(dataTransfer) {
  if (!dataTransfer) return false;

  const items = Array.from(dataTransfer.items || []);
  const files = Array.from(dataTransfer.files || []);

  return items.some((item) => item.kind === "file" && (!item.type || item.type.startsWith("image/"))) ||
    files.some((file) => file.type.startsWith("image/"));
}

function startPanning(event) {
  event.preventDefault();
  isPanning = true;
  panMoved = false;
  hoveredTile = null;
  hideCoordinateTooltip();
  drawInteractiveOverlay();
  viewer.classList.add("is-panning");

  panStart = {
    x: event.clientX,
    y: event.clientY,
    scrollLeft: viewer.scrollLeft,
    scrollTop: viewer.scrollTop,
  };

  window.addEventListener("mousemove", handlePanMove);
  window.addEventListener("mouseup", stopPanning);
}

function handlePanMove(event) {
  if (!isPanning) return;

  const deltaX = event.clientX - panStart.x;
  const deltaY = event.clientY - panStart.y;

  if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
    panMoved = true;
    suppressNextClick = true;
  }

  viewer.scrollLeft = panStart.scrollLeft - deltaX;
  viewer.scrollTop = panStart.scrollTop - deltaY;
}

function stopPanning() {
  if (!isPanning) return;

  isPanning = false;
  viewer.classList.remove("is-panning");
  window.removeEventListener("mousemove", handlePanMove);
  window.removeEventListener("mouseup", stopPanning);

  if (panMoved) {
    window.setTimeout(() => {
      suppressNextClick = false;
    }, 0);
  }
}

function preventMiddleClickScroll(event) {
  if (event.button === 1) {
    event.preventDefault();
  }
}

function handleKeyDown(event) {
  if (event.code !== "Space" || isEditableTarget(event.target) || !uploadedImage) return;

  event.preventDefault();
  spacePressed = true;
  viewer.classList.add("can-pan");
}

function handleKeyUp(event) {
  if (event.code !== "Space") return;

  spacePressed = false;
  viewer.classList.remove("can-pan");
}

function resetPanKeys() {
  spacePressed = false;
  viewer.classList.remove("can-pan");
  stopPanning();
}

function isEditableTarget(target) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, button"));
}

function sizeCanvases(width, height) {
  canvas.width = width;
  canvas.height = height;
  overlayCanvas.width = width;
  overlayCanvas.height = height;
}

function drawImage() {
  if (!uploadedImage) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(uploadedImage, 0, 0);
}

function drawInteractiveOverlay() {
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

  if (!uploadedImage) return;

  const tileSize = getTileSize();
  if (!tileSize) return;

  const showGrid = showGridInput.checked;
  const showLabel = showLabelsInput.checked;

  if (showGrid || showLabel) {
    drawTileGrid(overlayCtx, tileSize, {
      active: false,
      showGrid,
      showLabel,
      zoom: currentZoom,
    });
  }

  if (hoveredTile) {
    drawTileOverlay(overlayCtx, hoveredTile, tileSize, {
      active: true,
      showGrid: true,
      showLabel: true,
      zoom: currentZoom,
    });
  }
}

function drawTileGrid(targetCtx, tileSize, options) {
  const { columns, rows } = getGridSize(tileSize);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      drawTileOverlay(targetCtx, { x, y }, tileSize, options);
    }
  }
}

function drawTileOverlay(targetCtx, tile, tileSize, options = {}) {
  const { tileWidth, tileHeight } = tileSize;
  const active = Boolean(options.active);
  const showGrid = Boolean(options.showGrid || active);
  const showLabel = Boolean(options.showLabel);
  const zoom = options.zoom || 1;
  const pixelX = tile.x * tileWidth;
  const pixelY = tile.y * tileHeight;
  const label = `${tile.x},${tile.y}`;

  targetCtx.save();

  if (showGrid) {
    targetCtx.fillStyle = active ? "rgba(49, 196, 255, 0.28)" : "rgba(255, 255, 255, 0.10)";
    targetCtx.strokeStyle = active ? "rgba(68, 221, 255, 0.95)" : "rgba(255, 255, 255, 0.58)";
    targetCtx.lineWidth = Math.min(tileWidth, tileHeight, Math.max(0.5, 1 / zoom));

    targetCtx.fillRect(pixelX, pixelY, tileWidth, tileHeight);
    targetCtx.strokeRect(
      pixelX + targetCtx.lineWidth / 2,
      pixelY + targetCtx.lineWidth / 2,
      Math.max(0, tileWidth - targetCtx.lineWidth),
      Math.max(0, tileHeight - targetCtx.lineWidth)
    );
  }

  if (showLabel) {
    drawTileLabel(targetCtx, label, pixelX, pixelY, tileSize, active);
  }

  targetCtx.restore();
}

function drawTileLabel(targetCtx, label, pixelX, pixelY, tileSize, active) {
  const { tileWidth, tileHeight } = tileSize;
  const fontSize = getFittedFontSize(targetCtx, label, tileWidth, tileHeight);

  if (fontSize < 4) return;

  const centerX = pixelX + tileWidth / 2;
  const centerY = pixelY + tileHeight / 2;

  targetCtx.font = `${fontSize}px Arial`;
  targetCtx.textAlign = "center";
  targetCtx.textBaseline = "middle";

  targetCtx.fillStyle = active ? "rgba(0, 0, 0, 0.9)" : "rgba(0, 0, 0, 0.74)";
  targetCtx.fillText(label, centerX + 0.75, centerY + 0.75);

  targetCtx.fillStyle = active ? "rgba(255, 255, 255, 0.98)" : "rgba(255, 255, 255, 0.82)";
  targetCtx.fillText(label, centerX, centerY);
}

function getFittedFontSize(targetCtx, label, tileWidth, tileHeight) {
  const maxWidth = Math.max(1, tileWidth - 2);
  let fontSize = Math.min(14, Math.max(4, tileHeight * 0.45));

  while (fontSize >= 4) {
    targetCtx.font = `${fontSize}px Arial`;
    if (targetCtx.measureText(label).width <= maxWidth) return fontSize;
    fontSize -= 1;
  }

  return 0;
}

function fitImageToViewer() {
  if (!uploadedImage) return;

  const availableWidth = Math.max(1, viewer.clientWidth - RULER_WIDTH);
  const availableHeight = Math.max(1, viewer.clientHeight - RULER_HEIGHT);
  const fitZoom = Math.min(availableWidth / uploadedImage.width, availableHeight / uploadedImage.height);

  setZoom(fitZoom, { skipAnchor: true });
  resetViewerScroll();
}

function setZoom(nextZoom, options = {}) {
  const zoom = clampZoom(nextZoom);
  const previousZoom = currentZoom;
  const anchor = uploadedImage && !options.skipAnchor ? getZoomAnchor(options, previousZoom) : null;

  currentZoom = zoom;
  zoomInput.value = `${zoom}`;
  updateZoomLabel();
  updateZoomButtons();
  applyZoom();

  if (anchor) {
    viewer.scrollLeft = Math.max(0, anchor.imageX * currentZoom + RULER_WIDTH - anchor.localX);
    viewer.scrollTop = Math.max(0, anchor.imageY * currentZoom + RULER_HEIGHT - anchor.localY);
  }

  hideCoordinateTooltip();
  drawInteractiveOverlay();
  positionViewportOverlays();
  drawRulers();
}

function getZoomAnchor(options, previousZoom) {
  const viewerRect = viewer.getBoundingClientRect();
  const clientX = options.clientX ?? viewerRect.left + RULER_WIDTH + Math.max(0, viewer.clientWidth - RULER_WIDTH) / 2;
  const clientY = options.clientY ?? viewerRect.top + RULER_HEIGHT + Math.max(0, viewer.clientHeight - RULER_HEIGHT) / 2;
  const localX = clientX - viewerRect.left;
  const localY = clientY - viewerRect.top;
  const imageX = (viewer.scrollLeft + localX - RULER_WIDTH) / previousZoom;
  const imageY = (viewer.scrollTop + localY - RULER_HEIGHT) / previousZoom;

  return {
    imageX: clamp(imageX, 0, uploadedImage.width),
    imageY: clamp(imageY, 0, uploadedImage.height),
    localX,
    localY,
  };
}

function applyZoom() {
  if (!uploadedImage) return;

  const scaledWidth = uploadedImage.width * currentZoom;
  const scaledHeight = uploadedImage.height * currentZoom;

  imageStage.style.width = `${scaledWidth}px`;
  imageStage.style.height = `${scaledHeight}px`;

  canvas.style.width = `${scaledWidth}px`;
  canvas.style.height = `${scaledHeight}px`;
  overlayCanvas.style.width = `${scaledWidth}px`;
  overlayCanvas.style.height = `${scaledHeight}px`;
}

function resetViewerScroll() {
  viewer.scrollLeft = 0;
  viewer.scrollTop = 0;
  positionViewportOverlays();
}

function updateZoomLabel() {
  zoomValue.textContent = `${Math.round(currentZoom * 100)}%`;
}

function updatePresetButtons() {
  const tileWidth = Number(tileWidthInput.value);
  const tileHeight = Number(tileHeightInput.value);

  presetButtons.forEach((button) => {
    const size = Number(button.dataset.size);
    button.classList.toggle("is-active", tileWidth === size && tileHeight === size);
  });
}

function updateZoomButtons() {
  zoomButtons.forEach((button) => {
    const requestedZoom = button.dataset.zoom;
    button.classList.toggle("is-active", requestedZoom !== "fit" && Number(requestedZoom) === currentZoom);
  });
}

function clampZoom(value) {
  const min = Number(zoomInput.min);
  const max = Number(zoomInput.max);
  const rounded = Math.round(Number(value) * 100) / 100;

  return clamp(Number.isFinite(rounded) ? rounded : currentZoom, min, max);
}

function updateCoordinateTooltip(tile, pointer) {
  if (!tile || !pointer) {
    hideCoordinateTooltip();
    return;
  }

  coordinateTooltip.textContent = formatCoordinate(tile);
  coordinateTooltip.classList.add("is-visible");
  coordinateTooltip.setAttribute("aria-hidden", "false");

  const tooltipWidth = coordinateTooltip.offsetWidth;
  const tooltipHeight = coordinateTooltip.offsetHeight;
  const offset = 14;
  let x = pointer.x;
  let y = pointer.y;

  if (x + tooltipWidth + offset > imageStage.clientWidth) {
    x -= tooltipWidth + offset * 2;
  }

  if (y + tooltipHeight + offset > imageStage.clientHeight) {
    y -= tooltipHeight + offset * 2;
  }

  coordinateTooltip.style.left = `${Math.max(0, x)}px`;
  coordinateTooltip.style.top = `${Math.max(0, y)}px`;
}

function hideCoordinateTooltip() {
  coordinateTooltip.classList.remove("is-visible");
  coordinateTooltip.setAttribute("aria-hidden", "true");
}

function showCopyToast(message, pointer) {
  if (!pointer) return;

  copyToast.textContent = `Copied ${message}`;
  copyToast.style.left = `${clamp(pointer.x, 0, imageStage.clientWidth)}px`;
  copyToast.style.top = `${clamp(pointer.y, 0, imageStage.clientHeight)}px`;
  copyToast.classList.add("is-visible");
  copyToast.setAttribute("aria-hidden", "false");

  window.clearTimeout(copyToastTimer);
  copyToastTimer = window.setTimeout(hideCopyToast, 950);
}

function hideCopyToast() {
  copyToast.classList.remove("is-visible");
  copyToast.setAttribute("aria-hidden", "true");
  window.clearTimeout(copyToastTimer);
}

async function copyTileCoordinate(event) {
  if (!uploadedImage || suppressNextClick) return;

  const tile = getTileFromEvent(event);
  if (!tile) return;

  const coordinate = formatCoordinate(tile);
  const pointer = getPointerFromEvent(event);

  try {
    await writeClipboardText(coordinate);
    showCopyToast(coordinate, pointer);
    statusText.textContent = `Copied ${coordinate}.`;
  } catch {
    statusText.textContent = `Could not copy ${coordinate}.`;
  }
}

function writeClipboardText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  document.body.append(textArea);
  textArea.select();

  const copied = document.execCommand("copy");
  textArea.remove();

  return copied ? Promise.resolve() : Promise.reject();
}

function downloadCanvas() {
  if (!uploadedImage) return;

  const tileSize = getTileSize();
  if (!tileSize) return;

  const exportCanvas = document.createElement("canvas");
  const exportCtx = exportCanvas.getContext("2d");
  const showGrid = showGridInput.checked || !showLabelsInput.checked;
  const showLabel = showLabelsInput.checked || !showGridInput.checked;

  exportCanvas.width = uploadedImage.width;
  exportCanvas.height = uploadedImage.height;

  exportCtx.imageSmoothingEnabled = false;
  exportCtx.drawImage(uploadedImage, 0, 0);
  drawTileGrid(exportCtx, tileSize, {
    active: false,
    showGrid,
    showLabel,
    zoom: 1,
  });

  const link = document.createElement("a");
  link.download = "tileset-coordinate-overlay.png";
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
}

function drawRulers() {
  resizeRulerCanvas(topRuler, Math.max(0, viewer.clientWidth - RULER_WIDTH), RULER_HEIGHT);
  resizeRulerCanvas(leftRuler, RULER_WIDTH, Math.max(0, viewer.clientHeight - RULER_HEIGHT));
  positionViewportOverlays();

  const topCtx = topRuler.getContext("2d");
  const leftCtx = leftRuler.getContext("2d");

  drawRulerBackground(topCtx, topRuler.clientWidth, topRuler.clientHeight, "horizontal");
  drawRulerBackground(leftCtx, leftRuler.clientWidth, leftRuler.clientHeight, "vertical");

  if (!uploadedImage) return;

  const tileSize = getTileSize();
  if (!tileSize) return;

  drawTopRuler(topCtx, tileSize);
  drawLeftRuler(leftCtx, tileSize);
}

function drawRulerBackground(targetCtx, width, height, direction) {
  const dpr = window.devicePixelRatio || 1;

  targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  targetCtx.clearRect(0, 0, width, height);
  targetCtx.fillStyle = "rgba(12, 16, 22, 0.94)";
  targetCtx.fillRect(0, 0, width, height);
  targetCtx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  targetCtx.beginPath();

  if (direction === "horizontal") {
    targetCtx.moveTo(0, height - 0.5);
    targetCtx.lineTo(width, height - 0.5);
  } else {
    targetCtx.moveTo(width - 0.5, 0);
    targetCtx.lineTo(width - 0.5, height);
  }

  targetCtx.stroke();
}

function drawTopRuler(targetCtx, tileSize) {
  const width = topRuler.clientWidth;
  const tilePixelWidth = tileSize.tileWidth * currentZoom;
  const { columns } = getGridSize(tileSize);
  const tickEvery = Math.max(1, Math.ceil(4 / tilePixelWidth));
  const labelEvery = Math.max(tickEvery, Math.ceil(48 / tilePixelWidth));
  const firstTick = Math.max(0, Math.floor(viewer.scrollLeft / tilePixelWidth / tickEvery) * tickEvery);
  const lastTick = Math.min(columns, Math.ceil((viewer.scrollLeft + width) / tilePixelWidth));

  targetCtx.font = "10px Arial";
  targetCtx.textAlign = "left";
  targetCtx.textBaseline = "top";

  for (let x = firstTick; x <= lastTick; x += tickEvery) {
    const screenX = x * tilePixelWidth - viewer.scrollLeft;
    const isLabel = x % labelEvery === 0;

    targetCtx.strokeStyle = isLabel ? "rgba(255, 255, 255, 0.52)" : "rgba(255, 255, 255, 0.24)";
    targetCtx.beginPath();
    targetCtx.moveTo(Math.round(screenX) + 0.5, RULER_HEIGHT);
    targetCtx.lineTo(Math.round(screenX) + 0.5, isLabel ? 8 : 15);
    targetCtx.stroke();

    if (isLabel && screenX < width - 10) {
      targetCtx.fillStyle = "rgba(226, 235, 244, 0.86)";
      targetCtx.fillText(`${x}`, screenX + 3, 3);
    }
  }
}

function drawLeftRuler(targetCtx, tileSize) {
  const height = leftRuler.clientHeight;
  const tilePixelHeight = tileSize.tileHeight * currentZoom;
  const { rows } = getGridSize(tileSize);
  const tickEvery = Math.max(1, Math.ceil(4 / tilePixelHeight));
  const labelEvery = Math.max(tickEvery, Math.ceil(34 / tilePixelHeight));
  const firstTick = Math.max(0, Math.floor(viewer.scrollTop / tilePixelHeight / tickEvery) * tickEvery);
  const lastTick = Math.min(rows, Math.ceil((viewer.scrollTop + height) / tilePixelHeight));

  targetCtx.font = "10px Arial";
  targetCtx.textAlign = "left";
  targetCtx.textBaseline = "middle";

  for (let y = firstTick; y <= lastTick; y += tickEvery) {
    const screenY = y * tilePixelHeight - viewer.scrollTop;
    const isLabel = y % labelEvery === 0;

    targetCtx.strokeStyle = isLabel ? "rgba(255, 255, 255, 0.52)" : "rgba(255, 255, 255, 0.24)";
    targetCtx.beginPath();
    targetCtx.moveTo(RULER_WIDTH, Math.round(screenY) + 0.5);
    targetCtx.lineTo(isLabel ? 24 : 32, Math.round(screenY) + 0.5);
    targetCtx.stroke();

    if (isLabel && screenY < height - 5) {
      targetCtx.fillStyle = "rgba(226, 235, 244, 0.86)";
      targetCtx.fillText(`${y}`, 4, screenY + 1);
    }
  }
}

function resizeRulerCanvas(ruler, width, height) {
  const dpr = window.devicePixelRatio || 1;
  const displayWidth = Math.max(0, Math.floor(width));
  const displayHeight = Math.max(0, Math.floor(height));
  const pixelWidth = Math.max(1, Math.floor(displayWidth * dpr));
  const pixelHeight = Math.max(1, Math.floor(displayHeight * dpr));

  ruler.style.width = `${displayWidth}px`;
  ruler.style.height = `${displayHeight}px`;

  if (ruler.width !== pixelWidth || ruler.height !== pixelHeight) {
    ruler.width = pixelWidth;
    ruler.height = pixelHeight;
  }
}

function positionViewportOverlays() {
  const translate = `translate(${viewer.scrollLeft}px, ${viewer.scrollTop}px)`;

  topRuler.style.transform = translate;
  leftRuler.style.transform = translate;
  rulerCorner.style.transform = translate;
  dropMessage.style.left = `${viewer.scrollLeft + viewer.clientWidth / 2}px`;
  dropMessage.style.top = `${viewer.scrollTop + viewer.clientHeight / 2}px`;
}

function getTileFromEvent(event) {
  const tileSize = getTileSize();
  if (!uploadedImage || !tileSize) return null;

  const pointer = getPointerFromEvent(event);
  if (!pointer) return null;

  const imageX = pointer.x / currentZoom;
  const imageY = pointer.y / currentZoom;
  const { columns, rows } = getGridSize(tileSize);
  const tileX = Math.floor(imageX / tileSize.tileWidth);
  const tileY = Math.floor(imageY / tileSize.tileHeight);

  if (tileX < 0 || tileY < 0 || tileX >= columns || tileY >= rows) {
    return null;
  }

  return { x: tileX, y: tileY };
}

function getPointerFromEvent(event) {
  const rect = imageStage.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) return null;

  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

function getLastPointerForTile(tile) {
  const tileSize = getTileSize();
  if (!tileSize) return null;

  return {
    x: (tile.x * tileSize.tileWidth + tileSize.tileWidth / 2) * currentZoom,
    y: (tile.y * tileSize.tileHeight + tileSize.tileHeight / 2) * currentZoom,
  };
}

function getTileSize() {
  const tileWidth = Number(tileWidthInput.value);
  const tileHeight = Number(tileHeightInput.value);

  if (!Number.isFinite(tileWidth) || !Number.isFinite(tileHeight) || tileWidth <= 0 || tileHeight <= 0) {
    return null;
  }

  return { tileWidth, tileHeight };
}

function getGridSize(tileSize) {
  return {
    columns: Math.floor(uploadedImage.width / tileSize.tileWidth),
    rows: Math.floor(uploadedImage.height / tileSize.tileHeight),
  };
}

function formatCoordinate(tile) {
  switch (coordinateFormatSelect.value) {
    case "paren":
      return `(${tile.x}, ${tile.y})`;
    case "object":
      return `{ x: ${tile.x}, y: ${tile.y} }`;
    case "array":
      return `[${tile.x}, ${tile.y}]`;
    default:
      return `${tile.x},${tile.y}`;
  }
}

function tilesMatch(first, second) {
  if (!first || !second) return first === second;
  return first.x === second.x && first.y === second.y;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
