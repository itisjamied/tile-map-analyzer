const imageInput = document.querySelector("#imageInput");
const addFileBtn = document.querySelector("#addFileBtn");
const fileSlots = document.querySelectorAll("[data-file-slot]");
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
const codeOutput = document.querySelector("#codeOutput");
const addPartBtn = document.querySelector("#addPartBtn");
const clearPartsBtn = document.querySelector("#clearPartsBtn");
const partCount = document.querySelector("#partCount");
const assemblyPreview = document.querySelector("#assemblyPreview");
const assemblyList = document.querySelector("#assemblyList");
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
const AUTO_SCROLL_EDGE = 64;
const AUTO_SCROLL_MAX_SPEED = 24;
const idleHint = "No tile selected.";
const SEGMENT_COLORS = [
  {
    fill: "rgba(79, 216, 200, 0.22)",
    stroke: "rgba(120, 255, 232, 0.98)",
    label: "rgba(120, 255, 232, 0.98)",
  },
  {
    fill: "rgba(255, 115, 106, 0.22)",
    stroke: "rgba(255, 138, 130, 0.98)",
    label: "rgba(255, 138, 130, 0.98)",
  },
  {
    fill: "rgba(255, 202, 90, 0.24)",
    stroke: "rgba(255, 226, 162, 0.98)",
    label: "rgba(255, 226, 162, 0.98)",
  },
  {
    fill: "rgba(133, 153, 255, 0.22)",
    stroke: "rgba(166, 180, 255, 0.98)",
    label: "rgba(166, 180, 255, 0.98)",
  },
  {
    fill: "rgba(214, 119, 255, 0.2)",
    stroke: "rgba(228, 157, 255, 0.98)",
    label: "rgba(228, 157, 255, 0.98)",
  },
];

let uploadedImage = null;
let hoveredTile = null;
let currentZoom = Number(zoomInput.value);
let dragDepth = 0;
let copyToastTimer = null;
let isPanning = false;
let isSelecting = false;
let selectionMoved = false;
let panMoved = false;
let spacePressed = false;
let suppressNextClick = false;
let activeFileKey = "";
let recentFiles = [];
let selectedTiles = new Set();
let selectionPreviewTiles = new Set();
let assemblyParts = [];
let nextAssemblyPartId = 1;
let selectionStartTile = null;
let selectionPointer = null;
let selectionAutoScrollFrame = null;
let panStart = {
  x: 0,
  y: 0,
  scrollLeft: 0,
  scrollTop: 0,
};

imageInput.addEventListener("change", handleImageUpload);
addFileBtn.addEventListener("click", openImagePicker);
tileWidthInput.addEventListener("input", handleTileSizeChange);
tileHeightInput.addEventListener("input", handleTileSizeChange);
zoomInput.addEventListener("input", handleZoomInput);
showGridInput.addEventListener("change", drawInteractiveOverlay);
showLabelsInput.addEventListener("change", drawInteractiveOverlay);
coordinateFormatSelect.addEventListener("change", handleCoordinateFormatChange);
downloadBtn.addEventListener("click", downloadCanvas);
addPartBtn.addEventListener("click", addCurrentSelectionAsPart);
clearPartsBtn.addEventListener("click", clearAssemblyParts);
assemblyList.addEventListener("input", handleAssemblyListInput);
assemblyList.addEventListener("click", handleAssemblyListClick);
viewer.addEventListener("dragenter", handleDragEnter);
viewer.addEventListener("dragover", handleDragOver);
viewer.addEventListener("dragleave", handleDragLeave);
viewer.addEventListener("drop", handleDrop);
viewer.addEventListener("click", handleViewerClickToUpload);
viewer.addEventListener("keydown", handleViewerUploadKey);
viewer.addEventListener("wheel", handleViewerWheel, { passive: false });
viewer.addEventListener("scroll", handleViewerScroll);
imageStage.addEventListener("mousemove", handleStageMouseMove);
imageStage.addEventListener("mouseleave", handleStageMouseLeave);
imageStage.addEventListener("mousedown", handleStageMouseDown);
imageStage.addEventListener("click", handleStageClick);
imageStage.addEventListener("auxclick", preventMiddleClickScroll);
window.addEventListener("resize", handleViewportResize);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("blur", resetPanKeys);
presetButtons.forEach((button) => button.addEventListener("click", handlePresetClick));
zoomButtons.forEach((button) => button.addEventListener("click", handleZoomButtonClick));
fileSlots.forEach((button, index) => {
  button.addEventListener("click", () => handleFileSlotClick(index));
});

updateZoomLabel();
updatePresetButtons();
updateZoomButtons();
renderFileSlots();
drawRulers();
positionViewportOverlays();
updateSelectedPane();
renderAssemblyPanel();

function handleImageUpload(event) {
  const file = event.target.files[0];
  event.target.value = "";

  if (!file) return;

  loadImageFile(file);
}

function openImagePicker() {
  imageInput.click();
}

function handleViewerClickToUpload() {
  if (uploadedImage) return;

  openImagePicker();
}

