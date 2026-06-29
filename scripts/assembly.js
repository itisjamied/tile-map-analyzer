// Multi-part assembly state UI and generated code helpers.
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
