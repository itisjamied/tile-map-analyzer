// Tile coordinate and small general-purpose helpers.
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
