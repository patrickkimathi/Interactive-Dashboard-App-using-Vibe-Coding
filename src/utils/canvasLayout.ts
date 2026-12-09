import { ChartType, WidgetConfig } from '../types/dashboard';

export interface WidgetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}

export interface WidgetSizePreset {
  id: string;
  label: string;
  description: string;
  getSize: (canvasWidth: number, chartType: ChartType) => { width: number; height: number };
}

export const DEFAULT_CANVAS_WIDTH = 1224;
export const SNAP_GRID_SIZE = 8;
export const ALIGN_SNAP_THRESHOLD = 6;
export const CANVAS_LAYOUT_GAP = 16;

export function snapValue(val: number, gridSize: number = SNAP_GRID_SIZE): number {
  return Math.round(val / gridSize) * gridSize;
}

export function getMinWidgetSize(chartType: ChartType): {
  minWidth: number;
  minHeight: number;
} {
  if (chartType === 'kpi') {
    return { minWidth: 168, minHeight: 104 };
  }
  if (chartType === 'table' || chartType === 'heatmap') {
    return { minWidth: 260, minHeight: 192 };
  }
  return { minWidth: 220, minHeight: 184 };
}

export function getDefaultWidgetSize(
  chartType: ChartType,
  colSpan: 4 | 6 | 8 | 12 = 6,
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): { width: number; height: number } {
  const usable = Math.max(640, canvasWidth);
  const gap = CANVAS_LAYOUT_GAP;

  let width: number;
  if (colSpan >= 12) {
    width = usable;
  } else if (colSpan === 8) {
    width = Math.floor(((usable - gap * 2) * 2) / 3 + gap);
  } else if (colSpan === 6) {
    width = Math.floor((usable - gap) / 2);
  } else {
    width = Math.floor((usable - gap * 2) / 3);
  }

  const height =
    chartType === 'kpi'
      ? 128
      : chartType === 'table'
      ? 320
      : chartType === 'heatmap'
      ? 320
      : 304;

  const { minWidth, minHeight } = getMinWidgetSize(chartType);
  return {
    width: Math.max(minWidth, snapValue(width)),
    height: Math.max(minHeight, snapValue(height)),
  };
}

export function colSpanFromWidth(
  width: number,
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): 4 | 6 | 8 | 12 {
  const ratio = width / Math.max(640, canvasWidth);
  if (ratio >= 0.84) return 12;
  if (ratio >= 0.6) return 8;
  if (ratio >= 0.42) return 6;
  return 4;
}

export function hasExplicitGeometry(widget: WidgetConfig): boolean {
  return (
    typeof widget.x === 'number' &&
    Number.isFinite(widget.x) &&
    typeof widget.y === 'number' &&
    Number.isFinite(widget.y) &&
    typeof widget.width === 'number' &&
    Number.isFinite(widget.width) &&
    widget.width > 0 &&
    typeof widget.height === 'number' &&
    Number.isFinite(widget.height) &&
    widget.height > 0
  );
}

/**
 * Ensures every widget has valid freeform coordinates (x, y, width, height, zIndex).
 * Widgets that already have explicit coordinates retain them untouched.
 * Legacy/template widgets lacking coordinates are flowed cleanly into rows.
 */
