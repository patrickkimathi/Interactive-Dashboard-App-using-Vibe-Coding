import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  WidgetConfig,
  DataRecord,
  ColumnMeta,
  ChartType,
  DateGranularity,
  Measure,
} from '../types/dashboard';
import {
  DASHBOARD_TEMPLATES,
  DashboardTemplateId,
} from '../utils/dashboardTemplates';
import {
  WidgetRect,
  ResizeHandle,
  AlignmentGuide,
  DEFAULT_CANVAS_WIDTH,
  normalizeWidgetsLayout,
  computeMovedRect,
  computeResizedRect,
} from '../utils/canvasLayout';
import { WidgetCard } from './WidgetCard';
import {
  Plus,
  BarChart3,
  Sparkles,
  X,
  Info,
  Magnet,
  LayoutGrid,
} from 'lucide-react';

interface WidgetGridProps {
  widgets: WidgetConfig[];
  records: DataRecord[];
  columns: ColumnMeta[];
  measures?: Measure[];
  selectedWidgetId?: string | null;
  activeTemplateId?: DashboardTemplateId | null;
  onSelectWidget?: (widgetId: string | null) => void;
  onEditWidget: (widget: WidgetConfig) => void;
  onRenameWidgetTitle: (widgetId: string, newTitle: string) => void;
  onUpdateWidgetGeometry: (
    widgetId: string,
    patch: Partial<WidgetRect> & { lockAspectRatio?: boolean }
  ) => void;
  onAutoTidyLayout: (canvasWidth: number) => void;
  onBringToFront: (widgetId: string) => void;
  onSendToBack: (widgetId: string) => void;
  onDeleteWidget: (widgetId: string) => void;
  onDuplicateWidget: (widget: WidgetConfig) => void;
  onQuickChartTypeChange: (widgetId: string, newType: ChartType) => void;
  onDateGranularityChange: (widgetId: string, granularity: DateGranularity) => void;
  onFilterSelect?: (dimension: string, value: string) => void;
  onApplyTemplate: (templateId: DashboardTemplateId, canvasWidth?: number) => void;
  onAddWidget: () => void;
}

interface ActiveInteraction {
  widgetId: string;
  mode: 'move' | 'resize';
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  startRect: WidgetRect;
  chartType: ChartType;
  lockAspectRatio?: boolean;
}

