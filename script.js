const imageInput = document.querySelector("#imageInput");
const tileWidthInput = document.querySelector("#tileWidth");
const tileHeightInput = document.querySelector("#tileHeight");
const zoomInput = document.querySelector("#zoomInput");
const zoomValue = document.querySelector("#zoomValue");
const showAllOverlaysInput = document.querySelector("#showAllOverlays");
const downloadBtn = document.querySelector("#downloadBtn");
const statusText = document.querySelector("#statusText");
const imageStage = document.querySelector("#imageStage");
const canvas = document.querySelector("#canvas");
const overlayCanvas = document.querySelector("#overlayCanvas");
const coordinateTooltip = document.querySelector("#coordinateTooltip");
const ctx = canvas.getContext("2d");
const overlayCtx = overlayCanvas.getContext("2d");

const idleHint = "Hover a tile to reveal its coordinate. Click a tile to copy it.";

let uploadedImage = null;
let hoveredTile = null;
let currentZoom = Number(zoomInput.value);

imageInput.addEventListener("change", handleImageUpload);
tileWidthInput.addEventListener("input", handleTileSizeChange);
tileHeightInput.addEventListener("input", handleTileSizeChange);
zoomInput.addEventListener("input", handleZoomChange);
showAllOverlaysInput.addEventListener("change", drawInteractiveOverlay);
downloadBtn.addEventListener("click", downloadCanvas);
imageStage.addEventListener("mousemove", handleStageMouseMove);
imageStage.addEventListener("mouseleave", handleStageMouseLeave);
imageStage.addEventListener("click", copyTileCoordinate);

updateZoomLabel();

function handleImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const imageURL = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {
    uploadedImage = img;
    hoveredTile = null;
    hideCoordinateTooltip();
    sizeCanvases(img.width, img.height);
    drawImage();
    applyZoom();
    drawInteractiveOverlay();
    statusText.textContent = idleHint;
    URL.revokeObjectURL(imageURL);
  };

  img.src = imageURL;
}

function handleTileSizeChange() {
  hoveredTile = null;
  hideCoordinateTooltip();
  drawInteractiveOverlay();
  statusText.textContent = uploadedImage ? idleHint : statusText.textContent;
}

function handleZoomChange() {
  currentZoom = Number(zoomInput.value);
  updateZoomLabel();
  hideCoordinateTooltip();
  applyZoom();
  drawInteractiveOverlay();
}

function handleStageMouseMove(event) {
  if (!uploadedImage) return;

  const tile = getTileFromEvent(event);
  const pointer = getPointerFromEvent(event);
  updateCoordinateTooltip(tile, pointer);

  if (tilesMatch(tile, hoveredTile)) return;

  hoveredTile = tile;
  drawInteractiveOverlay();
  statusText.textContent = tile ? `Tile ${tile.x},${tile.y} - click to copy.` : idleHint;
}

function handleStageMouseLeave() {
  if (!uploadedImage) return;

  hoveredTile = null;
  hideCoordinateTooltip();
  drawInteractiveOverlay();
  statusText.textContent = idleHint;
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

  if (showAllOverlaysInput.checked) {
    drawTileGrid(overlayCtx, tileSize, { active: false, zoom: currentZoom });
  }

  if (hoveredTile) {
    drawTileOverlay(overlayCtx, hoveredTile, tileSize, { active: true, zoom: currentZoom });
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
  const zoom = options.zoom || 1;
  const pixelX = tile.x * tileWidth;
  const pixelY = tile.y * tileHeight;
  const label = `${tile.x},${tile.y}`;

  targetCtx.save();
  targetCtx.fillStyle = active ? "rgba(49, 196, 255, 0.28)" : "rgba(255, 255, 255, 0.12)";
  targetCtx.strokeStyle = active ? "rgba(68, 221, 255, 0.95)" : "rgba(255, 255, 255, 0.58)";
  targetCtx.lineWidth = Math.min(tileWidth, tileHeight, Math.max(0.5, 1 / zoom));

  targetCtx.fillRect(pixelX, pixelY, tileWidth, tileHeight);
  targetCtx.strokeRect(
    pixelX + targetCtx.lineWidth / 2,
    pixelY + targetCtx.lineWidth / 2,
    Math.max(0, tileWidth - targetCtx.lineWidth),
    Math.max(0, tileHeight - targetCtx.lineWidth)
  );

  drawTileLabel(targetCtx, label, pixelX, pixelY, tileSize, active);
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

function updateZoomLabel() {
  zoomValue.textContent = `${Math.round(currentZoom * 100)}%`;
}

function updateCoordinateTooltip(tile, pointer) {
  if (!tile || !pointer) {
    hideCoordinateTooltip();
    return;
  }

  coordinateTooltip.textContent = `${tile.x},${tile.y}`;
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

async function copyTileCoordinate(event) {
  if (!uploadedImage) return;

  const tile = getTileFromEvent(event);
  if (!tile) return;

  const coordinate = `${tile.x},${tile.y}`;

  try {
    await writeClipboardText(coordinate);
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

  exportCanvas.width = uploadedImage.width;
  exportCanvas.height = uploadedImage.height;

  exportCtx.imageSmoothingEnabled = false;
  exportCtx.drawImage(uploadedImage, 0, 0);
  drawTileGrid(exportCtx, tileSize, { active: false, zoom: 1 });

  const link = document.createElement("a");
  link.download = "tileset-coordinate-overlay.png";
  link.href = exportCanvas.toDataURL("image/png");
  link.click();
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

function tilesMatch(first, second) {
  if (!first || !second) return first === second;
  return first.x === second.x && first.y === second.y;
}