function handleViewerUploadKey(event) {
  if (uploadedImage || (event.key !== "Enter" && event.key !== " ")) return;

  event.preventDefault();
  openImagePicker();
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
    clearSelection();
    clearAssemblyParts({ skipSelectionOutput: true });
    activeFileKey = getFileKey(file);
    rememberLoadedFile(file);
    viewer.classList.add("has-image");
    viewer.setAttribute("aria-label", "Tileset image viewer");
    hideCoordinateTooltip();
    hideCopyToast();
    sizeCanvases(img.width, img.height);
    drawImage();
    applyZoom();
    drawInteractiveOverlay();
    resetViewerScroll();
    drawRulers();
    updateSelectedPane();
    URL.revokeObjectURL(imageURL);
  };

  img.onerror = () => {
    URL.revokeObjectURL(imageURL);
    statusText.textContent = "Could not load that image.";
  };

  img.src = imageURL;
}

function handleFileSlotClick(index) {
  const item = recentFiles[index];

  if (!item) return;

  loadImageFile(item.file);
}

function rememberLoadedFile(file) {
  const key = getFileKey(file);
  const existingIndex = recentFiles.findIndex((item) => item.key === key);

  if (existingIndex >= 0) {
    const [existingItem] = recentFiles.splice(existingIndex, 1);
    recentFiles.unshift(existingItem);
  } else {
    recentFiles.unshift({
      key,
      file,
      name: file.name || "Untitled image",
      thumbnailURL: URL.createObjectURL(file),
    });
  }

  while (recentFiles.length > fileSlots.length) {
    const removedItem = recentFiles.pop();
    URL.revokeObjectURL(removedItem.thumbnailURL);
  }

  renderFileSlots();
}

function renderFileSlots() {
  fileSlots.forEach((button, index) => {
    const item = recentFiles[index];

    button.replaceChildren();
    button.classList.toggle("is-empty", !item);
    button.classList.toggle("is-active", Boolean(item && item.key === activeFileKey));
    button.disabled = !item;

    if (!item) {
      button.removeAttribute("title");
      button.setAttribute("aria-label", `Empty file slot ${index + 1}`);
      return;
    }

    const thumbnail = document.createElement("img");
    thumbnail.src = item.thumbnailURL;
    thumbnail.alt = "";

    button.append(thumbnail);
    button.title = item.name;
    button.setAttribute("aria-label", `Open ${item.name}`);
  });
}

function getFileKey(file) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function handleTileSizeChange() {
  hoveredTile = null;
  clearSelection();
  clearAssemblyParts({ skipSelectionOutput: true });
  hideCoordinateTooltip();
  updatePresetButtons();
  drawInteractiveOverlay();
  drawRulers();
  updateSelectedPane();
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

  updateSelectedPane();
}

function handleStageMouseMove(event) {
  if (!uploadedImage || isPanning || isSelecting) return;

  const tile = getTileFromEvent(event);
  const pointer = getPointerFromEvent(event);
  updateCoordinateTooltip(tile, pointer);

  if (tilesMatch(tile, hoveredTile)) return;

  hoveredTile = tile;
  drawInteractiveOverlay();
}

function handleStageMouseLeave() {
  if (!uploadedImage || isPanning || isSelecting) return;

  hoveredTile = null;
  hideCoordinateTooltip();
  drawInteractiveOverlay();
}

function handleStageMouseDown(event) {
  if (!uploadedImage) return;

  if (event.button === 1 || (spacePressed && event.button === 0)) {
    startPanning(event);
    return;
  }

  if (event.button === 0) {
    startSelecting(event);
  }
}

function handleStageClick(event) {
  if (!uploadedImage || suppressNextClick) {
    suppressNextClick = false;
    return;
  }

  const tile = getTileFromEvent(event);
  if (!tile) return;

  selectClickedTile(tile);
}

function startSelecting(event) {
  const tile = getTileFromEvent(event);
  if (!tile) return;

  event.preventDefault();

  isSelecting = true;
  selectionMoved = false;
  selectionStartTile = tile;
  selectionPointer = {
    clientX: event.clientX,
    clientY: event.clientY,
  };
  selectionPreviewTiles = new Set([getTileKey(tile)]);
  hoveredTile = tile;
  viewer.classList.add("is-selecting");
  drawInteractiveOverlay();

  window.addEventListener("mousemove", handleSelectionMove);
  window.addEventListener("mouseup", stopSelecting);
}

function handleSelectionMove(event) {
  if (!isSelecting || !selectionStartTile) return;

  event.preventDefault();
  selectionPointer = {
    clientX: event.clientX,
    clientY: event.clientY,
  };
  updateSelectionPreviewFromPoint(selectionPointer.clientX, selectionPointer.clientY);
}

function stopSelecting() {
  if (!isSelecting) return;

  if (selectionMoved && selectionPreviewTiles.size > 0) {
    selectedTiles = new Set(selectionPreviewTiles);
    updateSelectedPane();
  }

  isSelecting = false;
  selectionMoved = false;
  selectionStartTile = null;
  selectionPointer = null;
  selectionPreviewTiles = new Set();
  viewer.classList.remove("is-selecting");
  stopSelectionAutoScroll();
  drawInteractiveOverlay();
  window.removeEventListener("mousemove", handleSelectionMove);
  window.removeEventListener("mouseup", stopSelecting);

  if (suppressNextClick) {
    window.setTimeout(() => {
      suppressNextClick = false;
    }, 0);
  }
}

