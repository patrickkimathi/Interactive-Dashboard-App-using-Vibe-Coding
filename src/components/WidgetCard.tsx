import React, { useState, useEffect } from 'react';
import {
  WidgetConfig,
  DataRecord,
  ColumnMeta,
  ChartType,
  DateGranularity,
  Measure,
} from '../types/dashboard';
import { ChartRenderer } from './charts/ChartRenderer';
import { aggregateWidgetData } from '../utils/dataEngine';
import { exportElementAsPNG, exportWidgetAsCSV } from '../utils/exportUtils';
import {
  WidgetRect,
  ResizeHandle,
  WIDGET_SIZE_PRESETS,
  getMinWidgetSize,
} from '../utils/canvasLayout';
import {
  MoreVertical,
  Edit2,
  Trash2,
  Copy,
  BarChart3,
  LineChart,
  PieChart,
  AreaChart,
  Image,
  FileSpreadsheet,
  Check,
  GripVertical,
  Scaling,
  Lock,
  Unlock,
  BringToFront,
  SendToBack,
} from 'lucide-react';

interface WidgetCardProps {
  widget: WidgetConfig;
  rect: WidgetRect;
  zIndex: number;
  canvasWidth: number;
  records: DataRecord[];
  columns: ColumnMeta[];
  measures?: Measure[];
  isSelected?: boolean;
  interactionMode?: 'move' | 'resize' | null;
  onSelect?: (widgetId: string) => void;
  onEdit: (widget: WidgetConfig) => void;
  onRenameTitle?: (widgetId: string, newTitle: string) => void;
  onStartMove: (widgetId: string, e: React.PointerEvent) => void;
  onStartResize: (widgetId: string, handle: ResizeHandle, e: React.PointerEvent) => void;
  onUpdateGeometry: (
    widgetId: string,
    patch: Partial<WidgetRect> & { lockAspectRatio?: boolean }
  ) => void;
  onBringToFront: (widgetId: string) => void;
  onSendToBack: (widgetId: string) => void;
  onDelete: (widgetId: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onQuickChartTypeChange: (widgetId: string, newType: ChartType) => void;
  onDateGranularityChange?: (widgetId: string, granularity: DateGranularity) => void;
  onFilterSelect?: (dimension: string, value: string) => void;
}

const GRANULARITY_OPTIONS: { id: DateGranularity; label: string }[] = [
  { id: 'day', label: 'D' },
  { id: 'week', label: 'W' },
  { id: 'month', label: 'M' },
  { id: 'quarter', label: 'Q' },
  { id: 'year', label: 'Y' },
];

const HANDLE_CONFIGS: Array<{
  handle: ResizeHandle;
  title: string;
  className: string;
  isCorner: boolean;
}> = [
  {
    handle: 'nw',
    title: 'Resize top-left corner',
    className: '-top-1.5 -left-1.5 w-3 h-3 cursor-nwse-resize',
    isCorner: true,
  },
  {
    handle: 'n',
    title: 'Resize top edge',
    className: '-top-1 left-1/2 -translate-x-1/2 w-7 h-2 cursor-ns-resize',
    isCorner: false,
  },
  {
    handle: 'ne',
    title: 'Resize top-right corner',
    className: '-top-1.5 -right-1.5 w-3 h-3 cursor-nesw-resize',
    isCorner: true,
  },
  {
    handle: 'e',
    title: 'Resize right edge',
    className: 'top-1/2 -translate-y-1/2 -right-1 w-2 h-7 cursor-ew-resize',
    isCorner: false,
  },
  {
    handle: 'se',
    title: 'Resize bottom-right corner',
    className: '-bottom-1.5 -right-1.5 w-3 h-3 cursor-nwse-resize',
    isCorner: true,
  },
  {
    handle: 's',
    title: 'Resize bottom edge',
    className: '-bottom-1 left-1/2 -translate-x-1/2 w-7 h-2 cursor-ns-resize',
    isCorner: false,
  },
  {
    handle: 'sw',
    title: 'Resize bottom-left corner',
    className: '-bottom-1.5 -left-1.5 w-3 h-3 cursor-nesw-resize',
    isCorner: true,
  },
  {
    handle: 'w',
    title: 'Resize left edge',
    className: 'top-1/2 -translate-y-1/2 -left-1 w-2 h-7 cursor-ew-resize',
    isCorner: false,
  },
];

export const WidgetCard: React.FC<WidgetCardProps> = ({
  widget,
  rect,
  zIndex,
  canvasWidth,
  records,
  columns,
  measures = [],
  isSelected = false,
  interactionMode = null,
  onSelect,
  onEdit,
  onRenameTitle,
  onStartMove,
  onStartResize,
  onUpdateGeometry,
  onBringToFront,
  onSendToBack,
  onDelete,
  onDuplicate,
  onQuickChartTypeChange,
  onDateGranularityChange,
  onFilterSelect,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [showSizePopover, setShowSizePopover] = useState(false);
  const [isExportingPNG, setIsExportingPNG] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(widget.title);

  // Local draft strings for exact dimension inputs so user can type freely
  const [wDraft, setWDraft] = useState(String(Math.round(rect.width)));
  const [hDraft, setHDraft] = useState(String(Math.round(rect.height)));
  const [xDraft, setXDraft] = useState(String(Math.round(rect.x)));
  const [yDraft, setYDraft] = useState(String(Math.round(rect.y)));

  useEffect(() => {
    setWDraft(String(Math.round(rect.width)));
    setHDraft(String(Math.round(rect.height)));
    setXDraft(String(Math.round(rect.x)));
    setYDraft(String(Math.round(rect.y)));
  }, [rect.width, rect.height, rect.x, rect.y]);

  useEffect(() => {
    if (!isSelected) {
      setShowSizePopover(false);
      setShowMenu(false);
    }
  }, [isSelected]);

  const dimCol = columns.find((c) => c.key === widget.dimension);
  const isDateAxisWidget =
    dimCol?.type === 'date' &&
    ['line', 'area', 'bar', 'stacked_bar'].includes(widget.chartType);

  const chartTypeIcons: { type: ChartType; label: string; icon: React.ReactNode }[] = [
    { type: 'bar', label: 'Bar', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { type: 'line', label: 'Line', icon: <LineChart className="w-3.5 h-3.5" /> },
    { type: 'area', label: 'Area', icon: <AreaChart className="w-3.5 h-3.5" /> },
    { type: 'donut', label: 'Donut', icon: <PieChart className="w-3.5 h-3.5" /> },
  ];

  const isInteracting = interactionMode !== null;
  const isCompactWidth = rect.width < 340;
  const { minWidth, minHeight } = getMinWidgetSize(widget.chartType);

  const handleCommitTitle = () => {
    setIsEditingTitle(false);
    const cleaned = titleDraft.trim();
    if (cleaned && cleaned !== widget.title && onRenameTitle) {
      onRenameTitle(widget.id, cleaned);
    } else {
      setTitleDraft(widget.title);
    }
  };

  const commitDimensionField = (field: 'width' | 'height' | 'x' | 'y', raw: string) => {
    const parsed = Math.round(Number(raw));
    if (!Number.isFinite(parsed)) {
      setWDraft(String(Math.round(rect.width)));
      setHDraft(String(Math.round(rect.height)));
      setXDraft(String(Math.round(rect.x)));
      setYDraft(String(Math.round(rect.y)));
      return;
    }

    if (field === 'width') {
      const nextW = Math.max(minWidth, Math.min(2400, parsed));
      if (widget.lockAspectRatio && rect.width > 0 && rect.height > 0) {
        const aspect = rect.width / rect.height;
        const nextH = Math.max(minHeight, Math.round(nextW / aspect));
        onUpdateGeometry(widget.id, { width: nextW, height: nextH });
      } else {
        onUpdateGeometry(widget.id, { width: nextW });
      }
    } else if (field === 'height') {
      const nextH = Math.max(minHeight, Math.min(1800, parsed));
      if (widget.lockAspectRatio && rect.width > 0 && rect.height > 0) {
        const aspect = rect.width / rect.height;
        const nextW = Math.max(minWidth, Math.round(nextH * aspect));
        onUpdateGeometry(widget.id, { width: nextW, height: nextH });
      } else {
        onUpdateGeometry(widget.id, { height: nextH });
      }
    } else if (field === 'x') {
      onUpdateGeometry(widget.id, { x: Math.max(0, parsed) });
    } else if (field === 'y') {
      onUpdateGeometry(widget.id, { y: Math.max(0, parsed) });
    }
  };

  const handleExportPNG = async () => {
    setIsExportingPNG(true);
    setShowMenu(false);
    const cardId = `widget-card-${widget.id}`;
    const safeName = widget.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const success = await exportElementAsPNG(cardId, `${safeName}_chart`);
    setIsExportingPNG(false);

    if (success) {
      setDownloadSuccess('PNG Exported');
      setTimeout(() => setDownloadSuccess(null), 2500);
    }
  };

  const handleExportCSV = () => {
    setShowMenu(false);
    const aggregated = aggregateWidgetData(records, widget, measures, columns);
    const safeName = widget.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    exportWidgetAsCSV(aggregated, widget, `${safeName}_aggregated.csv`);
    setDownloadSuccess('CSV Exported');
    setTimeout(() => setDownloadSuccess(null), 2500);
  };

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (isEditingTitle || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, [data-no-drag="true"]')) return;
    onStartMove(widget.id, e);
  };

  return (
    <div
      id={`widget-card-${widget.id}`}
      style={{
        position: 'absolute',
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        zIndex: isInteracting ? 900 : showMenu || showSizePopover ? 850 : zIndex,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(widget.id);
      }}
      className={`group/card bg-white rounded-md p-3.5 flex flex-col select-none ${
        isInteracting
          ? 'border border-[#E05E10] ring-2 ring-[#E05E10]/30 shadow-lg'
          : isSelected
          ? 'border border-[#E05E10] ring-2 ring-[#E05E10]/20 shadow-sm transition-shadow'
          : 'border border-[#E1DFDD] hover:border-[#C8C6C4] shadow-2xs transition-colors'
      }`}
    >
      {/* Live Floating Dimension / Position HUD (shown strictly while dragging or resizing) */}
      {isInteracting && (
        <div
          data-no-export="true"
          className="no-export pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 z-50 px-2 py-0.5 rounded-sm bg-[#252423] text-white text-[11px] font-mono tabular-nums whitespace-nowrap shadow-md"
        >
          {interactionMode === 'resize'
            ? `${Math.round(rect.width)} × ${Math.round(rect.height)} px`
            : `X: ${Math.round(rect.x)}, Y: ${Math.round(rect.y)} · ${Math.round(rect.width)} × ${Math.round(rect.height)}`}
        </div>
      )}

      {/* Widget Header (Drag surface to move freely on canvas) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className={`flex items-start justify-between gap-2 shrink-0 ${
          widget.chartType === 'kpi' ? 'mb-1.5' : 'mb-2.5'
        } ${isInteracting ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div className="flex items-start gap-1 min-w-0 flex-1">
          {/* Drag Grip Indicator */}
          <span
            title="Drag anywhere on canvas to reposition"
            className={`mt-0.5 text-[#C8C6C4] hover:text-[#605E5C] shrink-0 no-export transition-opacity ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100'
            }`}
            data-no-export="true"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {isEditingTitle ? (
                <input
                  type="text"
                  autoFocus
                  data-no-drag="true"
                  value={titleDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={handleCommitTitle}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitTitle();
                    if (e.key === 'Escape') {
                      setTitleDraft(widget.title);
                      setIsEditingTitle(false);
                    }
                  }}
                  className="w-full max-w-xs text-sm font-semibold text-[#252423] bg-[#FAF9F8] border border-[#E05E10] rounded-xs px-1.5 py-0.5 focus:outline-hidden"
                />
              ) : (
                <h3
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!onRenameTitle) return;
                    setTitleDraft(widget.title);
                    setIsEditingTitle(true);
                  }}
                  title="Double-click to rename · Drag header to move"
                  className="text-sm font-semibold text-[#252423] truncate tracking-tight hover:text-[#E05E10] transition-colors"
                >
                  {widget.title}
                </h3>
              )}
              {downloadSuccess && (
                <span className="text-[11px] text-[#107C10] font-mono flex items-center gap-1 shrink-0">
                  <Check className="w-3 h-3" />
                  {downloadSuccess}
                </span>
              )}
            </div>

