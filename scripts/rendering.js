// Canvas, overlay, zoom, ruler, and export rendering helpers.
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