function updateSelectionPreviewFromPoint(clientX, clientY) {
  const tile = getTileFromClientPoint(clientX, clientY, { clampToImage: true });
  if (!tile) return;

  selectionPreviewTiles = getTilesInRectangle(selectionStartTile, tile);
  selectionMoved = selectionPreviewTiles.size > 1 || !tilesMatch(selectionStartTile, tile);
  hoveredTile = tile;
  hideCoordinateTooltip();
  drawInteractiveOverlay();

  if (selectionMoved) {
    suppressNextClick = true;
    startSelectionAutoScroll();
  }
}

function startSelectionAutoScroll() {
  if (selectionAutoScrollFrame !== null) return;

  selectionAutoScrollFrame = window.requestAnimationFrame(runSelectionAutoScroll);
}

function stopSelectionAutoScroll() {
  if (selectionAutoScrollFrame === null) return;

  window.cancelAnimationFrame(selectionAutoScrollFrame);
  selectionAutoScrollFrame = null;
}

function runSelectionAutoScroll() {
  selectionAutoScrollFrame = null;

  if (!isSelecting || !selectionPointer) return;

  const delta = getSelectionAutoScrollDelta(selectionPointer.clientX, selectionPointer.clientY);

  if (delta.x !== 0 || delta.y !== 0) {
    const previousLeft = viewer.scrollLeft;
    const previousTop = viewer.scrollTop;

    viewer.scrollLeft += delta.x;
    viewer.scrollTop += delta.y;

    if (viewer.scrollLeft !== previousLeft || viewer.scrollTop !== previousTop) {
      updateSelectionPreviewFromPoint(selectionPointer.clientX, selectionPointer.clientY);
    }
  }

  startSelectionAutoScroll();
}

function getSelectionAutoScrollDelta(clientX, clientY) {
  const rect = viewer.getBoundingClientRect();

  return {
    x: getAxisAutoScrollDelta(clientX, rect.left, rect.right),
    y: getAxisAutoScrollDelta(clientY, rect.top, rect.bottom),
  };
}

function getAxisAutoScrollDelta(position, start, end) {
  if (position < start + AUTO_SCROLL_EDGE) {
    return -getAutoScrollSpeed(start + AUTO_SCROLL_EDGE - position);
  }

  if (position > end - AUTO_SCROLL_EDGE) {
    return getAutoScrollSpeed(position - (end - AUTO_SCROLL_EDGE));
  }

  return 0;
}

function getAutoScrollSpeed(distance) {
  const intensity = clamp(distance / AUTO_SCROLL_EDGE, 0, 1.8);

  return Math.ceil(intensity * AUTO_SCROLL_MAX_SPEED);
}

function selectClickedTile(tile) {
  const key = getTileKey(tile);
  const isSelected = selectedTiles.has(key);

  if (selectedTiles.size > 1 && isSelected) {
    selectedTiles.delete(key);
  } else if (!isSelected || selectedTiles.size !== 1) {
    selectedTiles = new Set([key]);
  }

  updateSelectedPane();
  drawInteractiveOverlay();
}