export const WidgetGrid: React.FC<WidgetGridProps> = ({
  widgets,
  records,
  columns,
  measures = [],
  selectedWidgetId,
  activeTemplateId,
  onSelectWidget,
  onEditWidget,
  onRenameWidgetTitle,
  onUpdateWidgetGeometry,
  onAutoTidyLayout,
  onBringToFront,
  onSendToBack,
  onDeleteWidget,
  onDuplicateWidget,
  onQuickChartTypeChange,
  onDateGranularityChange,
  onFilterSelect,
  onApplyTemplate,
  onAddWidget,
}) => {
  const [showTip, setShowTip] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [canvasWidth, setCanvasWidth] = useState<number>(DEFAULT_CANVAS_WIDTH);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);

  // 60fps transient drag/resize state (single Undo/Redo commit on pointerup)
  const [activeInteraction, setActiveInteraction] = useState<ActiveInteraction | null>(null);
  const [previewRect, setPreviewRect] = useState<WidgetRect | null>(null);
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const previewRectRef = useRef<WidgetRect | null>(null);

  // Measure actual canvas container width responsively
  useEffect(() => {
    const el = canvasContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const measured = Math.floor(el.clientWidth);
      if (measured > 320) {
        setCanvasWidth(measured);
      }
    };

    updateWidth();
    const observer = new ResizeObserver(() => updateWidth());
    observer.observe(el);
    return () => observer.disconnect();
  }, [widgets.length]);

  // Normalize layout deterministically so legacy/template visuals always have clean pixel coordinates
  const normalizedWidgets = useMemo(
    () => normalizeWidgetsLayout(widgets, canvasWidth),
    [widgets, canvasWidth]
  );

  // Pointer move / up lifecycle for smooth 60fps move and 8-point resize
  useEffect(() => {
    if (!activeInteraction) return;

    const siblings: WidgetRect[] = normalizedWidgets
      .filter((w) => w.id !== activeInteraction.widgetId)
      .map((w) => ({
        x: w.x ?? 0,
        y: w.y ?? 0,
        width: w.width ?? 360,
        height: w.height ?? 280,
      }));

    const handlePointerMove = (e: PointerEvent) => {
      const deltaX = e.clientX - activeInteraction.startClientX;
      const deltaY = e.clientY - activeInteraction.startClientY;
      const effectiveSnap = snapToGrid && !e.altKey;

      if (activeInteraction.mode === 'move') {
        const result = computeMovedRect({
          startRect: activeInteraction.startRect,
          deltaX,
          deltaY,
          siblings,
          canvasWidth,
          snapToGrid: effectiveSnap,
        });
        previewRectRef.current = result.rect;
        setPreviewRect(result.rect);
        setAlignmentGuides(result.guides);
      } else if (activeInteraction.handle) {
        const result = computeResizedRect({
          startRect: activeInteraction.startRect,
          handle: activeInteraction.handle,
          deltaX,
          deltaY,
          chartType: activeInteraction.chartType,
          siblings,
          canvasWidth,
          snapToGrid: effectiveSnap,
          lockAspectRatio: activeInteraction.lockAspectRatio || e.shiftKey,
        });
        previewRectRef.current = result.rect;
        setPreviewRect(result.rect);
        setAlignmentGuides(result.guides);
      }
    };

    const handlePointerUp = () => {
      const finalRect = previewRectRef.current;
      const startRect = activeInteraction.startRect;
      const targetId = activeInteraction.widgetId;

      setActiveInteraction(null);
      setPreviewRect(null);
      setAlignmentGuides([]);
      previewRectRef.current = null;

      if (
        finalRect &&
        (finalRect.x !== startRect.x ||
          finalRect.y !== startRect.y ||
          finalRect.width !== startRect.width ||
          finalRect.height !== startRect.height)
      ) {
        onUpdateWidgetGeometry(targetId, finalRect);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.body.style.userSelect = '';
    };
  }, [activeInteraction, normalizedWidgets, canvasWidth, snapToGrid, onUpdateWidgetGeometry]);

  const handleStartMove = (widgetId: string, e: React.PointerEvent) => {
    const w = normalizedWidgets.find((item) => item.id === widgetId);
    if (!w) return;
    e.preventDefault();
    onSelectWidget?.(widgetId);
    const startRect: WidgetRect = {
      x: w.x ?? 0,
      y: w.y ?? 0,
      width: w.width ?? 360,
      height: w.height ?? 280,
    };
    previewRectRef.current = startRect;
    setPreviewRect(startRect);
    setActiveInteraction({
      widgetId,
      mode: 'move',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect,
      chartType: w.chartType,
      lockAspectRatio: w.lockAspectRatio,
    });
  };

  const handleStartResize = (
    widgetId: string,
    handle: ResizeHandle,
    e: React.PointerEvent
  ) => {
    const w = normalizedWidgets.find((item) => item.id === widgetId);
    if (!w) return;
    e.preventDefault();
    onSelectWidget?.(widgetId);
    const startRect: WidgetRect = {
      x: w.x ?? 0,
      y: w.y ?? 0,
      width: w.width ?? 360,
      height: w.height ?? 280,
    };
    previewRectRef.current = startRect;
    setPreviewRect(startRect);
    setActiveInteraction({
      widgetId,
      mode: 'resize',
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect,
      chartType: w.chartType,
      lockAspectRatio: w.lockAspectRatio,
    });
  };

  // Auto-expand canvas height & width safely to fit all placed visuals
  const { canvasHeight, requiredCanvasWidth } = useMemo(() => {
    let maxBottom = 560;
    let maxRight = canvasWidth;
    for (const w of normalizedWidgets) {
      const r =
        activeInteraction?.widgetId === w.id && previewRect
          ? previewRect
          : {
              x: w.x ?? 0,
              y: w.y ?? 0,
              width: w.width ?? 360,
              height: w.height ?? 280,
            };
      maxBottom = Math.max(maxBottom, r.y + r.height + 64);
      maxRight = Math.max(maxRight, r.x + r.width);
    }
    return { canvasHeight: maxBottom, requiredCanvasWidth: maxRight };
  }, [normalizedWidgets, activeInteraction, previewRect, canvasWidth]);

  if (widgets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-14 px-4 border border-dashed border-[#D2D0CE] rounded-md bg-[#FAF9F8]/70 text-center min-h-[380px]">
        <div className="w-11 h-11 rounded-md bg-white border border-[#E1DFDD] flex items-center justify-center text-[#E05E10] mb-3">
          <BarChart3 className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-[#252423]">
          Start with a 1-click Instant Layout or build your own chart
        </h3>
        <p className="text-xs text-[#605E5C] mt-1 max-w-md mb-5">
          Pick a template below to generate ready-made KPIs and charts for your dataset, or add a single visual from scratch.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-3xl w-full mb-5">
          {DASHBOARD_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl.id, canvasWidth)}
              className="p-3 bg-white hover:border-[#E05E10] border border-[#E1DFDD] rounded-md text-left transition-all hover:shadow-xs cursor-pointer"
            >
              <div className="text-xs font-semibold text-[#252423] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#E05E10] shrink-0" />
                <span>{tpl.name}</span>
              </div>
              <p className="text-[11px] text-[#605E5C] mt-1 leading-snug">
                {tpl.description}
              </p>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onAddWidget}
          className="px-4 py-2 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-semibold rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Custom Chart</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 flex-1 flex flex-col">
      {/* One-Click Auto-Dashboard Template & Canvas Layout Strip (excluded from PDF/PNG/Print) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EDEBE9] no-export"
        data-no-export="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#605E5C] flex items-center gap-1 mr-1">
            <Sparkles className="w-3.5 h-3.5 text-[#E05E10]" />
            <span>Instant Layouts:</span>
          </span>
          {DASHBOARD_TEMPLATES.map((tpl) => {
            const isActive = activeTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                title={tpl.description}
                onClick={() => onApplyTemplate(tpl.id, canvasWidth)}
                className={`px-2.5 py-1 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#FFF3EB] border-[#E05E10] text-[#E05E10] font-semibold'
                    : 'bg-[#FAF9F8] border-[#E1DFDD] text-[#3B3A39] hover:bg-white hover:border-[#E05E10]/60'
                }`}
              >
                {tpl.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSnapToGrid((prev) => !prev)}
            title={
              snapToGrid
                ? 'Snap to 8px grid is ON (hold Alt while dragging to bypass)'
                : 'Snap to grid is OFF (click to enable 8px snapping)'
            }
            className={`px-2 py-1 rounded-sm text-[11px] font-medium border flex items-center gap-1 transition-colors cursor-pointer ${
              snapToGrid
                ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                : 'bg-[#FAF9F8] border-[#E1DFDD] text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <button
            type="button"
            onClick={() => onAutoTidyLayout(canvasWidth)}
            title="Auto-arrange all visuals cleanly without overlap"
            className="px-2 py-1 rounded-sm text-[11px] font-medium bg-[#FAF9F8] hover:bg-white border border-[#E1DFDD] hover:border-[#C8C6C4] text-[#3B3A39] flex items-center gap-1 transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-3 h-3 text-[#605E5C]" />
            <span className="hidden sm:inline">Auto-Tidy</span>
          </button>

          <button
            type="button"
            onClick={onAddWidget}
            className="px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#E05E10] hover:bg-[#C24D0A] text-white flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Chart</span>
          </button>
        </div>
      </div>

      {/* Dismissible Contextual Hint */}
      {showTip && (
        <div
          className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#FAF9F8] border border-[#EDEBE9] rounded-sm text-[11px] text-[#605E5C] no-export"
          data-no-export="true"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
            <span className="truncate">
              Drag any visual header to position freely · Drag corners or edges to custom resize · Click the size icon or Visualizations pane to enter exact px
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowTip(false)}
            title="Dismiss tip"
            className="p-0.5 text-[#8A8886] hover:text-[#252423] shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Freeform 2D Power BI Report Canvas */}
      <div
        ref={canvasContainerRef}
        className="relative w-full flex-1 overflow-x-auto"
        onClick={() => onSelectWidget?.(null)}
      >
        <div
          className="relative"
          style={{
            minHeight: `${canvasHeight}px`,
            minWidth:
              requiredCanvasWidth > canvasWidth
                ? `${requiredCanvasWidth + 16}px`
                : '100%',
          }}
        >
          {/* Dynamic Magnetic Alignment Hairlines (visible strictly during drag/resize) */}
          {alignmentGuides.map((guide, idx) =>
            guide.orientation === 'vertical' ? (
              <div
                key={`v-${idx}`}
                data-no-export="true"
                className="no-export pointer-events-none absolute z-[950] w-[1px] bg-[#E05E10]/85"
                style={{
                  left: `${guide.position}px`,
                  top: `${Math.max(0, guide.start - 12)}px`,
                  height: `${Math.max(24, guide.end - guide.start + 24)}px`,
                }}
              />
            ) : (
              <div
                key={`h-${idx}`}
                data-no-export="true"
                className="no-export pointer-events-none absolute z-[950] h-[1px] bg-[#E05E10]/85"
                style={{
                  top: `${guide.position}px`,
                  left: `${Math.max(0, guide.start - 12)}px`,
                  width: `${Math.max(24, guide.end - guide.start + 24)}px`,
                }}
              />
            )
          )}

          {/* Positioned Freeform Visual Cards */}
          {normalizedWidgets.map((widget, idx) => {
            const isInteractingThis = activeInteraction?.widgetId === widget.id;
            const resolvedRect: WidgetRect =
              isInteractingThis && previewRect
                ? previewRect
                : {
                    x: widget.x ?? 0,
                    y: widget.y ?? 0,
                    width: widget.width ?? 360,
                    height: widget.height ?? 280,
                  };

            return (
              <WidgetCard
                key={widget.id}
                widget={widget}
                rect={resolvedRect}
                zIndex={widget.zIndex ?? idx + 1}
                canvasWidth={canvasWidth}
                records={records}
                columns={columns}
                measures={measures}
                isSelected={selectedWidgetId === widget.id}
                interactionMode={isInteractingThis ? activeInteraction.mode : null}
                onSelect={(id) => onSelectWidget?.(id)}
                onEdit={onEditWidget}
                onRenameTitle={onRenameWidgetTitle}
                onStartMove={handleStartMove}
                onStartResize={handleStartResize}
                onUpdateGeometry={onUpdateWidgetGeometry}
                onBringToFront={onBringToFront}
                onSendToBack={onSendToBack}
                onDelete={onDeleteWidget}
                onDuplicate={onDuplicateWidget}
                onQuickChartTypeChange={onQuickChartTypeChange}
                onDateGranularityChange={onDateGranularityChange}
                onFilterSelect={onFilterSelect}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
