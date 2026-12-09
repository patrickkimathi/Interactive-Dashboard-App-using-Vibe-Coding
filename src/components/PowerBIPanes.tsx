import React, { useState } from 'react';
import {
  Dataset,
  WidgetConfig,
  GlobalFilterState,
  ChartType,
  AggregationType,
  DateGranularity,
  PaletteName,
  Measure,
} from '../types/dashboard';
import { formatMetric } from '../utils/dataEngine';
import { findMeasureByKey, isMeasureKey } from '../utils/measureEngine';
import {
  DEFAULT_CANVAS_WIDTH,
  WIDGET_SIZE_PRESETS,
  colSpanFromWidth,
  getDefaultWidgetSize,
  getMinWidgetSize,
} from '../utils/canvasLayout';
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Filter,
  BarChart3,
  BarChartHorizontal,
  Layers,
  LineChart,
  AreaChart,
  PieChart,
  ScatterChart,
  Radar,
  Grid3X3,
  Hash,
  Table as TableIcon,
  Search,
  Database,
  Calendar,
  Calculator,
  Sliders,
  X,
  RotateCcw,
  MoreHorizontal,
  EyeOff,
  Check,
  Sparkles,
  RefreshCw,
  Lock,
  Unlock,
  Scaling,
} from 'lucide-react';

interface PowerBIPanesProps {
  dataset: Dataset | null;
  filters: GlobalFilterState;
  onFilterChange: (next: GlobalFilterState) => void;
  onResetFilters: () => void;
  selectedWidget: WidgetConfig | null;
  onUpdateWidget: (widget: WidgetConfig) => void;
  onQuickInsertVisual: (chartType: ChartType) => void;
  onOpenWidgetEditor: (widget: WidgetConfig | null) => void;
  onFieldClick: (columnKey: string) => void;
  onOpenDataHub: (tab: 'paste' | 'upload' | 'schema' | 'table') => void;
  onCreateBlankTable: () => void;
  panesVisibility: { filters: boolean; visualizations: boolean; data: boolean };
  onTogglePane: (pane: 'filters' | 'visualizations' | 'data') => void;
  filtersOnly?: boolean;
  // Model & Data Pane Context Menu Callbacks
  onNewMeasure?: (editingMeasure?: Measure | null) => void;
  onNewQuickMeasure?: () => void;
  onNewCalculatedColumn?: () => void;
  onRefreshModel?: () => void;
  onEditQuery?: () => void;
  onManageAggregations?: () => void;
  onCalendarOptions?: () => void;
  onRequestRename?: (
    targetType: 'table' | 'column' | 'measure',
    targetId: string,
    currentName: string
  ) => void;
  onToggleHideItem?: (targetType: 'column' | 'measure', key: string) => void;
  onUnhideAll?: () => void;
  onDeleteModelItem?: (targetType: 'table' | 'column' | 'measure', key: string) => void;
}

const VISUAL_GALLERY: { type: ChartType; label: string; icon: React.ReactNode }[] = [
  { type: 'bar', label: 'Clustered Column Chart', icon: <BarChart3 className="w-4 h-4" /> },
  { type: 'stacked_bar', label: 'Stacked Column Chart', icon: <Layers className="w-4 h-4" /> },
  { type: 'horizontal_bar', label: 'Clustered Bar Chart', icon: <BarChartHorizontal className="w-4 h-4" /> },
  { type: 'line', label: 'Line Chart', icon: <LineChart className="w-4 h-4" /> },
  { type: 'area', label: 'Area Chart', icon: <AreaChart className="w-4 h-4" /> },
  { type: 'donut', label: 'Donut Chart', icon: <PieChart className="w-4 h-4" /> },
  { type: 'scatter', label: 'Scatter / Bubble Chart', icon: <ScatterChart className="w-4 h-4" /> },
  { type: 'kpi', label: 'KPI Card', icon: <Hash className="w-4 h-4" /> },
  { type: 'funnel', label: 'Funnel Chart', icon: <Filter className="w-4 h-4" /> },
  { type: 'radar', label: 'Radar Chart', icon: <Radar className="w-4 h-4" /> },
  { type: 'heatmap', label: 'Matrix Heatmap', icon: <Grid3X3 className="w-4 h-4" /> },
  { type: 'table', label: 'Summary Table', icon: <TableIcon className="w-4 h-4" /> },
];