export function normalizeWidgetsLayout(
  widgets: WidgetConfig[],
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): WidgetConfig[] {
  if (widgets.length === 0) return widgets;

  const usableWidth = Math.max(640, canvasWidth);
  const gap = CANVAS_LAYOUT_GAP;

  let maxBottomOfPositioned = 0;
  let maxZ = 0;
  for (const w of widgets) {
    if (typeof w.zIndex === 'number' && w.zIndex > maxZ) {
      maxZ = w.zIndex;
    }
    if (hasExplicitGeometry(w)) {
      maxBottomOfPositioned = Math.max(
        maxBottomOfPositioned,
        (w.y as number) + (w.height as number)
      );
    }
  }

  let cursorX = 0;
  let cursorY = maxBottomOfPositioned > 0 ? snapValue(maxBottomOfPositioned + gap) : 0;
  let rowMaxHeight = 0;

  return widgets.map((widget, index) => {
    if (hasExplicitGeometry(widget)) {
      const { minWidth, minHeight } = getMinWidgetSize(widget.chartType);
      return {
        ...widget,
        x: Math.max(0, Math.round(widget.x as number)),
        y: Math.max(0, Math.round(widget.y as number)),
        width: Math.max(minWidth, Math.round(widget.width as number)),
        height: Math.max(minHeight, Math.round(widget.height as number)),
        zIndex: typeof widget.zIndex === 'number' ? widget.zIndex : index + 1,
      };
    }

    const defSize = getDefaultWidgetSize(widget.chartType, widget.colSpan, usableWidth);
    const width = Math.min(usableWidth, defSize.width);
    const height = defSize.height;

    if (cursorX > 0 && cursorX + width > usableWidth + 4) {
      cursorX = 0;
      cursorY = snapValue(cursorY + rowMaxHeight + gap);
      rowMaxHeight = 0;
    }

    const x = snapValue(cursorX);
    const y = snapValue(cursorY);

    cursorX = x + width + gap;
    rowMaxHeight = Math.max(rowMaxHeight, height);
    maxZ = Math.max(maxZ + 1, index + 1);

    return {
      ...widget,
      x,
      y,
      width,
      height,
      zIndex: maxZ,
    };
  });
}

/**
 * Cleanly re-flows all widgets into tidy, non-overlapping rows while keeping
 * each visual's preferred width & height.
 */
export function tidyWidgetsLayout(
  widgets: WidgetConfig[],
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): WidgetConfig[] {
  if (widgets.length === 0) return widgets;

  const usableWidth = Math.max(640, canvasWidth);
  const gap = CANVAS_LAYOUT_GAP;

  // Sort top-to-bottom, then left-to-right so tidy preserves user's visual reading order
  const ordered = [...widgets].sort((a, b) => {
    const ay = a.y ?? 0;
    const by = b.y ?? 0;
    if (Math.abs(ay - by) > 48) return ay - by;
    return (a.x ?? 0) - (b.x ?? 0);
  });

  let cursorX = 0;
  let cursorY = 0;
  let rowMaxHeight = 0;

  return ordered.map((widget, idx) => {
    const { minWidth, minHeight } = getMinWidgetSize(widget.chartType);
    const def = getDefaultWidgetSize(widget.chartType, widget.colSpan, usableWidth);
    const rawWidth = widget.width ? Math.min(usableWidth, Math.max(minWidth, widget.width)) : def.width;
    const rawHeight = widget.height ? Math.max(minHeight, widget.height) : def.height;
    const width = snapValue(rawWidth);
    const height = snapValue(rawHeight);

    if (cursorX > 0 && cursorX + width > usableWidth + 4) {
      cursorX = 0;
      cursorY = snapValue(cursorY + rowMaxHeight + gap);
      rowMaxHeight = 0;
    }

    const x = snapValue(cursorX);
    const y = snapValue(cursorY);

    cursorX = x + width + gap;
    rowMaxHeight = Math.max(rowMaxHeight, height);

    return {
      ...widget,
      x,
      y,
      width,
      height,
      colSpan: colSpanFromWidth(width, usableWidth),
      zIndex: idx + 1,
    };
  });
}

/**
 * Places a newly added widget cleanly below or beside existing visuals without overlap.
 */
