// Selection summaries and generated code helpers.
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
