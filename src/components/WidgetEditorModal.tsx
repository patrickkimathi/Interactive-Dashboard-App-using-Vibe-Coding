import React, { useState, useEffect } from 'react';
import {
  WidgetConfig,
  ColumnMeta,
  ChartType,
  AggregationType,
  PaletteName,
  DateGranularity,
  Measure,
} from '../types/dashboard';
import { findMeasureByKey, isMeasureKey } from '../utils/measureEngine';
import {
  DEFAULT_CANVAS_WIDTH,
  WIDGET_SIZE_PRESETS,
  colSpanFromWidth,
  getDefaultWidgetSize,
  getMinWidgetSize,
} from '../utils/canvasLayout';
import { X, Check, Lock, Unlock, Scaling } from 'lucide-react';

interface WidgetEditorModalProps {
  isOpen: boolean;
  widget: WidgetConfig | null;
  columns: ColumnMeta[];
  measures?: Measure[];
  onSave: (widget: WidgetConfig) => void;
  onClose: () => void;
}

export const WidgetEditorModal: React.FC<WidgetEditorModalProps> = ({
  isOpen,
  widget,
  columns,
  measures = [],
  onSave,
  onClose,
}) => {
  const [formData, setFormData] = useState<WidgetConfig>({
    id: `widget_${Date.now()}`,
    title: 'New Visual',
    description: '',
    chartType: 'bar',
    colSpan: 6,
    dimension: columns[0]?.key || '',
    secondaryDimension: '',
    metric: columns.find((c) => c.type === 'number')?.key || columns[0]?.key || '',
    xMetric: '',
    zMetric: '',
    dateGranularity: 'raw',
    aggregation: 'sum',
    colorPalette: 'mavennet',
    limit: 10,
    sortBy: 'value_desc',
    showGrid: true,
    showLegend: true,
    prefix: '',
    suffix: '',
    benchmarkGoal: undefined,
  });

  useEffect(() => {
    const numCols = columns.filter((c) => c.type === 'number');
    if (widget) {
      const def = getDefaultWidgetSize(widget.chartType, widget.colSpan, DEFAULT_CANVAS_WIDTH);
      setFormData({
        ...widget,
        width: widget.width ?? def.width,
        height: widget.height ?? def.height,
        dateGranularity: widget.dateGranularity || 'raw',
        secondaryDimension: widget.secondaryDimension || '',
        xMetric: widget.xMetric || (widget.chartType === 'scatter' ? numCols[0]?.key || '' : ''),
        zMetric: widget.zMetric || '',
      });
    } else {
      const defaultNum = numCols[0]?.key || columns[0]?.key || '';
      const secondNum = numCols[1]?.key || defaultNum;
      const defaultCat =
        columns.find((c) => c.type === 'string' || c.type === 'date')?.key ||
        columns[0]?.key ||
        '';
      const defaultCol = columns.find((c) => c.key === defaultNum);
      const def = getDefaultWidgetSize('bar', 6, DEFAULT_CANVAS_WIDTH);
      setFormData({
        id: `widget_${Date.now()}`,
        title: 'New Visual',
        description: '',
        chartType: 'bar',
        colSpan: 6,
        width: def.width,
        height: def.height,
        dimension: defaultCat,
        secondaryDimension: '',
        metric: defaultNum,
        xMetric: secondNum,
        zMetric: '',
        dateGranularity: 'raw',
        aggregation: 'sum',
        colorPalette: 'mavennet',
        limit: 10,
        sortBy: 'value_desc',
        showGrid: true,
        showLegend: true,
        prefix: defaultCol?.isCurrency ? '$' : '',
        suffix: defaultCol?.isPercentage ? '%' : '',
        benchmarkGoal: undefined,
      });
    }
  }, [widget, columns]);

  if (!isOpen) return null;

  const chartTypes: { type: ChartType; label: string; desc: string }[] = [
    { type: 'kpi', label: 'KPI Card', desc: 'Headline metric with target progress' },
    { type: 'bar', label: 'Clustered Column', desc: 'Vertical bars (splits by 2nd series)' },
    { type: 'stacked_bar', label: 'Stacked Column', desc: 'Part-to-whole stacked columns' },
    { type: 'horizontal_bar', label: 'Clustered Bar', desc: 'Ranked horizontal bars' },
    { type: 'line', label: 'Line Chart', desc: 'Single or multi-series trend lines' },
    { type: 'area', label: 'Area Chart', desc: 'Volume fill (stacks by 2nd series)' },
    { type: 'donut', label: 'Donut Chart', desc: 'Proportional share of total' },
    { type: 'scatter', label: 'Scatter / Bubble', desc: '2-metric correlation + bubble size' },
    { type: 'radar', label: 'Radar Polygon', desc: 'Multi-axis category scores' },
    { type: 'funnel', label: 'Funnel Pipeline', desc: 'Step-by-step drop-off view' },
    { type: 'heatmap', label: 'Matrix Heatmap', desc: '2D matrix across two dimensions' },
    { type: 'table', label: 'Summary Table', desc: 'Aggregated analytical ledger' },
  ];

  const palettes: { name: PaletteName; label: string; preview: string[] }[] = [
    { name: 'mavennet', label: 'Mavennet Brand', preview: ['#E05E10', '#1D4ED8', '#0D9488'] },
    { name: 'indigo', label: 'Royal Blue', preview: ['#1D4ED8', '#E05E10', '#10b981'] },
    { name: 'emerald', label: 'Forest Emerald', preview: ['#10b981', '#06b6d4', '#1D4ED8'] },
    { name: 'amber', label: 'Warm Sunset', preview: ['#E05E10', '#f59e0b', '#1D4ED8'] },
    { name: 'rose', label: 'Crimson Rose', preview: ['#f43f5e', '#E05E10', '#1D4ED8'] },
    { name: 'cyan', label: 'Ocean Teal', preview: ['#06b6d4', '#1D4ED8', '#E05E10'] },
    { name: 'monochrome', label: 'Executive Slate', preview: ['#252423', '#605E5C', '#A19F9D'] },
  ];

  const selectedDimCol = columns.find((c) => c.key === formData.dimension);
  const numericColumns = columns.filter((c) => c.type === 'number');
  const supportsSecondaryDimension = [
    'bar',
    'stacked_bar',
    'horizontal_bar',
    'line',
    'area',
    'heatmap',
  ].includes(formData.chartType);
  const supportsDateGranularity =
    selectedDimCol?.type === 'date' &&
    ['line', 'area', 'bar', 'stacked_bar', 'table'].includes(formData.chartType);

  const handleChartTypeSelect = (nextType: ChartType) => {
    const next: WidgetConfig = { ...formData, chartType: nextType };
    if (nextType === 'stacked_bar' && !next.secondaryDimension) {
      const altCat = columns.find(
        (c) => c.key !== next.dimension && (c.type === 'string' || c.type === 'boolean')
      );
      if (altCat) next.secondaryDimension = altCat.key;
    }
    if (nextType === 'scatter' && !next.xMetric) {
      const altNum = numericColumns.find((c) => c.key !== next.metric) || numericColumns[0];
      if (altNum) next.xMetric = altNum.key;
    }
    setFormData(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { minWidth, minHeight } = getMinWidgetSize(formData.chartType);
    const def = getDefaultWidgetSize(formData.chartType, formData.colSpan, DEFAULT_CANVAS_WIDTH);
    const finalW = Math.max(minWidth, Math.round(formData.width ?? def.width));
    const finalH = Math.max(minHeight, Math.round(formData.height ?? def.height));
    onSave({
      ...formData,
      width: finalW,
      height: finalH,
      x: formData.x !== undefined ? Math.max(0, Math.round(formData.x)) : undefined,
      y: formData.y !== undefined ? Math.max(0, Math.round(formData.y)) : undefined,
      colSpan: colSpanFromWidth(finalW, DEFAULT_CANVAS_WIDTH),
      secondaryDimension: formData.secondaryDimension || undefined,
      xMetric: formData.chartType === 'scatter' ? formData.xMetric || undefined : undefined,
      zMetric: formData.chartType === 'scatter' ? formData.zMetric || undefined : undefined,
      dateGranularity: supportsDateGranularity ? formData.dateGranularity : 'raw',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-2xl max-h-[90vh] bg-white border border-[#D2D0CE] rounded-md shadow-2xl flex flex-col z-10 overflow-hidden text-[#252423]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <div>
            <h2 className="text-sm font-semibold text-[#252423]">
              {widget ? 'Configure Visual' : 'Insert New Visual'}
            </h2>
            <p className="text-[11px] text-[#605E5C] mt-0.5">
              Customize chart type, multi-series splits, date hierarchy, aggregations, and formatting
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#EDEBE9] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Title & Description */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Visual Title
              </label>
              <input
                type="text"
                required
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g. Revenue by Region"
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Subtitle (Optional)
              </label>
              <input
                type="text"
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Short contextual note"
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
              />
            </div>
          </div>

          {/* Chart Type Selection */}
          <div>
            <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1.5">
              Visualization Type
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {chartTypes.map((ct) => (
                <button
                  type="button"
                  key={ct.type}
                  onClick={() => handleChartTypeSelect(ct.type)}
                  className={`p-2 rounded-sm border text-left transition-all ${
                    formData.chartType === ct.type
                      ? 'bg-[#FFF3EB] border-[#E05E10] text-[#252423] ring-1 ring-[#E05E10]/30'
                      : 'bg-[#FAF9F8] border-[#E1DFDD] text-[#3B3A39] hover:border-[#C8C6C4] hover:bg-[#F3F2F1]'
                  }`}
                >
                  <div className="text-xs font-semibold">{ct.label}</div>
                  <div className="text-[10px] text-[#605E5C] mt-0.5 line-clamp-1">{ct.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Dimension & Metric Bindings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {formData.chartType !== 'kpi' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  {formData.chartType === 'scatter'
                    ? 'Point Label / Grouping'
                    : 'Primary Dimension (X-Axis / Category)'}
                </label>
                <select
                  value={formData.dimension}
                  onChange={(e) => {
                    const nextDim = e.target.value;
                    const nextCol = columns.find((c) => c.key === nextDim);
                    setFormData({
                      ...formData,
                      dimension: nextDim,
                      dateGranularity:
                        nextCol?.type === 'date'
                          ? formData.dateGranularity || 'month'
                          : 'raw',
                      sortBy: nextCol?.type === 'date' ? 'label_asc' : formData.sortBy,
                    });
                  }}
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                >
                  {formData.chartType === 'scatter' && (
                    <option value="__raw__">Individual Records (No Grouping)</option>
                  )}
                  {columns.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label} ({col.type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {supportsDateGranularity && (
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Date Hierarchy / Granularity
                </label>
                <select
                  value={formData.dateGranularity || 'raw'}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      dateGranularity: e.target.value as DateGranularity,
                      sortBy: 'label_asc',
                    })
                  }
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                >
                  <option value="raw">Exact Raw Date</option>
                  <option value="day">Daily</option>
                  <option value="week">Weekly (ISO Week)</option>
                  <option value="month">Monthly</option>
                  <option value="quarter">Quarterly</option>
                  <option value="year">Yearly</option>
                </select>
              </div>
            )}

            {supportsSecondaryDimension && (
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  {formData.chartType === 'heatmap'
                    ? 'Secondary Dimension (Columns)'
                    : 'Legend / Split Series By (Optional)'}
                </label>
                <select
                  value={formData.secondaryDimension || ''}
                  onChange={(e) =>
                    setFormData({ ...formData, secondaryDimension: e.target.value })
                  }
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                >
                  <option value="">None (Single Series)</option>
                  {columns
                    .filter((c) => c.key !== formData.dimension)
                    .map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.label} ({col.type})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {formData.chartType === 'scatter' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    X-Axis Numeric Metric
                  </label>
                  <select
                    value={formData.xMetric || ''}
                    onChange={(e) => setFormData({ ...formData, xMetric: e.target.value })}
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                  >
                    <option value="">Record Count</option>
                    {measures.length > 0 && (
                      <optgroup label="DAX Measures">
                        {measures.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name} (DAX)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Numeric Columns">
                      {numericColumns.map((col) => (
                        <option key={col.key} value={col.key}>
                          {col.label}
                          {col.isCalculated ? ' (fx)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    Bubble Size Metric (Z-Axis)
                  </label>
                  <select
                    value={formData.zMetric || ''}
                    onChange={(e) => setFormData({ ...formData, zMetric: e.target.value })}
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                  >
                    <option value="">Uniform Dot Size</option>
                    {measures.length > 0 && (
                      <optgroup label="DAX Measures">
                        {measures.map((m) => (
                          <option key={m.key} value={m.key}>
                            {m.name} (DAX)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Numeric Columns">
                      {numericColumns.map((col) => (
                        <option key={col.key} value={col.key}>
                          {col.label}
                          {col.isCalculated ? ' (fx)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                {formData.chartType === 'scatter'
                  ? 'Y-Axis Numeric Metric'
                  : 'Metric Field (Y-Axis / Value)'}
              </label>
              <select
                value={formData.metric}
                onChange={(e) => {
                  const mKey = e.target.value;
                  const measure = findMeasureByKey(measures, mKey);
                  if (measure) {
                    setFormData({
                      ...formData,
                      metric: mKey,
                      prefix: measure.format === 'currency' ? '$' : '',
                      suffix: measure.format === 'percentage' ? '%' : '',
                    });
                    return;
                  }
                  const col = columns.find((c) => c.key === mKey);
                  setFormData({
                    ...formData,
                    metric: mKey,
                    aggregation:
                      col?.defaultAggregation && col.defaultAggregation !== 'none'
                        ? col.defaultAggregation
                        : formData.aggregation,
                    prefix: col?.isCurrency ? '$' : '',
                    suffix: col?.isPercentage ? '%' : '',
                  });
                }}
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
              >
                <option value="__count__">Row Count / Number of Records</option>
                {measures.length > 0 && (
                  <optgroup label="DAX Measures">
                    {measures.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.name} (DAX)
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Table Columns">
                  {columns.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}{' '}
                      {col.isCalculated
                        ? '(fx)'
                        : col.type === 'number'
                        ? '(Numeric)'
                        : `(${col.type})`}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Aggregation Function
              </label>
              {isMeasureKey(formData.metric) ? (
                <div className="w-full bg-[#EFF6FF] border border-[#BFDBFE] rounded-sm px-2.5 py-1.5 text-xs text-[#1D4ED8] font-medium">
                  Defined by DAX Measure formula
                </div>
              ) : (
                <select
                  value={formData.aggregation}
                  onChange={(e) =>
                    setFormData({ ...formData, aggregation: e.target.value as AggregationType })
                  }
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                >
                  <option value="sum">Sum</option>
                  <option value="avg">Average / Mean</option>
                  <option value="count">Count of records</option>
                  <option value="max">Maximum</option>
                  <option value="min">Minimum</option>
                  <option value="median">Median</option>
                </select>
              )}
            </div>
          </div>

          {/* Custom Dimensions & Position (px) */}
          {(() => {
            const { minWidth, minHeight } = getMinWidgetSize(formData.chartType);
            const def = getDefaultWidgetSize(
              formData.chartType,
              formData.colSpan,
              DEFAULT_CANVAS_WIDTH
            );
            const curW = Math.round(formData.width ?? def.width);
            const curH = Math.round(formData.height ?? def.height);

            return (
              <div className="p-3 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#252423] flex items-center gap-1.5">
                    <Scaling className="w-3.5 h-3.5 text-[#E05E10]" />
                    Visual Dimensions &amp; Position (px)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1">
                      {WIDGET_SIZE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.description}
                          onClick={() => {
                            const sz = preset.getSize(
                              DEFAULT_CANVAS_WIDTH,
                              formData.chartType
                            );
                            setFormData({
                              ...formData,
                              width: sz.width,
                              height: sz.height,
                              colSpan: colSpanFromWidth(sz.width, DEFAULT_CANVAS_WIDTH),
                            });
                          }}
                          className="px-2 py-0.5 text-[10px] font-medium bg-white hover:bg-[#FFF3EB] hover:text-[#E05E10] hover:border-[#E05E10] border border-[#D2D0CE] rounded-xs text-[#3B3A39] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          lockAspectRatio: !formData.lockAspectRatio,
                        })
                      }
                      title={
                        formData.lockAspectRatio
                          ? 'Aspect ratio locked'
                          : 'Lock aspect ratio'
                      }
                      className={`p-1 rounded-xs border transition-colors ${
                        formData.lockAspectRatio
                          ? 'bg-[#FFF3EB] border-[#E05E10] text-[#E05E10]'
                          : 'bg-white border-[#D2D0CE] text-[#605E5C] hover:text-[#252423]'
                      }`}
                    >
                      {formData.lockAspectRatio ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Width (px)
                    </label>
                    <input
                      type="number"
                      min={minWidth}
                      max={2400}
                      step={8}
                      value={curW}
                      onChange={(e) => {
                        const nextW = Math.max(minWidth, Number(e.target.value) || minWidth);
                        const nextH =
                          formData.lockAspectRatio && curW > 0 && curH > 0
                            ? Math.max(minHeight, Math.round(nextW / (curW / curH)))
                            : curH;
                        setFormData({
                          ...formData,
                          width: nextW,
                          height: nextH,
                          colSpan: colSpanFromWidth(nextW, DEFAULT_CANVAS_WIDTH),
                        });
                      }}
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Height (px)
                    </label>
                    <input
                      type="number"
                      min={minHeight}
                      max={1800}
                      step={8}
                      value={curH}
                      onChange={(e) => {
                        const nextH = Math.max(minHeight, Number(e.target.value) || minHeight);
                        const nextW =
                          formData.lockAspectRatio && curW > 0 && curH > 0
                            ? Math.max(minWidth, Math.round(nextH * (curW / curH)))
                            : curW;
                        setFormData({
                          ...formData,
                          width: nextW,
                          height: nextH,
                          colSpan: colSpanFromWidth(nextW, DEFAULT_CANVAS_WIDTH),
                        });
                      }}
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      X Position (px)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={8}
                      value={formData.x ?? ''}
                      placeholder="Auto"
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          x: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#E05E10]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-[#605E5C] mb-1">
                      Y Position (px)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={8}
                      value={formData.y ?? ''}
                      placeholder="Auto"
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          y: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#E05E10]"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Prefix & Suffix */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Value Prefix
              </label>
              <input
                type="text"
                value={formData.prefix || ''}
                onChange={(e) => setFormData({ ...formData, prefix: e.target.value })}
                placeholder="e.g. $ or €"
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Value Suffix
              </label>
              <input
                type="text"
                value={formData.suffix || ''}
                onChange={(e) => setFormData({ ...formData, suffix: e.target.value })}
                placeholder="e.g. % or hrs"
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
              />
            </div>
          </div>

          {/* Benchmark Target or Limit + Sorting */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {formData.chartType === 'kpi' ? (
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Benchmark Target (Optional)
                </label>
                <input
                  type="number"
                  value={formData.benchmarkGoal || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      benchmarkGoal: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  placeholder="e.g. 500000"
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Max Items Limit
                </label>
                <select
                  value={formData.limit || 10}
                  onChange={(e) => setFormData({ ...formData, limit: Number(e.target.value) })}
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                >
                  <option value={5}>Top 5 items</option>
                  <option value={8}>Top 8 items</option>
                  <option value={10}>Top 10 items</option>
                  <option value={15}>Top 15 items</option>
                  <option value={50}>Up to 50 items</option>
                  <option value={200}>Up to 200 items</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                Sorting Order
              </label>
              <select
                value={formData.sortBy || 'value_desc'}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    sortBy: e.target.value as 'value_desc' | 'value_asc' | 'label_asc',
                  })
                }
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
              >
                <option value="value_desc">Highest Value First</option>
                <option value="value_asc">Lowest Value First</option>
                <option value="label_asc">Chronological / Alphabetical</option>
              </select>
            </div>
          </div>

          {/* Color Palette */}
          <div>
            <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1.5">
              Color Palette
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {palettes.map((p) => (
                <button
                  type="button"
                  key={p.name}
                  onClick={() => setFormData({ ...formData, colorPalette: p.name })}
                  className={`p-2 rounded-sm border flex items-center justify-between transition-all ${
                    formData.colorPalette === p.name
                      ? 'bg-[#FFF3EB] border-[#E05E10] text-[#252423]'
                      : 'bg-[#FAF9F8] border-[#E1DFDD] text-[#3B3A39] hover:bg-[#F3F2F1]'
                  }`}
                >
                  <span className="text-xs font-medium">{p.label}</span>
                  <div className="flex gap-1">
                    {p.preview.map((color, idx) => (
                      <span
                        key={idx}
                        className="w-3 h-3 rounded-full border border-black/10"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Toggle Switches */}
          {formData.chartType !== 'kpi' && formData.chartType !== 'table' && (
            <div className="flex items-center gap-6 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#3B3A39] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.showGrid ?? true}
                  onChange={(e) => setFormData({ ...formData, showGrid: e.target.checked })}
                  className="rounded-xs border-[#8A8886] accent-[#E05E10] focus:ring-0"
                />
                Show Gridlines
              </label>

              <label className="flex items-center gap-2 text-xs text-[#3B3A39] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.showLegend ?? true}
                  onChange={(e) => setFormData({ ...formData, showLegend: e.target.checked })}
                  className="rounded-xs border-[#8A8886] accent-[#E05E10] focus:ring-0"
                />
                Show Legend
              </label>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#E1DFDD]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm transition-colors flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              {widget ? 'Apply Changes' : 'Insert Visual'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
