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