function clearSelection() {
  selectedTiles = new Set();
  selectionPreviewTiles = new Set();
  selectionStartTile = null;
  selectionPointer = null;
  isSelecting = false;
  selectionMoved = false;
  stopSelectionAutoScroll();
  viewer.classList.remove("is-selecting");
  updateSelectedPane();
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
  renderAssemblyPreview();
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
  stopSelecting();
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

  if (assemblyParts.length > 0) {
    drawAssemblyPartSources(overlayCtx, tileSize, currentZoom);
  }

  if (selectedTiles.size > 0) {
    drawSelectionTiles(overlayCtx, selectedTiles, tileSize, {
      fillStyle: "rgba(79, 216, 200, 0.18)",
      strokeStyle: "rgba(120, 255, 232, 0.98)",
      zoom: currentZoom,
    });
    drawSelectionSegments(overlayCtx, selectedTiles, tileSize, currentZoom);
  }

  if (selectionPreviewTiles.size > 0 && isSelecting) {
    drawSelectionTiles(overlayCtx, selectionPreviewTiles, tileSize, {
      fillStyle: "rgba(255, 202, 90, 0.18)",
      strokeStyle: "rgba(255, 226, 162, 0.98)",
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

function drawSelectionTiles(targetCtx, tileKeys, tileSize, options) {
  const { tileWidth, tileHeight } = tileSize;
  const zoom = options.zoom || 1;
  const edgeWidth = Math.max(1 / zoom, Math.min(tileWidth, tileHeight, 2.5 / zoom));
  const keys = tileKeys instanceof Set ? tileKeys : new Set(tileKeys);

  targetCtx.save();
  targetCtx.fillStyle = options.fillStyle;

  keys.forEach((key) => {
    const tile = getTileFromKey(key);
    targetCtx.fillRect(tile.x * tileWidth, tile.y * tileHeight, tileWidth, tileHeight);
  });

  targetCtx.strokeStyle = options.strokeStyle;
  targetCtx.lineWidth = edgeWidth;
  targetCtx.lineCap = "square";
  targetCtx.beginPath();

  keys.forEach((key) => {
    const tile = getTileFromKey(key);
    const x = tile.x * tileWidth;
    const y = tile.y * tileHeight;
    const right = x + tileWidth;
    const bottom = y + tileHeight;

    if (!keys.has(getTileKey({ x: tile.x, y: tile.y - 1 }))) {
      targetCtx.moveTo(x, y + edgeWidth / 2);
      targetCtx.lineTo(right, y + edgeWidth / 2);
    }

    if (!keys.has(getTileKey({ x: tile.x + 1, y: tile.y }))) {
      targetCtx.moveTo(right - edgeWidth / 2, y);
      targetCtx.lineTo(right - edgeWidth / 2, bottom);
    }

    if (!keys.has(getTileKey({ x: tile.x, y: tile.y + 1 }))) {
      targetCtx.moveTo(right, bottom - edgeWidth / 2);
      targetCtx.lineTo(x, bottom - edgeWidth / 2);
    }

    if (!keys.has(getTileKey({ x: tile.x - 1, y: tile.y }))) {
      targetCtx.moveTo(x + edgeWidth / 2, bottom);
      targetCtx.lineTo(x + edgeWidth / 2, y);
    }
  });

  targetCtx.stroke();
  targetCtx.restore();
}

function drawSelectionSegments(targetCtx, tileKeys, tileSize, zoom) {
  const tiles = Array.from(tileKeys).map(getTileFromKey);
  if (tiles.length <= 1) return;

  const bounds = getSelectionBounds(tiles);
  const fullRectangle = tiles.length === bounds.width * bounds.height;
  if (fullRectangle) return;

  const rects = decomposeSelectionIntoRects(tiles, bounds);
  if (rects.length <= 1) return;

  rects.forEach((rect, index) => {
    const color = SEGMENT_COLORS[index % SEGMENT_COLORS.length];
    drawSegmentRect(targetCtx, rect, bounds, tileSize, zoom, color, index + 1);
  });
}

function drawAssemblyPartSources(targetCtx, tileSize, zoom) {
  assemblyParts.forEach((part, index) => {
    const color = getPartColor(index);
    const tileKeys = new Set(part.tiles.map(getTileKey));
    drawSelectionTiles(targetCtx, tileKeys, tileSize, {
      fillStyle: color.fill,
      strokeStyle: color.stroke,
      zoom,
    });
    drawPartSourceLabel(targetCtx, part, index + 1, tileSize, color.label);
  });
}

function drawPartSourceLabel(targetCtx, part, label, tileSize, color) {
  const { tileWidth, tileHeight } = tileSize;
  const x = part.bounds.x * tileWidth;
  const y = part.bounds.y * tileHeight;
  const width = part.bounds.width * tileWidth;
  const height = part.bounds.height * tileHeight;

  drawSegmentLabel(targetCtx, label, x, y, width, height, tileSize, color);
}

function drawSegmentRect(targetCtx, rect, bounds, tileSize, zoom, color, label) {
  const { tileWidth, tileHeight } = tileSize;
  const edgeWidth = Math.max(1 / zoom, Math.min(tileWidth, tileHeight, 2.2 / zoom));
  const x = (bounds.x + rect.x) * tileWidth;
  const y = (bounds.y + rect.y) * tileHeight;
  const width = rect.width * tileWidth;
  const height = rect.height * tileHeight;

  targetCtx.save();
  targetCtx.fillStyle = color.fill;
  targetCtx.strokeStyle = color.stroke;
  targetCtx.lineWidth = edgeWidth;
  targetCtx.fillRect(x, y, width, height);
  targetCtx.strokeRect(
    x + edgeWidth / 2,
    y + edgeWidth / 2,
    Math.max(0, width - edgeWidth),
    Math.max(0, height - edgeWidth)
  );
  drawSegmentLabel(targetCtx, label, x, y, width, height, tileSize, color.label);
  targetCtx.restore();
}

function drawSegmentLabel(targetCtx, label, x, y, width, height, tileSize, color) {
  const text = `${label}`;
  const fontSize = Math.min(16, Math.max(8, Math.min(tileSize.tileWidth, tileSize.tileHeight) * 0.58));
  const padding = Math.max(2, fontSize * 0.28);
  targetCtx.font = `${fontSize}px Arial`;
  const labelWidth = Math.max(fontSize + padding * 2, targetCtx.measureText(text).width + padding * 2);
  const labelHeight = fontSize + padding * 2;

  if (width < labelWidth * 0.72 || height < labelHeight * 0.72) return;

  targetCtx.textAlign = "center";
  targetCtx.textBaseline = "middle";
  targetCtx.fillStyle = "rgba(8, 10, 14, 0.82)";
  targetCtx.fillRect(x + padding, y + padding, labelWidth, labelHeight);
  targetCtx.strokeStyle = color;
  targetCtx.lineWidth = Math.max(1, fontSize * 0.08);
  targetCtx.strokeRect(x + padding, y + padding, labelWidth, labelHeight);
  targetCtx.fillStyle = color;
  targetCtx.fillText(text, x + padding + labelWidth / 2, y + padding + labelHeight / 2);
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

function hideCopyToast() {
  copyToast.classList.remove("is-visible");
  copyToast.setAttribute("aria-hidden", "true");
  window.clearTimeout(copyToastTimer);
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

function updateSelectedPane() {
  if (!uploadedImage) {
    setSelectionOutput("No image selected.", "Load an image, then select tiles to generate code.");
    updateAssemblyButtonState();
    return;
  }

  const tiles = getSortedSelectedTiles();

  if (tiles.length === 0) {
    setSelectionOutput(idleHint, getCurrentCodeOutput("Select tiles to generate code."));
    updateAssemblyButtonState();
    return;
  }

  const bounds = getSelectionBounds(tiles);
  const excludedTiles = getExcludedTiles(tiles, bounds);
  const fullRectangle = tiles.length === bounds.width * bounds.height;
  let summary = [];

  if (tiles.length === 1) {
    const [tile] = tiles;
    summary = [
      `Source tile x ${tile.x}, y ${tile.y}.`,
      "Area selected: 1 tile wide by 1 tile tall.",
      `Included: ${formatTileList(tiles)}.`,
      "Excluded: none.",
    ];
  } else if (fullRectangle) {
    summary = [
      `Origin tile x ${bounds.x}, y ${bounds.y}.`,
      `Area selected: ${bounds.width} tiles wide by ${bounds.height} tiles tall.`,
      `Included: every tile from x ${bounds.x}-${bounds.x + bounds.width - 1} and y ${bounds.y}-${bounds.y + bounds.height - 1}.`,
      "Excluded: none.",
    ];
  } else {
    summary = [
      `Origin tile x ${bounds.x}, y ${bounds.y}.`,
      `Area bounds: ${bounds.width} tiles wide by ${bounds.height} tiles tall.`,
      `Included: ${formatTileList(tiles)}.`,
      `Excluded inside bounds: ${formatTileListWithLocalOffsets(excludedTiles, bounds)}.`,
    ];
  }

  const summaryText = summary.join("\n");
  setSelectionOutput(summaryText, getCurrentCodeOutput(generateSelectionCode(tiles, bounds, fullRectangle)));
  updateAssemblyButtonState();
}

function getCurrentCodeOutput(selectionCode) {
  return assemblyParts.length > 0 ? generateAssemblyCode() : selectionCode;
}

function setSelectionOutput(summary, code) {
  statusText.textContent = summary;
  statusText.title = summary;

  if (!codeOutput) return;

  codeOutput.textContent = code;
  codeOutput.title = code;
}

function addCurrentSelectionAsPart() {
  if (!uploadedImage || selectedTiles.size === 0) return;

  const tiles = getSortedSelectedTiles();
  const bounds = getSelectionBounds(tiles);

  assemblyParts.push({
    id: nextAssemblyPartId,
    tiles: tiles.map((tile) => ({ ...tile })),
    bounds: { ...bounds },
    offsetX: 0,
    offsetY: 0,
  });

  nextAssemblyPartId += 1;
  renderAssemblyPanel();
  updateSelectedPane();
  drawInteractiveOverlay();
}

function clearAssemblyParts(options = {}) {
  assemblyParts = [];
  nextAssemblyPartId = 1;
  renderAssemblyPanel();
  drawInteractiveOverlay();

  if (!options.skipSelectionOutput) {
    updateSelectedPane();
  }
}

function handleAssemblyListInput(event) {
  if (!(event.target instanceof Element)) return;

  const input = event.target.closest("[data-part-offset]");
  if (!input) return;

  const part = getAssemblyPartById(Number(input.dataset.partId));
  if (!part) return;

  const value = Number(input.value);
  const property = input.dataset.partOffset === "x" ? "offsetX" : "offsetY";
  part[property] = Number.isFinite(value) ? Math.trunc(value) : 0;

  renderAssemblyPreview();
  updateSelectedPane();
}

function handleAssemblyListClick(event) {
  if (!(event.target instanceof Element)) return;

  const removeButton = event.target.closest("[data-remove-part]");
  if (!removeButton) return;

  removeAssemblyPart(Number(removeButton.dataset.removePart));
}

function removeAssemblyPart(partId) {
  assemblyParts = assemblyParts.filter((part) => part.id !== partId);
  renderAssemblyPanel();
  updateSelectedPane();
  drawInteractiveOverlay();
}

function getAssemblyPartById(partId) {
  return assemblyParts.find((part) => part.id === partId);
}

function renderAssemblyPanel() {
  updateAssemblyButtonState();
  renderAssemblyPreview();
  renderAssemblyList();
}

function updateAssemblyButtonState() {
  addPartBtn.disabled = !uploadedImage || selectedTiles.size === 0;
  clearPartsBtn.disabled = assemblyParts.length === 0;
  partCount.textContent = `${assemblyParts.length} ${assemblyParts.length === 1 ? "part" : "parts"}`;
}

function renderAssemblyPreview() {
  assemblyPreview.replaceChildren();
  assemblyPreview.classList.toggle("is-empty", assemblyParts.length === 0);

  if (assemblyParts.length === 0) {
    assemblyPreview.textContent = "No parts";
    return;
  }

  const layout = getAssemblyLayout();
  if (!layout) return;

  if (layout.width * layout.height > 1800) {
    assemblyPreview.textContent = `${assemblyParts.length} parts`;
    return;
  }

  const previewCanvas = createAssemblyPreviewCanvas(layout);
  assemblyPreview.append(previewCanvas);
}

function createAssemblyPreviewCanvas(layout) {
  const tileSize = getTileSize();
  const previewCanvas = document.createElement("canvas");
  const previewCtx = previewCanvas.getContext("2d");
  const width = layout.width * tileSize.tileWidth;
  const height = layout.height * tileSize.tileHeight;

  previewCanvas.className = "assembly-preview-canvas";
  previewCanvas.width = width;
  previewCanvas.height = height;
  const displaySize = getAssemblyPreviewDisplaySize(width, height);
  previewCanvas.style.width = `${displaySize.width}px`;
  previewCanvas.style.height = `${displaySize.height}px`;
  previewCanvas.title = `${layout.width}x${layout.height} tile assembly`;
  previewCtx.imageSmoothingEnabled = false;
  previewCtx.clearRect(0, 0, width, height);

  assemblyParts.forEach((part, partIndex) => {
    drawAssemblyPartPreview(previewCtx, part, partIndex, layout, tileSize);
  });

  return previewCanvas;
}

function getAssemblyPreviewDisplaySize(width, height) {
  const maxWidth = Math.max(48, assemblyPreview.clientWidth - 18);
  const maxHeight = Math.max(48, assemblyPreview.clientHeight - 18);
  const scale = Math.min(maxWidth / width, maxHeight / height, 4);

  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

function drawAssemblyPartPreview(targetCtx, part, partIndex, layout, tileSize) {
  const color = getPartColor(partIndex);
  const { tileWidth, tileHeight } = tileSize;

  part.tiles.forEach((tile) => {
    const targetX = (part.offsetX + tile.x - part.bounds.x - layout.minX) * tileWidth;
    const targetY = (part.offsetY + tile.y - part.bounds.y - layout.minY) * tileHeight;

    targetCtx.drawImage(
      uploadedImage,
      tile.x * tileWidth,
      tile.y * tileHeight,
      tileWidth,
      tileHeight,
      targetX,
      targetY,
      tileWidth,
      tileHeight
    );
  });

  drawAssemblyPartPreviewOutline(targetCtx, part, layout, tileSize, color.stroke);
}

function drawAssemblyPartPreviewOutline(targetCtx, part, layout, tileSize, strokeStyle) {
  const { tileWidth, tileHeight } = tileSize;
  const keys = new Set(part.tiles.map((tile) => {
    const x = part.offsetX + tile.x - part.bounds.x;
    const y = part.offsetY + tile.y - part.bounds.y;

    return getTileKey({ x, y });
  }));

  targetCtx.save();
  targetCtx.strokeStyle = strokeStyle;
  targetCtx.lineWidth = Math.max(1, Math.min(tileWidth, tileHeight) * 0.08);
  targetCtx.lineCap = "square";
  targetCtx.beginPath();

  keys.forEach((key) => {
    const tile = getTileFromKey(key);
    const x = (tile.x - layout.minX) * tileWidth;
    const y = (tile.y - layout.minY) * tileHeight;
    const right = x + tileWidth;
    const bottom = y + tileHeight;

    if (!keys.has(getTileKey({ x: tile.x, y: tile.y - 1 }))) {
      targetCtx.moveTo(x, y + targetCtx.lineWidth / 2);
      targetCtx.lineTo(right, y + targetCtx.lineWidth / 2);
    }

    if (!keys.has(getTileKey({ x: tile.x + 1, y: tile.y }))) {
      targetCtx.moveTo(right - targetCtx.lineWidth / 2, y);
      targetCtx.lineTo(right - targetCtx.lineWidth / 2, bottom);
    }

    if (!keys.has(getTileKey({ x: tile.x, y: tile.y + 1 }))) {
      targetCtx.moveTo(right, bottom - targetCtx.lineWidth / 2);
      targetCtx.lineTo(x, bottom - targetCtx.lineWidth / 2);
    }

    if (!keys.has(getTileKey({ x: tile.x - 1, y: tile.y }))) {
      targetCtx.moveTo(x + targetCtx.lineWidth / 2, bottom);
      targetCtx.lineTo(x + targetCtx.lineWidth / 2, y);
    }
  });

  targetCtx.stroke();
  targetCtx.restore();
}

function renderAssemblyList() {
  assemblyList.replaceChildren();

  assemblyParts.forEach((part, index) => {
    assemblyList.append(createAssemblyPartElement(part, index));
  });
}

function createAssemblyPartElement(part, index) {
  const color = getPartColor(index);
  const item = document.createElement("div");
  item.className = "assembly-part";

  const header = document.createElement("div");
  header.className = "assembly-part-header";

  const colorSwatch = document.createElement("span");
  colorSwatch.className = "part-color";
  colorSwatch.style.background = color.stroke;

  const title = document.createElement("span");
  title.className = "part-title";
  title.textContent = `Part ${index + 1}`;

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "secondary-action remove-part-btn";
  removeButton.textContent = "x";
  removeButton.dataset.removePart = `${part.id}`;
  removeButton.setAttribute("aria-label", `Remove Part ${index + 1}`);

  header.append(colorSwatch, title, removeButton);

  const meta = document.createElement("div");
  meta.className = "part-meta";
  meta.textContent = `source ${part.bounds.x},${part.bounds.y} | ${part.bounds.width}x${part.bounds.height} | ${part.tiles.length} tiles`;

  const offsets = document.createElement("div");
  offsets.className = "part-offsets";
  offsets.append(
    createPartOffsetInput(part, "x", part.offsetX, index),
    createPartOffsetInput(part, "y", part.offsetY, index)
  );

  item.append(header, meta, offsets);
  return item;
}

function createPartOffsetInput(part, axis, value, index) {
  const label = document.createElement("label");
  const labelText = document.createElement("span");
  const input = document.createElement("input");

  label.className = "offset-control";
  labelText.textContent = axis;
  input.type = "number";
  input.step = "1";
  input.value = `${value}`;
  input.dataset.partId = `${part.id}`;
  input.dataset.partOffset = axis;
  input.setAttribute("aria-label", `Part ${index + 1} ${axis} offset`);

  label.append(labelText, input);
  return label;
}

function getAssemblyLayout() {
  const cells = new Map();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  assemblyParts.forEach((part, partIndex) => {
    part.tiles.forEach((tile) => {
      const x = part.offsetX + tile.x - part.bounds.x;
      const y = part.offsetY + tile.y - part.bounds.y;

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      cells.set(getTileKey({ x, y }), { partIndex, tile });
    });
  });

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  return {
    cells,
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

function generateAssemblyCode() {
  const lines = ["function placeAssembly(layer, tileIndex, x, y) {"];

  assemblyParts.forEach((part, index) => {
    lines.push(`  // Part ${index + 1}: source ${part.bounds.x}, ${part.bounds.y}, ${part.bounds.width}x${part.bounds.height}`);
    formatCopyTileBlockRectsForPart(part).forEach((line) => {
      lines.push(`  ${line}`);
    });
  });

  lines.push("}");
  return lines.join("\n");
}

function formatCopyTileBlockRectsForPart(part) {
  return decomposeSelectionIntoRects(part.tiles, part.bounds).map((rect) => {
    const sourceX = part.bounds.x + rect.x;
    const sourceY = part.bounds.y + rect.y;
    const targetX = formatOffsetExpression("x", part.offsetX + rect.x);
    const targetY = formatOffsetExpression("y", part.offsetY + rect.y);

    return `copyTileBlock(layer, tileIndex, ${sourceX}, ${sourceY}, ${targetX}, ${targetY}, ${rect.width}, ${rect.height});`;
  });
}

function getSortedSelectedTiles() {
  return Array.from(selectedTiles)
    .map(getTileFromKey)
    .sort((a, b) => a.y - b.y || a.x - b.x);
}

function getSelectionBounds(tiles) {
  const xs = tiles.map((tile) => tile.x);
  const ys = tiles.map((tile) => tile.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  return {
    x,
    y,
    width: maxX - x + 1,
    height: maxY - y + 1,
  };
}

function getExcludedTiles(tiles, bounds) {
  const included = new Set(tiles.map(getTileKey));
  const excluded = [];

  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      const tile = { x, y };

      if (!included.has(getTileKey(tile))) {
        excluded.push(tile);
      }
    }
  }

  return excluded;
}

function formatTileList(tiles, limit = 24) {
  if (tiles.length === 0) return "none";

  const visibleTiles = tiles.slice(0, limit).map((tile) => `(${tile.x},${tile.y})`);
  const remaining = tiles.length - visibleTiles.length;

  return remaining > 0 ? `${visibleTiles.join(", ")} and ${remaining} more` : visibleTiles.join(", ");
}

function formatTileListWithLocalOffsets(tiles, bounds, limit = 12) {
  if (tiles.length === 0) return "none";

  const visibleTiles = tiles.slice(0, limit).map((tile) => {
    const localX = tile.x - bounds.x;
    const localY = tile.y - bounds.y;

    return `source (${tile.x},${tile.y}) / local (${localX},${localY})`;
  });
  const remaining = tiles.length - visibleTiles.length;

  return remaining > 0 ? `${visibleTiles.join(", ")} and ${remaining} more` : visibleTiles.join(", ");
}

function generateSelectionCode(tiles, bounds, fullRectangle) {
  if (fullRectangle) {
    return `copyTileBlock(layer, tileIndex, ${bounds.x}, ${bounds.y}, x, y, ${bounds.width}, ${bounds.height});`;
  }

  const blockCode = formatCopyTileBlockRects(decomposeSelectionIntoRects(tiles, bounds), bounds);
  const matrixName = "selectedTiles";
  const matrixCode = [
    `const ${matrixName} = ${formatTileMatrix(tiles, bounds)};`,
    "",
    `placeTileMatrix(layer, tileIndex, x, y, ${matrixName});`,
  ].join("\n");

  return blockCode.length <= matrixCode.length ? blockCode : matrixCode;
}

function formatCopyTileBlockRects(rects, bounds) {
  return rects.map((rect) => {
    const sourceX = bounds.x + rect.x;
    const sourceY = bounds.y + rect.y;
    const targetX = formatOffsetExpression("x", rect.x);
    const targetY = formatOffsetExpression("y", rect.y);

    return `copyTileBlock(layer, tileIndex, ${sourceX}, ${sourceY}, ${targetX}, ${targetY}, ${rect.width}, ${rect.height});`;
  }).join("\n");
}

function formatOffsetExpression(base, offset) {
  if (offset === 0) return base;

  return offset > 0 ? `${base} + ${offset}` : `${base} - ${Math.abs(offset)}`;
}

function getPartColor(index) {
  return SEGMENT_COLORS[index % SEGMENT_COLORS.length];
}

function decomposeSelectionIntoRects(tiles, bounds) {
  const selected = new Set(tiles.map((tile) => getTileKey({
    x: tile.x - bounds.x,
    y: tile.y - bounds.y,
  })));
  const covered = new Set();
  const rects = [];
  let nextCell = getNextUncoveredCell(selected, covered, bounds);

  while (nextCell) {
    const rect = findBestRectAtCell(nextCell, selected, covered, bounds);
    rects.push(rect);
    markRectCovered(rect, covered);
    nextCell = getNextUncoveredCell(selected, covered, bounds);
  }

  return rects;
}

function getNextUncoveredCell(selected, covered, bounds) {
  for (let y = 0; y < bounds.height; y++) {
    for (let x = 0; x < bounds.width; x++) {
      const key = getTileKey({ x, y });

      if (selected.has(key) && !covered.has(key)) {
        return { x, y };
      }
    }
  }

  return null;
}

function findBestRectAtCell(cell, selected, covered, bounds) {
  const maxWidth = getAvailableWidth(cell, selected, covered, bounds);
  let bestRect = {
    x: cell.x,
    y: cell.y,
    width: 1,
    height: 1,
  };
  let bestArea = 1;

  for (let width = 1; width <= maxWidth; width++) {
    const height = getAvailableHeight(cell, width, selected, covered, bounds);
    const area = width * height;

    if (area > bestArea || (area === bestArea && height > bestRect.height)) {
      bestArea = area;
      bestRect = {
        x: cell.x,
        y: cell.y,
        width,
        height,
      };
    }
  }

  return bestRect;
}

function getAvailableWidth(cell, selected, covered, bounds) {
  let width = 0;

  for (let x = cell.x; x < bounds.width; x++) {
    const key = getTileKey({ x, y: cell.y });

    if (!selected.has(key) || covered.has(key)) break;

    width += 1;
  }

  return width;
}

function getAvailableHeight(cell, width, selected, covered, bounds) {
  let height = 0;

  for (let y = cell.y; y < bounds.height; y++) {
    let rowFits = true;

    for (let x = cell.x; x < cell.x + width; x++) {
      const key = getTileKey({ x, y });

      if (!selected.has(key) || covered.has(key)) {
        rowFits = false;
        break;
      }
    }

    if (!rowFits) break;

    height += 1;
  }

  return height;
}

function markRectCovered(rect, covered) {
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      covered.add(getTileKey({ x, y }));
    }
  }
}

function formatTileMatrix(tiles, bounds) {
  const included = new Set(tiles.map(getTileKey));
  const rows = [];

  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    const row = [];

    for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
      const key = getTileKey({ x, y });
      row.push(included.has(key) ? `{ sourceX: ${x}, sourceY: ${y} }` : "null");
    }

    rows.push(`  [\n    ${row.join(",\n    ")}\n  ]`);
  }

  return `[\n${rows.join(",\n")}\n]`;
}

function getTilesInRectangle(startTile, endTile) {
  const minX = Math.min(startTile.x, endTile.x);
  const maxX = Math.max(startTile.x, endTile.x);
  const minY = Math.min(startTile.y, endTile.y);
  const maxY = Math.max(startTile.y, endTile.y);
  const keys = new Set();

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      keys.add(getTileKey({ x, y }));
    }
  }

  return keys;
}

function getTileKey(tile) {
  return `${tile.x},${tile.y}`;
}

function getTileFromKey(key) {
  const [x, y] = key.split(",").map(Number);
  return { x, y };
}

function getTileFromEvent(event) {
  return getTileFromClientPoint(event.clientX, event.clientY);
}

function getTileFromClientPoint(clientX, clientY, options = {}) {
  const tileSize = getTileSize();
  if (!uploadedImage || !tileSize) return null;

  const pointer = getPointerFromClientPoint(clientX, clientY);
  if (!pointer) return null;

  let imageX = pointer.x / currentZoom;
  let imageY = pointer.y / currentZoom;
  const { columns, rows } = getGridSize(tileSize);

  if (options.clampToImage) {
    const maxImageX = Math.max(0, columns * tileSize.tileWidth - 1);
    const maxImageY = Math.max(0, rows * tileSize.tileHeight - 1);

    imageX = clamp(imageX, 0, maxImageX);
    imageY = clamp(imageY, 0, maxImageY);
  }

  const tileX = Math.floor(imageX / tileSize.tileWidth);
  const tileY = Math.floor(imageY / tileSize.tileHeight);

  if (tileX < 0 || tileY < 0 || tileX >= columns || tileY >= rows) {
    return null;
  }

  return { x: tileX, y: tileY };
}

function getPointerFromEvent(event) {
  return getPointerFromClientPoint(event.clientX, event.clientY);
}

function getPointerFromClientPoint(clientX, clientY) {
  const rect = imageStage.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) return null;

  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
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