export function placeNewWidget(
  existingWidgets: WidgetConfig[],
  newWidget: WidgetConfig,
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): WidgetConfig {
  const normalized = normalizeWidgetsLayout(existingWidgets, canvasWidth);
  const usableWidth = Math.max(640, canvasWidth);
  const gap = CANVAS_LAYOUT_GAP;

  const def = getDefaultWidgetSize(newWidget.chartType, newWidget.colSpan, usableWidth);
  const { minWidth, minHeight } = getMinWidgetSize(newWidget.chartType);
  const width = Math.max(minWidth, Math.min(usableWidth, newWidget.width ?? def.width));
  const height = Math.max(minHeight, newWidget.height ?? def.height);

  const maxZ = normalized.reduce((acc, w) => Math.max(acc, w.zIndex || 0), 0);

  if (normalized.length === 0) {
    return {
      ...newWidget,
      x: 0,
      y: 0,
      width: snapValue(width),
      height: snapValue(height),
      colSpan: colSpanFromWidth(width, usableWidth),
      zIndex: 1,
    };
  }

  // Try placing beside the last row if it fits cleanly without overlap
  const lastRowY = normalized.reduce((maxY, w) => Math.max(maxY, w.y ?? 0), 0);
  const sameRowWidgets = normalized.filter((w) => Math.abs((w.y ?? 0) - lastRowY) <= 24);
  const rightMostEdge = sameRowWidgets.reduce(
    (maxRight, w) => Math.max(maxRight, (w.x ?? 0) + (w.width ?? 0)),
    0
  );

  if (rightMostEdge + gap + width <= usableWidth + 4) {
    return {
      ...newWidget,
      x: snapValue(rightMostEdge + gap),
      y: snapValue(lastRowY),
      width: snapValue(width),
      height: snapValue(height),
      colSpan: colSpanFromWidth(width, usableWidth),
      zIndex: maxZ + 1,
    };
  }

  // Otherwise place on a fresh row below the lowest visual
  const lowestBottom = normalized.reduce(
    (maxB, w) => Math.max(maxB, (w.y ?? 0) + (w.height ?? 0)),
    0
  );

  return {
    ...newWidget,
    x: 0,
    y: snapValue(lowestBottom + gap),
    width: snapValue(width),
    height: snapValue(height),
    colSpan: colSpanFromWidth(width, usableWidth),
    zIndex: maxZ + 1,
  };
}

/**
 * Places a duplicated widget offset slightly from its source so the user sees it clearly.
 */
export function placeDuplicatedWidget(
  existingWidgets: WidgetConfig[],
  sourceWidget: WidgetConfig,
  dupWidget: WidgetConfig,
  canvasWidth: number = DEFAULT_CANVAS_WIDTH
): WidgetConfig {
  const normalized = normalizeWidgetsLayout(existingWidgets, canvasWidth);
  const src = normalized.find((w) => w.id === sourceWidget.id) || sourceWidget;
  const maxZ = normalized.reduce((acc, w) => Math.max(acc, w.zIndex || 0), 0);
  const def = getDefaultWidgetSize(src.chartType, src.colSpan, canvasWidth);

  const width = src.width ?? def.width;
  const height = src.height ?? def.height;
  const nextX = Math.min(Math.max(0, canvasWidth - width), (src.x ?? 0) + 24);
  const nextY = (src.y ?? 0) + 24;

  return {
    ...dupWidget,
    x: snapValue(nextX),
    y: snapValue(nextY),
    width: snapValue(width),
    height: snapValue(height),
    zIndex: maxZ + 1,
  };
}

export function getNextZIndex(widgets: WidgetConfig[]): number {
  return widgets.reduce((max, w) => Math.max(max, w.zIndex || 0), 0) + 1;
}

export function getMinZIndex(widgets: WidgetConfig[]): number {
  const min = widgets.reduce((acc, w) => Math.min(acc, w.zIndex ?? 1), 1);
  return Math.max(0, min - 1);
}

/**
 * Computes snapped position and smart magnetic alignment guides when moving a visual.
 */