export const PowerBIPanes: React.FC<PowerBIPanesProps> = ({
  dataset,
  filters,
  onFilterChange,
  onResetFilters,
  selectedWidget,
  onUpdateWidget,
  onQuickInsertVisual,
  onOpenWidgetEditor,
  onFieldClick,
  onOpenDataHub,
  onCreateBlankTable,
  panesVisibility,
  onTogglePane,
  filtersOnly = false,
  onNewMeasure,
  onNewQuickMeasure,
  onNewCalculatedColumn,
  onRefreshModel,
  onEditQuery,
  onManageAggregations,
  onCalendarOptions,
  onRequestRename,
  onToggleHideItem,
  onUnhideAll,
  onDeleteModelItem,
}) => {
  const [expandedFilterCards, setExpandedFilterCards] = useState<Record<string, boolean>>({});
  const [fieldSearch, setFieldSearch] = useState('');
  const [isTableExpanded, setIsTableExpanded] = useState(true);
  const [viewHidden, setViewHidden] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    targetType: 'table' | 'column' | 'measure';
    targetKey: string;
    targetLabel: string;
    isHidden?: boolean;
    isCalculated?: boolean;
    measureObj?: Measure;
  } | null>(null);

  const openContextMenu = (
    e: React.MouseEvent,
    payload: {
      targetType: 'table' | 'column' | 'measure';
      targetKey: string;
      targetLabel: string;
      isHidden?: boolean;
      isCalculated?: boolean;
      measureObj?: Measure;
    }
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 216;
    const menuHeight = payload.targetType === 'table' ? 420 : 250;
    const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuWidth - 8));
    const y = Math.max(8, Math.min(e.clientY, window.innerHeight - menuHeight - 8));
    setContextMenu({ x, y, ...payload });
  };

  const toggleFilterCard = (key: string) => {
    setExpandedFilterCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Compute active filter count
  const activeFilterCount =
    (filters.dateRange.preset !== 'all' ? 1 : 0) +
    Object.values(filters.categorical).reduce((acc, arr) => acc + (arr.length > 0 ? 1 : 0), 0) +
    Object.values(filters.metricRanges).reduce(
      (acc, r) => acc + (r.min !== undefined || r.max !== undefined ? 1 : 0),
      0
    ) +
    (filters.searchQuery.trim() ? 1 : 0);

  const categoricalCols = (dataset?.columns || []).filter(
    (c) => (c.type === 'string' || c.type === 'boolean') && (c.uniqueValues?.length || 0) > 0
  );
  const numericCols = (dataset?.columns || []).filter((c) => c.type === 'number');
  const hasDateCol = Boolean(dataset?.columns.some((c) => c.type === 'date'));

  const handleToggleCatValue = (colKey: string, val: string) => {
    const current = filters.categorical[colKey] || [];
    const nextList = current.includes(val)
      ? current.filter((v) => v !== val)
      : [...current, val];
    const nextCat = { ...filters.categorical };
    if (nextList.length === 0) delete nextCat[colKey];
    else nextCat[colKey] = nextList;
    onFilterChange({ ...filters, categorical: nextCat });
  };

  const handleRangeChange = (colKey: string, bound: 'min' | 'max', rawVal: string) => {
    const parsed = rawVal.trim() === '' ? undefined : Number(rawVal);
    if (parsed !== undefined && isNaN(parsed)) return;
    const prevRange = filters.metricRanges[colKey] || {};
    const nextRange = { ...prevRange, [bound]: parsed };
    const nextRanges = { ...filters.metricRanges };
    if (nextRange.min === undefined && nextRange.max === undefined) {
      delete nextRanges[colKey];
    } else {
      nextRanges[colKey] = nextRange;
    }
    onFilterChange({ ...filters, metricRanges: nextRanges });
  };

  const handleVisualGalleryClick = (chartType: ChartType) => {
    if (!dataset) return;
    if (selectedWidget) {
      const patch: Partial<WidgetConfig> = { chartType };
      if (chartType === 'stacked_bar' && !selectedWidget.secondaryDimension) {
        const altCat = dataset.columns.find(
          (c) =>
            c.key !== selectedWidget.dimension &&
            (c.type === 'string' || c.type === 'boolean')
        );
        if (altCat) patch.secondaryDimension = altCat.key;
      }
      if (chartType === 'scatter' && !selectedWidget.xMetric) {
        const altNum =
          numericCols.find((c) => c.key !== selectedWidget.metric) || numericCols[0];
        if (altNum) patch.xMetric = altNum.key;
      }
      onUpdateWidget({ ...selectedWidget, ...patch });
    } else {
      onQuickInsertVisual(chartType);
    }
  };

  const datasetMeasures = dataset?.measures || [];
  const hiddenCount =
    (dataset?.columns || []).filter((c) => c.isHidden).length +
    datasetMeasures.filter((m) => m.isHidden).length;

  const filteredMeasures = datasetMeasures.filter((m) => {
    if (m.isHidden && !viewHidden) return false;
    if (!fieldSearch.trim()) return true;
    const q = fieldSearch.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.formula.toLowerCase().includes(q);
  });

  const filteredDataCols = (dataset?.columns || []).filter((c) => {
    if (c.isHidden && !viewHidden) return false;
    if (!fieldSearch.trim()) return true;
    const q = fieldSearch.toLowerCase();
    return c.label.toLowerCase().includes(q) || c.key.toLowerCase().includes(q);
  });

  const selectedDimCol = dataset?.columns.find((c) => c.key === selectedWidget?.dimension);
  const supportsSecondary =
    selectedWidget &&
    ['bar', 'stacked_bar', 'horizontal_bar', 'line', 'area', 'heatmap'].includes(
      selectedWidget.chartType
    );
  const supportsDateGranularity =
    selectedWidget &&
    selectedDimCol?.type === 'date' &&
    ['line', 'area', 'bar', 'stacked_bar', 'table'].includes(selectedWidget.chartType);

  return (
    <aside
      className="flex shrink-0 bg-[#FAF9F8] border-l border-[#E1DFDD] select-none h-full overflow-hidden no-export"
      data-no-export="true"
    >
      {/* ==================== 1. FILTERS PANE ==================== */}
      {panesVisibility.filters ? (
        <section className="w-[224px] flex flex-col border-r border-[#E1DFDD] bg-[#FAF9F8] h-full overflow-hidden">
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#E1DFDD] shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Filter className="w-3.5 h-3.5 text-[#605E5C] shrink-0" />
              <span className="text-xs font-semibold text-[#252423] truncate">Filters</span>
              {activeFilterCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-[#E05E10] font-semibold">
                  ({activeFilterCount})
                </span>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  title="Clear all filters"
                  className="p-1 rounded hover:bg-[#EDEBE9] text-[#605E5C] hover:text-[#252423]"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onTogglePane('filters')}
                title="Collapse Filters pane"
                className="p-1 rounded hover:bg-[#EDEBE9] text-[#605E5C] hover:text-[#252423]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {!dataset ? (
              <div className="py-8 px-2 text-center text-[11px] text-[#605E5C] leading-relaxed">
                Filters on this page will appear here once you load a dataset.
              </div>
            ) : (
              <>
                <div className="text-[10px] font-semibold text-[#605E5C] px-0.5">
                  Filters on all pages
                </div>

                {/* Date Period Filter Card */}
                {hasDateCol && (
                  <div className="bg-white border border-[#E1DFDD] rounded-sm p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#252423] flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-[#605E5C]" />
                        Date Period
                      </span>
                      {filters.dateRange.preset !== 'all' && (
                        <button
                          type="button"
                          onClick={() =>
                            onFilterChange({ ...filters, dateRange: { preset: 'all' } })
                          }
                          className="text-[10px] text-[#E05E10] hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(['all', '30d', '90d', 'ytd', 'custom'] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            onFilterChange({
                              ...filters,
                              dateRange: {
                                ...filters.dateRange,
                                preset,
                              },
                            })
                          }
                          className={`py-1 text-[10px] font-medium rounded-xs border transition-colors ${
                            filters.dateRange.preset === preset
                              ? 'bg-[#E05E10] text-white border-[#E05E10]'
                              : 'bg-[#FAF9F8] text-[#3B3A39] border-[#E1DFDD] hover:bg-[#EDEBE9]'
                          }`}
                        >
                          {preset === 'all'
                            ? 'All'
                            : preset === 'custom'
                            ? 'Cust'
                            : preset.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    {filters.dateRange.preset === 'custom' && (
                      <div className="space-y-1.5 pt-1">
                        <input
                          type="date"
                          value={filters.dateRange.startDate || ''}
                          onChange={(e) =>
                            onFilterChange({
                              ...filters,
                              dateRange: {
                                ...filters.dateRange,
                                preset: 'custom',
                                startDate: e.target.value,
                              },
                            })
                          }
                          className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-[11px] font-mono text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                        />
                        <input
                          type="date"
                          value={filters.dateRange.endDate || ''}
                          onChange={(e) =>
                            onFilterChange({
                              ...filters,
                              dateRange: {
                                ...filters.dateRange,
                                preset: 'custom',
                                endDate: e.target.value,
                              },
                            })
                          }
                          className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-[11px] font-mono text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Categorical Filter Cards */}
                {categoricalCols.map((col) => {
                  const selectedVals = filters.categorical[col.key] || [];
                  const isExpanded = expandedFilterCards[col.key] ?? selectedVals.length > 0;
                  return (
                    <div
                      key={col.key}
                      className={`bg-white border rounded-sm transition-colors ${
                        selectedVals.length > 0 ? 'border-[#E05E10]' : 'border-[#E1DFDD]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFilterCard(col.key)}
                        className="w-full px-2.5 py-2 flex items-center justify-between text-left text-[11px] hover:bg-[#FAF9F8]"
                      >
                        <div className="min-w-0 pr-1">
                          <div className="font-semibold text-[#252423] truncate">{col.label}</div>
                          <div className="text-[10px] text-[#605E5C] truncate">
                            {selectedVals.length === 0
                              ? 'is (All)'
                              : `is ${selectedVals.slice(0, 2).join(', ')}${
                                  selectedVals.length > 2 ? ` +${selectedVals.length - 2}` : ''
                                }`}
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#605E5C] shrink-0 transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isExpanded && (
                        <div className="px-2.5 pb-2 pt-1 border-t border-[#EDEBE9] space-y-1 max-h-40 overflow-y-auto">
                          {selectedVals.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextCat = { ...filters.categorical };
                                delete nextCat[col.key];
                                onFilterChange({ ...filters, categorical: nextCat });
                              }}
                              className="text-[10px] text-[#E05E10] hover:underline mb-1 block"
                            >
                              Clear selection
                            </button>
                          )}
                          {(col.uniqueValues || []).slice(0, 40).map((val) => {
                            const checked = selectedVals.includes(val);
                            return (
                              <label
                                key={val}
                                className="flex items-center gap-2 py-0.5 text-[11px] text-[#3B3A39] hover:text-[#252423] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleCatValue(col.key, val)}
                                  className="rounded-xs border-[#8A8886] accent-[#E05E10] focus:ring-0"
                                />
                                <span className="truncate">{val}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Numeric Range Filter Cards */}
                {numericCols.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <div className="text-[10px] font-semibold text-[#605E5C] px-0.5">
                      Numeric Thresholds
                    </div>
                    {numericCols.map((col) => {
                      const range = filters.metricRanges[col.key] || {};
                      const hasBound = range.min !== undefined || range.max !== undefined;
                      const isExpanded = expandedFilterCards[`num_${col.key}`] ?? hasBound;

                      return (
                        <div
                          key={col.key}
                          className={`bg-white border rounded-sm ${
                            hasBound ? 'border-[#E05E10]' : 'border-[#E1DFDD]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleFilterCard(`num_${col.key}`)}
                            className="w-full px-2.5 py-2 flex items-center justify-between text-left text-[11px] hover:bg-[#FAF9F8]"
                          >
                            <div className="min-w-0 pr-1">
                              <div className="font-semibold text-[#252423] truncate flex items-center gap-1">
                                <span className="font-mono text-[10px] text-[#605E5C]">
                                  {col.isCalculated ? 'fx' : 'Σ'}
                                </span>
                                <span className="truncate">{col.label}</span>
                              </div>
                              <div className="text-[10px] font-mono tabular-nums text-[#605E5C] truncate">
                                {hasBound
                                  ? `${range.min ?? '−∞'} to ${range.max ?? '+∞'}`
                                  : col.min !== undefined
                                  ? `${formatMetric(col.min, {
                                      isCurrency: col.isCurrency,
                                      isPercentage: col.isPercentage,
                                      compact: true,
                                    })} – ${formatMetric(col.max, {
                                      isCurrency: col.isCurrency,
                                      isPercentage: col.isPercentage,
                                      compact: true,
                                    })}`
                                  : 'All values'}
                              </div>
                            </div>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#605E5C] shrink-0 transition-transform ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#EDEBE9] grid grid-cols-2 gap-1.5">
                              <div>
                                <label className="block text-[10px] text-[#605E5C] mb-0.5">
                                  Min
                                </label>
                                <input
                                  type="number"
                                  value={range.min ?? ''}
                                  placeholder={col.min !== undefined ? String(col.min) : 'Min'}
                                  onChange={(e) =>
                                    handleRangeChange(col.key, 'min', e.target.value)
                                  }
                                  className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-[11px] font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-[#605E5C] mb-0.5">
                                  Max
                                </label>
                                <input
                                  type="number"
                                  value={range.max ?? ''}
                                  placeholder={col.max !== undefined ? String(col.max) : 'Max'}
                                  onChange={(e) =>
                                    handleRangeChange(col.key, 'max', e.target.value)
                                  }
                                  className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-[11px] font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      ) : (
        <CollapsedPaneRail
          label="Filters"
          badgeCount={activeFilterCount}
          onExpand={() => onTogglePane('filters')}
        />
      )}

      {/* ==================== 2. VISUALIZATIONS PANE ==================== */}
      {!filtersOnly && (
      <>
      {panesVisibility.visualizations ? (
        <section className="w-[244px] flex flex-col border-r border-[#E1DFDD] bg-white h-full overflow-hidden">
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#E1DFDD] shrink-0">
            <span className="text-xs font-semibold text-[#252423]">Visualizations</span>
            <button
              type="button"
              onClick={() => onTogglePane('visualizations')}
              title="Collapse Visualizations pane"
              className="p-1 rounded hover:bg-[#F3F2F1] text-[#605E5C] hover:text-[#252423]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* Visual Type Gallery (4x3 grid just like Power BI Desktop) */}
            <div>
              <div className="text-[10px] font-semibold text-[#605E5C] mb-2">
                Build visual
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {VISUAL_GALLERY.map((item) => {
                  const isActive = selectedWidget?.chartType === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      disabled={!dataset}
                      onClick={() => handleVisualGalleryClick(item.type)}
                      title={item.label}
                      className={`h-9 flex items-center justify-center rounded-sm border transition-colors ${
                        isActive
                          ? 'bg-[#FFF3EB] border-[#E05E10] text-[#E05E10] shadow-xs'
                          : 'bg-[#FAF9F8] border-[#E1DFDD] text-[#3B3A39] hover:bg-[#F3F2F1] hover:border-[#C8C6C4]'
                      } disabled:opacity-35 disabled:cursor-not-allowed`}
                    >
                      {item.icon}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Field Wells for Selected Visual */}
            <div className="pt-3 border-t border-[#EDEBE9] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#252423]">
                  {selectedWidget ? 'Field Wells' : 'Visual Fields'}
                </span>
                {selectedWidget && (
                  <button
                    type="button"
                    onClick={() => onOpenWidgetEditor(selectedWidget)}
                    className="text-[10px] text-[#E05E10] hover:underline font-medium flex items-center gap-0.5"
                  >
                    <Sliders className="w-3 h-3" />
                    All options
                  </button>
                )}
              </div>

              {!dataset ? (
                <p className="text-[11px] text-[#605E5C] leading-relaxed">
                  Import a dataset first to unlock visualizations and field bindings.
                </p>
              ) : !selectedWidget ? (
                <div className="bg-[#FAF9F8] border border-dashed border-[#D2D0CE] rounded-sm p-3 text-[11px] text-[#605E5C] leading-relaxed">
                  Select a visual on the canvas to configure its fields, or click any chart icon above to add a new visual.
                </div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {/* Title */}
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Visual Title
                    </label>
                    <input
                      type="text"
                      value={selectedWidget.title}
                      onChange={(e) =>
                        onUpdateWidget({ ...selectedWidget, title: e.target.value })
                      }
                      className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                    />
                  </div>

                  {/* Primary Dimension (X-Axis) */}
                  {selectedWidget.chartType !== 'kpi' && (
                    <div>
                      <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                        {selectedWidget.chartType === 'scatter'
                          ? 'Details (Point Label)'
                          : 'X-Axis / Category'}
                      </label>
                      <select
                        value={selectedWidget.dimension}
                        onChange={(e) => {
                          const nextDim = e.target.value;
                          const nextCol = dataset.columns.find((c) => c.key === nextDim);
                          onUpdateWidget({
                            ...selectedWidget,
                            dimension: nextDim,
                            dateGranularity:
                              nextCol?.type === 'date'
                                ? selectedWidget.dateGranularity || 'month'
                                : 'raw',
                            sortBy:
                              nextCol?.type === 'date'
                                ? 'label_asc'
                                : selectedWidget.sortBy,
                          });
                        }}
                        className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                      >
                        {selectedWidget.chartType === 'scatter' && (
                          <option value="__raw__">Individual Records</option>
                        )}
                        {dataset.columns.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Date Granularity */}
                  {supportsDateGranularity && (
                    <div>
                      <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                        Date Hierarchy
                      </label>
                      <select
                        value={selectedWidget.dateGranularity || 'raw'}
                        onChange={(e) =>
                          onUpdateWidget({
                            ...selectedWidget,
                            dateGranularity: e.target.value as DateGranularity,
                            sortBy: 'label_asc',
                          })
                        }
                        className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                      >
                        <option value="raw">Exact Date</option>
                        <option value="day">Day</option>
                        <option value="week">Week</option>
                        <option value="month">Month</option>
                        <option value="quarter">Quarter</option>
                        <option value="year">Year</option>
                      </select>
                    </div>
                  )}

                  {/* Secondary Dimension (Legend / Split Series) */}
                  {supportsSecondary && (
                    <div>
                      <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                        {selectedWidget.chartType === 'heatmap'
                          ? 'Columns'
                          : 'Legend (Split Series)'}
                      </label>
                      <select
                        value={selectedWidget.secondaryDimension || ''}
                        onChange={(e) =>
                          onUpdateWidget({
                            ...selectedWidget,
                            secondaryDimension: e.target.value || undefined,
                          })
                        }
                        className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                      >
                        <option value="">None</option>
                        {dataset.columns
                          .filter((c) => c.key !== selectedWidget.dimension)
                          .map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {/* Scatter X & Z Metrics */}
                  {selectedWidget.chartType === 'scatter' && (
                    <>
                      <div>
                        <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                          X-Axis Metric
                        </label>
                        <select
                          value={selectedWidget.xMetric || ''}
                          onChange={(e) =>
                            onUpdateWidget({
                              ...selectedWidget,
                              xMetric: e.target.value || undefined,
                            })
                          }
                          className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                        >
                          <option value="">Record Count</option>
                          {numericCols.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                          Size (Bubble Z-Axis)
                        </label>
                        <select
                          value={selectedWidget.zMetric || ''}
                          onChange={(e) =>
                            onUpdateWidget({
                              ...selectedWidget,
                              zMetric: e.target.value || undefined,
                            })
                          }
                          className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                        >
                          <option value="">Uniform Size</option>
                          {numericCols.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {/* Y-Axis / Values Metric */}
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Y-Axis / Value
                    </label>
                    <select
                      value={selectedWidget.metric}
                      onChange={(e) => {
                        const key = e.target.value;
                        const measure = findMeasureByKey(datasetMeasures, key);
                        if (measure) {
                          onUpdateWidget({
                            ...selectedWidget,
                            metric: key,
                            prefix: measure.format === 'currency' ? '$' : '',
                            suffix: measure.format === 'percentage' ? '%' : '',
                          });
                          return;
                        }
                        const col = dataset.columns.find((c) => c.key === key);
                        onUpdateWidget({
                          ...selectedWidget,
                          metric: key,
                          aggregation:
                            col?.defaultAggregation && col.defaultAggregation !== 'none'
                              ? col.defaultAggregation
                              : selectedWidget.aggregation,
                          prefix: col?.isCurrency ? '$' : '',
                          suffix: col?.isPercentage ? '%' : '',
                        });
                      }}
                      className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                    >
                      <option value="__count__">Count of Rows</option>
                      {datasetMeasures.length > 0 && (
                        <optgroup label="DAX Measures">
                          {datasetMeasures.map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.name} (DAX)
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Columns">
                        {dataset.columns.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label} {c.isCalculated ? '(fx)' : ''}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  {/* Summarize */}
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Summarize
                    </label>
                    {isMeasureKey(selectedWidget.metric) ? (
                      <div
                        title="Aggregation is defined inside the DAX Measure formula"
                        className="w-full bg-[#EFF6FF] border border-[#BFDBFE] rounded-xs px-2 py-1 text-[11px] text-[#1D4ED8] font-medium truncate"
                      >
                        Defined by DAX Formula
                      </div>
                    ) : (
                      <select
                        value={selectedWidget.aggregation}
                        onChange={(e) =>
                          onUpdateWidget({
                            ...selectedWidget,
                            aggregation: e.target.value as AggregationType,
                          })
                        }
                        className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                      >
                        <option value="sum">Sum</option>
                        <option value="avg">Average</option>
                        <option value="count">Count</option>
                        <option value="max">Maximum</option>
                        <option value="min">Minimum</option>
                        <option value="median">Median</option>
                      </select>
                    )}
                  </div>

                  {/* Size & Position (px) */}
                  {(() => {
                    const defSize = getDefaultWidgetSize(
                      selectedWidget.chartType,
                      selectedWidget.colSpan,
                      DEFAULT_CANVAS_WIDTH
                    );
                    const { minWidth, minHeight } = getMinWidgetSize(selectedWidget.chartType);
                    const curW = Math.round(selectedWidget.width ?? defSize.width);
                    const curH = Math.round(selectedWidget.height ?? defSize.height);
                    const curX = Math.round(selectedWidget.x ?? 0);
                    const curY = Math.round(selectedWidget.y ?? 0);

                    const applyNumericSize = (
                      field: 'width' | 'height' | 'x' | 'y',
                      rawVal: string
                    ) => {
                      const num = Math.round(Number(rawVal));
                      if (!Number.isFinite(num)) return;
                      if (field === 'width') {
                        const nextW = Math.max(minWidth, Math.min(2400, num));
                        const nextH =
                          selectedWidget.lockAspectRatio && curW > 0 && curH > 0
                            ? Math.max(minHeight, Math.round(nextW / (curW / curH)))
                            : curH;
                        onUpdateWidget({
                          ...selectedWidget,
                          width: nextW,
                          height: nextH,
                          colSpan: colSpanFromWidth(nextW, DEFAULT_CANVAS_WIDTH),
                        });
                      } else if (field === 'height') {
                        const nextH = Math.max(minHeight, Math.min(1800, num));
                        const nextW =
                          selectedWidget.lockAspectRatio && curW > 0 && curH > 0
                            ? Math.max(minWidth, Math.round(nextH * (curW / curH)))
                            : curW;
                        onUpdateWidget({
                          ...selectedWidget,
                          width: nextW,
                          height: nextH,
                          colSpan: colSpanFromWidth(nextW, DEFAULT_CANVAS_WIDTH),
                        });
                      } else if (field === 'x') {
                        onUpdateWidget({ ...selectedWidget, x: Math.max(0, num) });
                      } else if (field === 'y') {
                        onUpdateWidget({ ...selectedWidget, y: Math.max(0, num) });
                      }
                    };

                    return (
                      <div className="pt-2.5 border-t border-[#EDEBE9] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-[#252423] flex items-center gap-1">
                            <Scaling className="w-3 h-3 text-[#E05E10]" />
                            Size &amp; Position (px)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateWidget({
                                ...selectedWidget,
                                lockAspectRatio: !selectedWidget.lockAspectRatio,
                              })
                            }
                            title={
                              selectedWidget.lockAspectRatio
                                ? 'Aspect ratio locked'
                                : 'Lock aspect ratio'
                            }
                            className={`p-1 rounded-xs transition-colors ${
                              selectedWidget.lockAspectRatio
                                ? 'bg-[#FFF3EB] text-[#E05E10]'
                                : 'text-[#605E5C] hover:bg-[#F3F2F1]'
                            }`}
                          >
                            {selectedWidget.lockAspectRatio ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block">
                            <span className="block text-[10px] text-[#605E5C] mb-0.5">
                              Width
                            </span>
                            <input
                              type="number"
                              min={minWidth}
                              max={2400}
                              step={8}
                              value={curW}
                              onChange={(e) => applyNumericSize('width', e.target.value)}
                              className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] text-[#605E5C] mb-0.5">
                              Height
                            </span>
                            <input
                              type="number"
                              min={minHeight}
                              max={1800}
                              step={8}
                              value={curH}
                              onChange={(e) => applyNumericSize('height', e.target.value)}
                              className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] text-[#605E5C] mb-0.5">
                              X (Left)
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={8}
                              value={curX}
                              onChange={(e) => applyNumericSize('x', e.target.value)}
                              className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[10px] text-[#605E5C] mb-0.5">
                              Y (Top)
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={8}
                              value={curY}
                              onChange={(e) => applyNumericSize('y', e.target.value)}
                              className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-1 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-5 gap-1">
                          {WIDGET_SIZE_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.description}
                              onClick={() => {
                                const sz = preset.getSize(
                                  DEFAULT_CANVAS_WIDTH,
                                  selectedWidget.chartType
                                );
                                onUpdateWidget({
                                  ...selectedWidget,
                                  width: sz.width,
                                  height: sz.height,
                                  colSpan: colSpanFromWidth(sz.width, DEFAULT_CANVAS_WIDTH),
                                });
                              }}
                              className="py-1 text-[10px] font-medium bg-[#FAF9F8] hover:bg-[#FFF3EB] hover:text-[#E05E10] hover:border-[#E05E10] border border-[#E1DFDD] rounded-xs text-[#3B3A39] transition-colors"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Palette */}
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Color Theme
                    </label>
                    <select
                      value={selectedWidget.colorPalette}
                      onChange={(e) =>
                        onUpdateWidget({
                          ...selectedWidget,
                          colorPalette: e.target.value as PaletteName,
                        })
                      }
                      className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                    >
                      <option value="mavennet">Mavennet Brand</option>
                      <option value="indigo">Royal Blue</option>
                      <option value="emerald">Forest Emerald</option>
                      <option value="amber">Warm Sunset</option>
                      <option value="rose">Crimson Rose</option>
                      <option value="cyan">Ocean Teal</option>
                      <option value="monochrome">Executive Slate</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenWidgetEditor(selectedWidget)}
                    className="w-full mt-1 py-1.5 bg-[#F3F2F1] hover:bg-[#E1DFDD] border border-[#D2D0CE] text-[#252423] text-[11px] font-semibold rounded-xs transition-colors"
                  >
                    Open Full Configurator...
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      ) : (
        <CollapsedPaneRail
          label="Visualizations"
          onExpand={() => onTogglePane('visualizations')}
        />
      )}

      {/* ==================== 3. DATA PANE ==================== */}
      {panesVisibility.data ? (
        <section className="w-[224px] flex flex-col bg-white h-full overflow-hidden">
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#E1DFDD] shrink-0">
            <span className="text-xs font-semibold text-[#252423]">Data</span>
            <button
              type="button"
              onClick={() => onTogglePane('data')}
              title="Collapse Data pane"
              className="p-1 rounded hover:bg-[#F3F2F1] text-[#605E5C] hover:text-[#252423]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!dataset ? (
            <div className="flex-1 flex flex-col items-center justify-center p-5 text-center space-y-3">
              <Database className="w-8 h-8 text-[#A19F9D]" />
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#252423]">
                  You haven&apos;t loaded any data yet
                </div>
                <p className="text-[11px] text-[#605E5C] leading-relaxed">
                  Import an Excel workbook, CSV, JSON file, or enter data manually to see your fields here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenDataHub('upload')}
                className="px-3.5 py-1.5 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-semibold rounded-xs transition-colors"
              >
                Get data
              </button>
              <button
                type="button"
                onClick={onCreateBlankTable}
                className="text-[11px] text-[#1D4ED8] hover:underline font-medium"
              >
                or enter data into a blank table
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Field Search */}
              <div className="p-2 border-b border-[#EDEBE9]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-[#605E5C]" />
                  <input
                    type="text"
                    value={fieldSearch}
                    onChange={(e) => setFieldSearch(e.target.value)}
                    placeholder="Search fields..."
                    className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-xs pl-7 pr-6 py-1 text-[11px] text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
                  />
                  {fieldSearch && (
                    <button
                      type="button"
                      onClick={() => setFieldSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#605E5C] hover:text-[#252423]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Dataset Table Tree */}
              <div className="flex-1 overflow-y-auto p-1.5">
                <div
                  onContextMenu={(e) =>
                    openContextMenu(e, {
                      targetType: 'table',
                      targetKey: dataset.id,
                      targetLabel: dataset.name,
                    })
                  }
                  className="group/tbl flex items-center gap-1 px-1.5 py-1.5 text-left text-xs font-semibold text-[#252423] hover:bg-[#F3F2F1] rounded-xs"
                >
                  <button
                    type="button"
                    onClick={() => setIsTableExpanded(!isTableExpanded)}
                    className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#605E5C] shrink-0 transition-transform ${
                        isTableExpanded ? '' : '-rotate-90'
                      }`}
                    />
                    <TableIcon className="w-3.5 h-3.5 text-[#E05E10] shrink-0" />
                    <span className="truncate flex-1">{dataset.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      openContextMenu(e, {
                        targetType: 'table',
                        targetKey: dataset.id,
                        targetLabel: dataset.name,
                      })
                    }
                    title="More table options (New measure, New column, Edit query, Calendar options...)"
                    className="p-0.5 rounded hover:bg-[#E1DFDD] text-[#605E5C] hover:text-[#252423] shrink-0"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isTableExpanded && (
                  <div className="pl-3 mt-0.5 space-y-0.5">
                    {/* DAX Measures (Calculator icon, Power BI style) */}
                    {filteredMeasures.map((measure) => {
                      const isBound =
                        selectedWidget &&
                        (selectedWidget.metric === measure.key ||
                          selectedWidget.xMetric === measure.key ||
                          selectedWidget.zMetric === measure.key);
                      return (
                        <div
                          key={measure.id}
                          onContextMenu={(e) =>
                            openContextMenu(e, {
                              targetType: 'measure',
                              targetKey: measure.key,
                              targetLabel: measure.name,
                              isHidden: measure.isHidden,
                              measureObj: measure,
                            })
                          }
                          className={`group/field flex items-center gap-1 px-1.5 py-1 rounded-xs transition-colors ${
                            isBound
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] font-medium'
                              : 'text-[#252423] hover:bg-[#F3F2F1]'
                          } ${measure.isHidden ? 'opacity-50 italic' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => onFieldClick(measure.key)}
                            title={`${measure.name} = ${measure.formula}`}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left text-xs"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 text-[9px] ${
                                isBound
                                  ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                                  : 'border-[#8A8886] bg-white'
                              }`}
                            >
                              {isBound ? '✓' : ''}
                            </span>
                            <Calculator className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                            <span className="truncate flex-1">{measure.name}</span>
                            {measure.isHidden && (
                              <EyeOff className="w-3 h-3 text-[#8A8886] shrink-0" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              openContextMenu(e, {
                                targetType: 'measure',
                                targetKey: measure.key,
                                targetLabel: measure.name,
                                isHidden: measure.isHidden,
                                measureObj: measure,
                              })
                            }
                            title="Measure options"
                            className="p-0.5 rounded hover:bg-[#E1DFDD] text-[#605E5C] opacity-0 group-hover/field:opacity-100 transition-opacity shrink-0"
                          >
                            <MoreHorizontal className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}

                    {/* Columns & Calculated Columns */}
                    {filteredDataCols.map((col) => {
                      const isBound =
                        selectedWidget &&
                        (selectedWidget.dimension === col.key ||
                          selectedWidget.metric === col.key ||
                          selectedWidget.secondaryDimension === col.key ||
                          selectedWidget.xMetric === col.key ||
                          selectedWidget.zMetric === col.key);

                      return (
                        <div
                          key={col.key}
                          onContextMenu={(e) =>
                            openContextMenu(e, {
                              targetType: 'column',
                              targetKey: col.key,
                              targetLabel: col.label,
                              isHidden: col.isHidden,
                              isCalculated: col.isCalculated,
                            })
                          }
                          className={`group/field flex items-center gap-1 px-1.5 py-1 rounded-xs transition-colors ${
                            isBound
                              ? 'bg-[#FFF3EB] text-[#252423] font-medium'
                              : 'text-[#3B3A39] hover:bg-[#F3F2F1]'
                          } ${col.isHidden ? 'opacity-50 italic' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => onFieldClick(col.key)}
                            title={
                              selectedWidget
                                ? `Bind "${col.label}" to selected visual`
                                : `Create visual with "${col.label}"`
                            }
                            className="flex items-center gap-2 flex-1 min-w-0 text-left text-xs"
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 text-[9px] ${
                                isBound
                                  ? 'bg-[#E05E10] border-[#E05E10] text-white'
                                  : 'border-[#8A8886] bg-white'
                              }`}
                            >
                              {isBound ? '✓' : ''}
                            </span>

                            <span
                              className={`w-4 text-center font-mono text-[10px] font-bold shrink-0 ${
                                col.isCalculated
                                  ? 'text-[#1D4ED8]'
                                  : col.type === 'number'
                                  ? 'text-[#252423]'
                                  : col.type === 'date'
                                  ? 'text-[#E05E10]'
                                  : 'text-[#605E5C]'
                              }`}
                            >
                              {col.isCalculated ? (
                                'fx'
                              ) : col.type === 'number' ? (
                                col.defaultAggregation === 'none' ? '123' : 'Σ'
                              ) : col.type === 'date' ? (
                                <Calendar className="w-3 h-3 inline" />
                              ) : (
                                'Ab'
                              )}
                            </span>

                            <span className="truncate flex-1">{col.label}</span>
                            {col.isHidden && (
                              <EyeOff className="w-3 h-3 text-[#8A8886] shrink-0" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) =>
                              openContextMenu(e, {
                                targetType: 'column',
                                targetKey: col.key,
                                targetLabel: col.label,
                                isHidden: col.isHidden,
                                isCalculated: col.isCalculated,
                              })
                            }
                            title="Column options"
                            className="p-0.5 rounded hover:bg-[#E1DFDD] text-[#605E5C] opacity-0 group-hover/field:opacity-100 transition-opacity shrink-0"
                          >
                            <MoreHorizontal className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer Quick Actions: New Measure + New Column */}
              <div className="p-2 border-t border-[#EDEBE9] bg-[#FAF9F8] grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onNewMeasure?.(null)}
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 bg-white hover:bg-[#EFF6FF] border border-[#D2D0CE] hover:border-[#1D4ED8]/60 rounded-xs text-[11px] font-medium text-[#252423] transition-colors"
                >
                  <Calculator className="w-3 h-3 text-[#1D4ED8] shrink-0" />
                  <span className="truncate">New measure</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onNewCalculatedColumn
                      ? onNewCalculatedColumn()
                      : onOpenDataHub('schema')
                  }
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 bg-white hover:bg-[#FFF3EB] border border-[#D2D0CE] hover:border-[#E05E10]/60 rounded-xs text-[11px] font-medium text-[#252423] transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-[#E05E10] shrink-0" />
                  <span className="truncate">New column</span>
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <CollapsedPaneRail label="Data" onExpand={() => onTogglePane('data')} />
      )}
      </>
      )}

      {/* ==================== POWER BI DATA PANE CONTEXT MENU ==================== */}
      {contextMenu && dataset && (
        <>
          <div
            className="fixed inset-0 z-50"
            onClick={() => setContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu(null);
            }}
          />
          <div
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-50 w-54 bg-white border border-[#C8C6C4] rounded-xs shadow-xl py-1 text-xs text-[#252423] select-none"
          >
            {/* Header / Select */}
            <div className="px-3 py-1.5 text-[11px] font-semibold text-[#605E5C] bg-[#FAF9F8] border-b border-[#EDEBE9] flex items-center justify-between gap-2">
              <span className="truncate">
                {contextMenu.targetType === 'table'
                  ? `Select · ${contextMenu.targetLabel}`
                  : contextMenu.targetLabel}
              </span>
              <span className="text-[9px] uppercase font-mono text-[#8A8886]">
                {contextMenu.targetType}
              </span>
            </div>

            {/* Calculations Group */}
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                onNewMeasure?.(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
            >
              <span>New measure</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                onNewCalculatedColumn?.();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
            >
              <span>New column</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                onNewQuickMeasure?.();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
            >
              <span>New quick measure</span>
            </button>

            {contextMenu.targetType === 'measure' && contextMenu.measureObj && (
              <>
                <div className="my-1 border-t border-[#EDEBE9]" />
                <button
                  type="button"
                  onClick={() => {
                    const m = contextMenu.measureObj!;
                    setContextMenu(null);
                    onNewMeasure?.(m);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                >
                  Edit DAX formula...
                </button>
              </>
            )}

            {contextMenu.targetType === 'column' && contextMenu.isCalculated && (
              <>
                <div className="my-1 border-t border-[#EDEBE9]" />
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onNewCalculatedColumn?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#FFF3EB] text-[#E05E10] font-medium"
                >
                  Edit column formula...
                </button>
              </>
            )}

            {/* Table-specific Data & Refresh Group */}
            {contextMenu.targetType === 'table' && (
              <>
                <div className="my-1 border-t border-[#EDEBE9]" />
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onRefreshModel?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
                >
                  <span>Refresh</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#8A8886]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onEditQuery?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
                >
                  Edit query
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onRefreshModel?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
                >
                  <span>Incremental refresh</span>
                  <RefreshCw className="w-3 h-3 text-[#8A8886]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    onManageAggregations?.();
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
                >
                  Manage aggregations
                </button>
              </>
            )}

            {/* Rename / Delete / Hide Group */}
            <div className="my-1 border-t border-[#EDEBE9]" />
            <button
              type="button"
              onClick={() => {
                const { targetType, targetKey, targetLabel } = contextMenu;
                setContextMenu(null);
                onRequestRename?.(targetType, targetKey, targetLabel);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
            >
              Rename
            </button>
            <button
              type="button"
              onClick={() => {
                const { targetType, targetKey } = contextMenu;
                setContextMenu(null);
                onDeleteModelItem?.(targetType, targetKey);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#FDE7E9] text-[#A4262C]"
            >
              Delete from model
            </button>
            {contextMenu.targetType !== 'table' ? (
              <button
                type="button"
                onClick={() => {
                  const { targetType, targetKey } = contextMenu;
                  setContextMenu(null);
                  if (targetType === 'column' || targetType === 'measure') {
                    onToggleHideItem?.(targetType, targetKey);
                  }
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
              >
                {contextMenu.isHidden ? 'Unhide' : 'Hide'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  setIsTableExpanded(false);
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
              >
                Hide
              </button>
            )}

            {/* Calendar Options */}
            <div className="my-1 border-t border-[#EDEBE9]" />
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                onCalendarOptions?.();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
            >
              Calendar options
            </button>

            {/* View hidden / Unhide all */}
            <div className="my-1 border-t border-[#EDEBE9]" />
            <button
              type="button"
              onClick={() => {
                setViewHidden((prev) => !prev);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center justify-between"
            >
              <span>View hidden</span>
              {viewHidden && <Check className="w-3.5 h-3.5 text-[#E05E10]" />}
            </button>
            <button
              type="button"
              disabled={hiddenCount === 0}
              onClick={() => {
                setContextMenu(null);
                onUnhideAll?.();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] disabled:text-[#A19F9D] disabled:hover:bg-transparent disabled:cursor-not-allowed"
            >
              Unhide all{hiddenCount > 0 ? ` (${hiddenCount})` : ''}
            </button>

            {/* Collapse all / Expand all */}
            <div className="my-1 border-t border-[#EDEBE9]" />
            <button
              type="button"
              onClick={() => {
                setIsTableExpanded(false);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
            >
              Collapse all
            </button>
            <button
              type="button"
              onClick={() => {
                setIsTableExpanded(true);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1]"
            >
              Expand all
            </button>
          </div>
        </>
      )}
    </aside>
  );
};

const CollapsedPaneRail: React.FC<{
  label: string;
  badgeCount?: number;
  onExpand: () => void;
}> = ({ label, badgeCount, onExpand }) => (
  <button
    type="button"
    onClick={onExpand}
    title={`Expand ${label} pane`}
    className="w-9 h-full flex flex-col items-center py-2.5 gap-3 bg-[#FAF9F8] hover:bg-[#F3F2F1] border-r border-[#E1DFDD] last:border-r-0 text-[#3B3A39] transition-colors shrink-0"
  >
    <ChevronLeft className="w-3.5 h-3.5 text-[#605E5C] shrink-0" />
    <span className="text-[11px] font-semibold tracking-wide [writing-mode:vertical-rl] whitespace-nowrap">
      {label}
      {badgeCount ? ` (${badgeCount})` : ''}
    </span>
  </button>
);
