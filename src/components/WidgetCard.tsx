import React, { useState, useRef } from 'react';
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
import { findMeasureByKey } from '../utils/measureEngine';
import { exportElementAsPNG, exportWidgetAsCSV } from '../utils/exportUtils';
import {
  MoreVertical,
  Edit2,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  BarChart3,
  LineChart,
  PieChart,
  AreaChart,
  Image,
  FileSpreadsheet,
  Check,
  GripVertical,
} from 'lucide-react';

interface WidgetCardProps {
  widget: WidgetConfig;
  records: DataRecord[];
  columns: ColumnMeta[];
  measures?: Measure[];
  isSelected?: boolean;
  isDragOver?: boolean;
  onSelect?: (widgetId: string) => void;
  onEdit: (widget: WidgetConfig) => void;
  onRenameTitle?: (widgetId: string, newTitle: string) => void;
  onResizeWidth?: (widgetId: string, newSpan: 4 | 6 | 8 | 12) => void;
  onDelete: (widgetId: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onMove: (widgetId: string, direction: 'prev' | 'next') => void;
  onQuickChartTypeChange: (widgetId: string, newType: ChartType) => void;
  onDateGranularityChange?: (widgetId: string, granularity: DateGranularity) => void;
  onToggleWidth: (widgetId: string) => void;
  onFilterSelect?: (dimension: string, value: string) => void;
  onDragStartCard?: (widgetId: string) => void;
  onDragOverCard?: (widgetId: string) => void;
  onDropOnCard?: (targetWidgetId: string) => void;
  onDragEndCard?: () => void;
  canMovePrev: boolean;
  canMoveNext: boolean;
}

const GRANULARITY_OPTIONS: { id: DateGranularity; label: string }[] = [
  { id: 'day', label: 'D' },
  { id: 'week', label: 'W' },
  { id: 'month', label: 'M' },
  { id: 'quarter', label: 'Q' },
  { id: 'year', label: 'Y' },
];

const WIDTH_STEPS: (4 | 6 | 8 | 12)[] = [4, 6, 8, 12];

export const WidgetCard: React.FC<WidgetCardProps> = ({
  widget,
  records,
  columns,
  measures = [],
  isSelected = false,
  isDragOver = false,
  onSelect,
  onEdit,
  onRenameTitle,
  onResizeWidth,
  onDelete,
  onDuplicate,
  onMove,
  onQuickChartTypeChange,
  onDateGranularityChange,
  onToggleWidth,
  onFilterSelect,
  onDragStartCard,
  onDragOverCard,
  onDropOnCard,
  onDragEndCard,
  canMovePrev,
  canMoveNext,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [isExportingPNG, setIsExportingPNG] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(widget.title);
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartXRef = useRef<number>(0);
  const resizeStartSpanRef = useRef<4 | 6 | 8 | 12>(widget.colSpan);

  const dimCol = columns.find((c) => c.key === widget.dimension);
  const activeMeasure = findMeasureByKey(measures, widget.metric);
  const xMeasure = widget.xMetric ? findMeasureByKey(measures, widget.xMetric) : undefined;
  const zMeasure = widget.zMetric ? findMeasureByKey(measures, widget.zMetric) : undefined;
  const metricDisplayLabel = activeMeasure
    ? activeMeasure.name
    : columns.find((c) => c.key === widget.metric)?.label || widget.metric;
  const xMetricDisplayLabel = xMeasure
    ? xMeasure.name
    : widget.xMetric
    ? columns.find((c) => c.key === widget.xMetric)?.label || widget.xMetric
    : 'count';
  const zMetricDisplayLabel = zMeasure
    ? zMeasure.name
    : widget.zMetric
    ? columns.find((c) => c.key === widget.zMetric)?.label || widget.zMetric
    : '';
  const isDateAxisWidget =
    dimCol?.type === 'date' &&
    ['line', 'area', 'bar', 'stacked_bar'].includes(widget.chartType);

  const chartTypeIcons: { type: ChartType; label: string; icon: React.ReactNode }[] = [
    { type: 'bar', label: 'Bar', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { type: 'line', label: 'Line', icon: <LineChart className="w-3.5 h-3.5" /> },
    { type: 'area', label: 'Area', icon: <AreaChart className="w-3.5 h-3.5" /> },
    { type: 'donut', label: 'Donut', icon: <PieChart className="w-3.5 h-3.5" /> },
  ];

  const colSpanClass =
    widget.colSpan === 12
      ? 'col-span-12'
      : widget.colSpan === 8
      ? 'col-span-12 lg:col-span-8'
      : widget.colSpan === 6
      ? 'col-span-12 lg:col-span-6'
      : 'col-span-12 md:col-span-6 lg:col-span-4';

  const handleCommitTitle = () => {
    setIsEditingTitle(false);
    const cleaned = titleDraft.trim();
    if (cleaned && cleaned !== widget.title && onRenameTitle) {
      onRenameTitle(widget.id, cleaned);
    } else {
      setTitleDraft(widget.title);
    }
  };

  // Drag right edge to snap between 1/3 (4), 1/2 (6), 2/3 (8), Full (12)
  const handleResizeMouseDown = (e: React.MouseEvent) => {
    if (!onResizeWidth) return;
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    resizeStartXRef.current = e.clientX;
    resizeStartSpanRef.current = widget.colSpan;

    const startIdx = WIDTH_STEPS.indexOf(widget.colSpan);
    let lastAppliedSpan = widget.colSpan;

    const onMouseMove = (moveEvt: MouseEvent) => {
      const deltaX = moveEvt.clientX - resizeStartXRef.current;
      const stepDelta = Math.round(deltaX / 110);
      const nextIdx = Math.max(
        0,
        Math.min(WIDTH_STEPS.length - 1, startIdx + stepDelta)
      );
      const nextSpan = WIDTH_STEPS[nextIdx];
      if (nextSpan !== lastAppliedSpan) {
        lastAppliedSpan = nextSpan;
        onResizeWidth(widget.id, nextSpan);
      }
    };

    const onMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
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

  return (
    <div
      id={`widget-card-${widget.id}`}
      draggable={!isEditingTitle && !isResizing}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', widget.id);
        onDragStartCard?.(widget.id);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOverCard?.(widget.id);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDropOnCard?.(widget.id);
      }}
      onDragEnd={() => onDragEndCard?.()}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(widget.id);
      }}
      className={`group/card relative bg-white rounded-md p-4 transition-all flex flex-col justify-between cursor-pointer ${colSpanClass} ${
        isDragOver
          ? 'border-2 border-dashed border-[#E05E10] bg-[#FFF3EB]/30 shadow-md'
          : isSelected
          ? 'border border-[#E05E10] ring-2 ring-[#E05E10]/25 shadow-sm'
          : 'border border-[#E1DFDD] hover:border-[#C8C6C4] shadow-2xs'
      }`}
    >
      {/* Widget Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-start gap-1.5 min-w-0 flex-1">
          {/* Drag Grip Handle */}
          <span
            title="Drag to reorder chart"
            className="mt-0.5 text-[#C8C6C4] hover:text-[#605E5C] cursor-grab active:cursor-grabbing shrink-0 no-export"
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
                  title="Double-click to rename chart"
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

            {/* Clean unboxed metadata */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-[11px] text-[#605E5C] font-mono">
              {widget.chartType === 'scatter' ? (
                <>
                  <span className="text-[#3B3A39] truncate">
                    {xMetricDisplayLabel} vs {metricDisplayLabel}
                  </span>
                  {widget.zMetric && (
                    <>
                      <span aria-hidden="true" className="text-[#C8C6C4]">·</span>
                      <span>size: {zMetricDisplayLabel}</span>
                    </>
                  )}
                </>
              ) : (
                <>
                  {widget.chartType !== 'kpi' && (
                    <>
                      <span className="truncate">
                        {dimCol?.label || widget.dimension}
                        {widget.secondaryDimension ? ` / ${columns.find((c) => c.key === widget.secondaryDimension)?.label || widget.secondaryDimension}` : ''}
                      </span>
                      <span aria-hidden="true" className="text-[#C8C6C4]">·</span>
                    </>
                  )}
                  {activeMeasure ? (
                    <span className="text-[#1D4ED8] font-semibold">DAX Measure</span>
                  ) : (
                    <span className="capitalize">{widget.aggregation}</span>
                  )}
                  <span aria-hidden="true" className="text-[#C8C6C4]">·</span>
                  <span className="text-[#3B3A39] truncate">{metricDisplayLabel}</span>
                  {isDateAxisWidget &&
                    widget.dateGranularity &&
                    widget.dateGranularity !== 'raw' && (
                      <>
                        <span aria-hidden="true" className="text-[#C8C6C4]">·</span>
                        <span className="capitalize">{widget.dateGranularity}ly</span>
                      </>
                    )}
                </>
              )}
            </div>

            {widget.description && (
              <p className="text-xs text-[#605E5C] mt-0.5 line-clamp-1">
                {widget.description}
              </p>
            )}
          </div>
        </div>

        {/* Action Controls - excluded from PNG/PDF/Print */}
        <div
          className="flex items-center gap-0.5 shrink-0 no-export"
          data-no-export="true"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Inline Date Granularity Selector */}
          {isDateAxisWidget && onDateGranularityChange && (
            <div
              className="hidden sm:flex items-center bg-[#F3F2F1] p-0.5 rounded-sm border border-[#E1DFDD] mr-1"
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
            widget.chartType !== 'scatter' && (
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

          {/* Expand / Shrink Width */}
          <button
            type="button"
            onClick={() => onToggleWidth(widget.id)}
            title={widget.colSpan >= 8 ? 'Shrink width' : 'Expand width'}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#F3F2F1] transition-colors"
          >
            {widget.colSpan >= 8 ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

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
              onClick={() => setShowMenu(!showMenu)}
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
                    disabled={!canMovePrev}
                    onClick={() => {
                      setShowMenu(false);
                      onMove(widget.id, 'prev');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1] disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 text-[#605E5C]" />
                    Move Backward
                  </button>

                  <button
                    type="button"
                    disabled={!canMoveNext}
                    onClick={() => {
                      setShowMenu(false);
                      onMove(widget.id, 'next');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-[#252423] hover:bg-[#F3F2F1] disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-[#605E5C]" />
                    Move Forward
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

      {/* Widget Body / Chart */}
      <div className="flex-1 w-full flex flex-col justify-center">
        <ChartRenderer
          records={records}
          config={widget}
          columns={columns}
          measures={measures}
          onFilterSelect={onFilterSelect}
        />
      </div>

      {/* Right-Edge Drag-to-Resize Handle */}
      {onResizeWidth && (
        <div
          onMouseDown={handleResizeMouseDown}
          onClick={(e) => e.stopPropagation()}
          title="Drag horizontally to resize chart width"
          data-no-export="true"
          className={`no-export hidden lg:flex items-center justify-center absolute right-0 top-3 bottom-3 w-2 cursor-ew-resize rounded-r transition-colors ${
            isResizing
              ? 'bg-[#E05E10]/40'
              : 'opacity-0 group-hover/card:opacity-100 hover:bg-[#E05E10]/25'
          }`}
        >
          <span className="w-0.5 h-8 rounded-full bg-[#E05E10]/70" />
        </div>
      )}
    </div>
  );
};