export function computeMovedRect(params: {
  startRect: WidgetRect;
  deltaX: number;
  deltaY: number;
  siblings: WidgetRect[];
  canvasWidth: number;
  snapToGrid: boolean;
}): { rect: WidgetRect; guides: AlignmentGuide[] } {
  const { startRect, deltaX, deltaY, siblings, canvasWidth, snapToGrid } = params;

  let x = Math.max(0, startRect.x + deltaX);
  let y = Math.max(0, startRect.y + deltaY);
  const width = startRect.width;
  const height = startRect.height;

  // Keep inside horizontal canvas bounds while still permitting wide canvases
  const maxX = Math.max(0, canvasWidth - width);
  if (canvasWidth >= width) {
    x = Math.min(maxX, x);
  }

  const guides: AlignmentGuide[] = [];
  let snappedX = false;
  let snappedY = false;

  // Magnetic vertical alignment (left, center, right) against sibling edges & canvas bounds
  const vTargets: Array<{ pos: number; minY: number; maxY: number }> = [
    { pos: 0, minY: 0, maxY: y + height },
    { pos: Math.round(canvasWidth / 2), minY: 0, maxY: y + height },
    { pos: canvasWidth, minY: 0, maxY: y + height },
  ];
  for (const s of siblings) {
    vTargets.push(
      { pos: s.x, minY: s.y, maxY: s.y + s.height },
      { pos: s.x + s.width / 2, minY: s.y, maxY: s.y + s.height },
      { pos: s.x + s.width, minY: s.y, maxY: s.y + s.height }
    );
  }

  let bestDx = ALIGN_SNAP_THRESHOLD + 1;
  let bestVGuide: AlignmentGuide | null = null;
  let candidateX = x;

  for (const t of vTargets) {
    const checks = [
      { edge: x, offset: 0 },
      { edge: x + width / 2, offset: -width / 2 },
      { edge: x + width, offset: -width },
    ];
    for (const c of checks) {
      const dist = Math.abs(c.edge - t.pos);
      if (dist <= ALIGN_SNAP_THRESHOLD && dist < bestDx) {
        bestDx = dist;
        candidateX = Math.max(0, Math.round(t.pos + c.offset));
        bestVGuide = {
          orientation: 'vertical',
          position: Math.round(t.pos),
          start: Math.min(y, t.minY),
          end: Math.max(y + height, t.maxY),
        };
      }
    }
  }

  if (bestVGuide) {
    x = candidateX;
    guides.push(bestVGuide);
    snappedX = true;
  }

  // Magnetic horizontal alignment (top, middle, bottom) against sibling edges
  const hTargets: Array<{ pos: number; minX: number; maxX: number }> = [
    { pos: 0, minX: 0, maxX: canvasWidth },
  ];
  for (const s of siblings) {
    hTargets.push(
      { pos: s.y, minX: s.x, maxX: s.x + s.width },
      { pos: s.y + s.height / 2, minX: s.x, maxX: s.x + s.width },
      { pos: s.y + s.height, minX: s.x, maxX: s.x + s.width }
    );
  }

  let bestDy = ALIGN_SNAP_THRESHOLD + 1;
  let bestHGuide: AlignmentGuide | null = null;
  let candidateY = y;

  for (const t of hTargets) {
    const checks = [
      { edge: y, offset: 0 },
      { edge: y + height / 2, offset: -height / 2 },
      { edge: y + height, offset: -height },
    ];
    for (const c of checks) {
      const dist = Math.abs(c.edge - t.pos);
      if (dist <= ALIGN_SNAP_THRESHOLD && dist < bestDy) {
        bestDy = dist;
        candidateY = Math.max(0, Math.round(t.pos + c.offset));
        bestHGuide = {
          orientation: 'horizontal',
          position: Math.round(t.pos),
          start: Math.min(x, t.minX),
          end: Math.max(x + width, t.maxX),
        };
      }
    }
  }

  if (bestHGuide) {
    y = candidateY;
    guides.push(bestHGuide);
    snappedY = true;
  }

  if (snapToGrid) {
    if (!snappedX) x = Math.max(0, snapValue(x));
    if (!snappedY) y = Math.max(0, snapValue(y));
  } else {
    x = Math.max(0, Math.round(x));
    y = Math.max(0, Math.round(y));
  }

  return {
    rect: { x, y, width: Math.round(width), height: Math.round(height) },
    guides,
  };
}