            {widget.description && (
              <p className="text-xs text-[#605E5C] mt-0.5 line-clamp-1">
                {widget.description}
              </p>
            )}
          </div>
        </div>

        {/* Action Controls - subtle until hover or selection, excluded from PNG/PDF/Print */}
        <div
          className={`flex items-center gap-0.5 shrink-0 no-export transition-opacity ${
            isSelected || showMenu || showSizePopover
              ? 'opacity-100'
              : 'opacity-0 group-hover/card:opacity-100 focus-within:opacity-100'
          }`}
          data-no-export="true"
          data-no-drag="true"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Inline Date Granularity Selector */}
          {isDateAxisWidget && onDateGranularityChange && !isCompactWidth && (
            <div
              className="hidden sm:flex items-center bg-[#F3F2F1] p-0.5 rounded-sm border border-[#E1DFDD] mr-0.5"
              title="Time-Series Granularity"
            >
              {GRANULARITY_OPTIONS.map((g) => {
                const isActive = (widget.dateGranularity || 'raw') === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onDateGranularityChange(widget.id, isActive ? 'raw' : g.id)
                    }
                    title={`Group by ${g.id}`}
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-medium rounded-xs transition-colors ${
                      isActive
                        ? 'bg-[#E05E10] text-white'
                        : 'text-[#605E5C] hover:text-[#252423]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Chart Switcher */}
          {widget.chartType !== 'kpi' &&
            widget.chartType !== 'heatmap' &&
            widget.chartType !== 'scatter' &&
            !isCompactWidth && (
              <div className="hidden sm:flex items-center bg-[#F3F2F1] p-0.5 rounded-sm border border-[#E1DFDD] mr-0.5">
                {chartTypeIcons.map((ct) => (
                  <button
                    key={ct.type}
                    type="button"
                    onClick={() => onQuickChartTypeChange(widget.id, ct.type)}
                    title={`Switch to ${ct.label}`}
                    className={`p-1 rounded-xs transition-colors ${
                      widget.chartType === ct.type ||
                      (ct.type === 'bar' && widget.chartType === 'stacked_bar')
                        ? 'bg-white text-[#E05E10] shadow-2xs'
                        : 'text-[#605E5C] hover:text-[#252423]'
                    }`}
                  >
                    {ct.icon}
                  </button>
                ))}
              </div>
            )}

          {/* Inline Custom Dimensions Popover Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                onSelect?.(widget.id);
                setShowMenu(false);
                setShowSizePopover((prev) => !prev);
              }}
              title="Set exact Width, Height & Position (px)"
              className={`px-1.5 py-1 rounded-sm text-[10px] font-mono tabular-nums flex items-center gap-1 transition-colors ${
                showSizePopover
                  ? 'bg-[#FFF3EB] text-[#E05E10] border border-[#E05E10]/40'
                  : 'text-[#605E5C] hover:text-[#252423] hover:bg-[#F3F2F1]'
              }`}
            >
              <Scaling className="w-3.5 h-3.5" />
              {!isCompactWidth && (
                <span>
                  {Math.round(rect.width)}×{Math.round(rect.height)}
                </span>
              )}
            </button>

            {showSizePopover && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowSizePopover(false)}
                />
                <div
                  data-no-export="true"
                  className="no-export absolute right-0 top-full mt-1.5 w-60 bg-white border border-[#D2D0CE] rounded-sm shadow-xl p-3 z-30 text-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-[#EDEBE9] pb-1.5">
                    <span className="text-[11px] font-semibold text-[#252423]">
                      Size &amp; Position (px)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateGeometry(widget.id, {
                          lockAspectRatio: !widget.lockAspectRatio,
                        })
                      }
                      title={
                        widget.lockAspectRatio
                          ? 'Aspect ratio locked (click to unlock)'
                          : 'Lock aspect ratio'
                      }
                      className={`p-1 rounded-xs transition-colors ${
                        widget.lockAspectRatio
                          ? 'bg-[#FFF3EB] text-[#E05E10]'
                          : 'text-[#605E5C] hover:bg-[#F3F2F1]'
                      }`}
                    >
                      {widget.lockAspectRatio ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Width & Height Inputs */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="block text-[10px] font-semibold text-[#605E5C] mb-0.5">
                        Width
                      </span>
                      <input
                        type="number"
                        min={minWidth}
                        max={2400}
                        step={8}
                        value={wDraft}
                        onChange={(e) => setWDraft(e.target.value)}
                        onBlur={() => commitDimensionField('width', wDraft)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDimensionField('width', wDraft);
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-semibold text-[#605E5C] mb-0.5">
                        Height
                      </span>
                      <input
                        type="number"
                        min={minHeight}
                        max={1800}
                        step={8}
                        value={hDraft}
                        onChange={(e) => setHDraft(e.target.value)}
                        onBlur={() => commitDimensionField('height', hDraft)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDimensionField('height', hDraft);
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                      />
                    </label>
                  </div>

                  {/* X & Y Inputs */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="block text-[10px] font-semibold text-[#605E5C] mb-0.5">
                        X (Left)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={8}
                        value={xDraft}
                        onChange={(e) => setXDraft(e.target.value)}
                        onBlur={() => commitDimensionField('x', xDraft)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDimensionField('x', xDraft);
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                      />
                    </label>
                    <label className="block">
                      <span className="block text-[10px] font-semibold text-[#605E5C] mb-0.5">
                        Y (Top)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={8}
                        value={yDraft}
                        onChange={(e) => setYDraft(e.target.value)}
                        onBlur={() => commitDimensionField('y', yDraft)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitDimensionField('y', yDraft);
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                      />
                    </label>
                  </div>

                  {/* Quick Size Presets */}
                  <div className="pt-1 border-t border-[#EDEBE9]">
                    <div className="text-[10px] font-semibold text-[#605E5C] mb-1.5">
                      Quick Sizes
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {WIDGET_SIZE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => {
                            const nextSize = preset.getSize(canvasWidth, widget.chartType);
                            onUpdateGeometry(widget.id, nextSize);
                          }}
                          className="py-1 px-1 text-[10px] font-medium bg-[#FAF9F8] hover:bg-[#FFF3EB] hover:text-[#E05E10] hover:border-[#E05E10] border border-[#E1DFDD] rounded-xs text-[#3B3A39] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Edit Button */}
          <button
            type="button"
            onClick={() => onEdit(widget)}
            title="Configure Visual"
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#E05E10] hover:bg-[#F3F2F1] transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          {/* Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowSizePopover(false);
                setShowMenu(!showMenu);
              }}
              title="More options & export"
              className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#F3F2F1] transition-colors"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {showMenu && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setShowMenu(false)}
                />
                <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-[#D2D0CE] rounded-sm shadow-lg py-1 z-30 text-xs">
                  <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                    Export Visual
                  </div>

                  <button
                    type="button"
                    onClick={handleExportPNG}
                    disabled={isExportingPNG}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <Image className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>Download as PNG</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#107C10]" />
                    <span>Export data (.csv)</span>
                  </button>

                  <div className="my-1 border-t border-[#EDEBE9]" />

                  <div className="px-3 py-1 text-[10px] font-semibold text-[#605E5C]">
                    Visual Actions
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onEdit(widget);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#605E5C]" />
                    Edit Configuration
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onDuplicate(widget);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#605E5C]" />
                    Duplicate Visual
                  </button>

                  <div className="my-1 border-t border-[#EDEBE9]" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onBringToFront(widget.id);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <BringToFront className="w-3.5 h-3.5 text-[#605E5C]" />
                    Bring to Front
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onSendToBack(widget.id);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1]"
                  >
                    <SendToBack className="w-3.5 h-3.5 text-[#605E5C]" />
                    Send to Back
                  </button>

                  <div className="my-1 border-t border-[#EDEBE9]" />

                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onDelete(widget.id);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#A4262C] hover:bg-[#FDE7E9]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Visual
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Widget Body / Chart (fluid height scales cleanly to any custom card height) */}
      <div className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
        <ChartRenderer
          records={records}
          config={{ ...widget, width: rect.width, height: rect.height }}
          columns={columns}
          measures={measures}
          onFilterSelect={onFilterSelect}
        />
      </div>

      {/* 8-Point Power BI-Style Corner & Edge Resize Handles */}
      {HANDLE_CONFIGS.map((cfg) => (
        <div
          key={cfg.handle}
          data-no-export="true"
          title={cfg.title}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.button !== 0) return;
            onStartResize(widget.id, cfg.handle, e);
          }}
          onClick={(e) => e.stopPropagation()}
          className={`no-export absolute z-30 flex items-center justify-center transition-opacity ${
            cfg.className
          } ${
            isSelected || isInteracting
              ? 'opacity-100'
              : 'opacity-0 group-hover/card:opacity-100'
          }`}
        >
          {cfg.isCorner ? (
            <span className="w-2.5 h-2.5 bg-white border-[1.5px] border-[#E05E10] rounded-[2px] shadow-2xs" />
          ) : (
            <span
              className={`bg-white border border-[#E05E10] rounded-full shadow-2xs ${
                cfg.handle === 'n' || cfg.handle === 's' ? 'w-5 h-1.5' : 'w-1.5 h-5'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
};