/**
 * Computes snapped dimensions and smart alignment guides for 8-point resizing.
 */
export function computeResizedRect(params: {
  startRect: WidgetRect;
  handle: ResizeHandle;
  deltaX: number;
  deltaY: number;
  chartType: ChartType;
  siblings: WidgetRect[];
  canvasWidth: number;
  snapToGrid: boolean;
  lockAspectRatio?: boolean;
}): { rect: WidgetRect; guides: AlignmentGuide[] } {
  const {
    startRect,
    handle,
    deltaX,
    deltaY,
    chartType,
    siblings,
    canvasWidth,
    snapToGrid,
    lockAspectRatio = false,
  } = params;

  const { minWidth, minHeight } = getMinWidgetSize(chartType);
  const startRight = startRect.x + startRect.width;
  const startBottom = startRect.y + startRect.height;

  let left = startRect.x;
  let top = startRect.y;
  let right = startRight;
  let bottom = startBottom;

  const movingWest = handle.includes('w');
  const movingEast = handle.includes('e');
  const movingNorth = handle.includes('n');
  const movingSouth = handle.includes('s');

  if (movingEast) {
    right = Math.max(left + minWidth, startRight + deltaX);
  }
  if (movingWest) {
    left = Math.min(right - minWidth, Math.max(0, startRect.x + deltaX));
  }
  if (movingSouth) {
    bottom = Math.max(top + minHeight, startBottom + deltaY);
  }
  if (movingNorth) {
    top = Math.min(bottom - minHeight, Math.max(0, startRect.y + deltaY));
  }

  // Optional aspect ratio preservation
  if (lockAspectRatio && startRect.height > 0 && startRect.width > 0) {
    const aspect = startRect.width / startRect.height;
    if ((movingEast || movingWest) && (movingNorth || movingSouth)) {
      const nextW = right - left;
      const nextH = Math.max(minHeight, nextW / aspect);
      if (movingNorth) {
        top = Math.max(0, bottom - nextH);
      } else {
        bottom = top + nextH;
      }
    } else if (movingEast || movingWest) {
      const nextW = right - left;
      bottom = top + Math.max(minHeight, nextW / aspect);
    } else if (movingNorth || movingSouth) {
      const nextH = bottom - top;
      right = left + Math.max(minWidth, nextH * aspect);
    }
  }

  const guides: AlignmentGuide[] = [];
  let snappedXEdge = false;
  let snappedYEdge = false;

  // Snap moving horizontal edges (left or right) to sibling edges or canvas bounds
  if (movingEast || movingWest) {
    const vTargets: Array<{ pos: number; minY: number; maxY: number }> = [
      { pos: 0, minY: 0, maxY: bottom },
      { pos: canvasWidth, minY: 0, maxY: bottom },
    ];
    for (const s of siblings) {
      vTargets.push(
        { pos: s.x, minY: s.y, maxY: s.y + s.height },
        { pos: s.x + s.width, minY: s.y, maxY: s.y + s.height }
      );
    }

    const activeEdge = movingEast ? right : left;
    let bestDist = ALIGN_SNAP_THRESHOLD + 1;
    let bestPos: number | null = null;
    let bestGuide: AlignmentGuide | null = null;

    for (const t of vTargets) {
      const dist = Math.abs(activeEdge - t.pos);
      if (dist <= ALIGN_SNAP_THRESHOLD && dist < bestDist) {
        bestDist = dist;
        bestPos = t.pos;
        bestGuide = {
          orientation: 'vertical',
          position: Math.round(t.pos),
          start: Math.min(top, t.minY),
          end: Math.max(bottom, t.maxY),
        };
      }
    }

    if (bestPos !== null && bestGuide) {
      if (movingEast && bestPos - left >= minWidth) {
        right = bestPos;
        guides.push(bestGuide);
        snappedXEdge = true;
      } else if (movingWest && right - bestPos >= minWidth) {
        left = Math.max(0, bestPos);
        guides.push(bestGuide);
        snappedXEdge = true;
      }
    }
  }

  // Snap moving vertical edges (top or bottom) to sibling edges
  if (movingNorth || movingSouth) {
    const hTargets: Array<{ pos: number; minX: number; maxX: number }> = [
      { pos: 0, minX: 0, maxX: canvasWidth },
    ];
    for (const s of siblings) {
      hTargets.push(
        { pos: s.y, minX: s.x, maxX: s.x + s.width },
        { pos: s.y + s.height, minX: s.x, maxX: s.x + s.width }
      );
    }

    const activeEdge = movingSouth ? bottom : top;
    let bestDist = ALIGN_SNAP_THRESHOLD + 1;
    let bestPos: number | null = null;
    let bestGuide: AlignmentGuide | null = null;

    for (const t of hTargets) {
      const dist = Math.abs(activeEdge - t.pos);
      if (dist <= ALIGN_SNAP_THRESHOLD && dist < bestDist) {
        bestDist = dist;
        bestPos = t.pos;
        bestGuide = {
          orientation: 'horizontal',
          position: Math.round(t.pos),
          start: Math.min(left, t.minX),
          end: Math.max(right, t.maxX),
        };
      }
    }

    if (bestPos !== null && bestGuide) {
      if (movingSouth && bestPos - top >= minHeight) {
        bottom = bestPos;
        guides.push(bestGuide);
        snappedYEdge = true;
      } else if (movingNorth && bottom - bestPos >= minHeight) {
        top = Math.max(0, bestPos);
        guides.push(bestGuide);
        snappedYEdge = true;
      }
    }
  }

  if (snapToGrid) {
    if (movingEast && !snappedXEdge) {
      right = Math.max(left + minWidth, snapValue(right));
    }
    if (movingWest && !snappedXEdge) {
      left = Math.min(right - minWidth, Math.max(0, snapValue(left)));
    }
    if (movingSouth && !snappedYEdge) {
      bottom = Math.max(top + minHeight, snapValue(bottom));
    }
    if (movingNorth && !snappedYEdge) {
      top = Math.min(bottom - minHeight, Math.max(0, snapValue(top)));
    }
  }

  // Clamp right edge gently to canvas width when resizing east
  if (movingEast && canvasWidth >= left + minWidth) {
    right = Math.min(canvasWidth, right);
  }

  const finalWidth = Math.max(minWidth, Math.round(right - left));
  const finalHeight = Math.max(minHeight, Math.round(bottom - top));

  return {
    rect: {
      x: Math.max(0, Math.round(left)),
      y: Math.max(0, Math.round(top)),
      width: finalWidth,
      height: finalHeight,
    },
    guides,
  };
}

export const WIDGET_SIZE_PRESETS: WidgetSizePreset[] = [
  {
    id: 'compact',
    label: 'Compact',
    description: 'Compact KPI or small card',
    getSize: (_canvasWidth, chartType) =>
      chartType === 'kpi' ? { width: 240, height: 120 } : { width: 320, height: 224 },
  },
  {
    id: 'third',
    label: '1/3',
    description: 'One-third canvas width',
    getSize: (canvasWidth, chartType) => getDefaultWidgetSize(chartType, 4, canvasWidth),
  },
  {
    id: 'half',
    label: '1/2',
    description: 'Half canvas width',
    getSize: (canvasWidth, chartType) => getDefaultWidgetSize(chartType, 6, canvasWidth),
  },
  {
    id: 'two_thirds',
    label: '2/3',
    description: 'Two-thirds canvas width',
    getSize: (canvasWidth, chartType) => getDefaultWidgetSize(chartType, 8, canvasWidth),
  },
  {
    id: 'full',
    label: 'Full',
    description: 'Full canvas width',
    getSize: (canvasWidth, chartType) => getDefaultWidgetSize(chartType, 12, canvasWidth),
  },
];
