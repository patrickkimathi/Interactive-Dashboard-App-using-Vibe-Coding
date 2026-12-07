import React, { useState } from 'react';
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
import { WidgetCard } from './WidgetCard';
import { Plus, BarChart3, Sparkles, X, Info } from 'lucide-react';

interface WidgetGridProps {
  widgets: WidgetConfig[];
  records: DataRecord[];
  columns: ColumnMeta[];
  measures?: Measure[];
  selectedWidgetId?: string | null;
  activeTemplateId?: DashboardTemplateId | null;
  onSelectWidget?: (widgetId: string) => void;
  onEditWidget: (widget: WidgetConfig) => void;
  onRenameWidgetTitle: (widgetId: string, newTitle: string) => void;
  onResizeWidgetWidth: (widgetId: string, newSpan: 4 | 6 | 8 | 12) => void;
  onReorderWidgets: (sourceId: string, targetId: string) => void;
  onDeleteWidget: (widgetId: string) => void;
  onDuplicateWidget: (widget: WidgetConfig) => void;
  onMoveWidget: (widgetId: string, direction: 'prev' | 'next') => void;
  onQuickChartTypeChange: (widgetId: string, newType: ChartType) => void;
  onDateGranularityChange: (widgetId: string, granularity: DateGranularity) => void;
  onToggleWidth: (widgetId: string) => void;
  onFilterSelect?: (dimension: string, value: string) => void;
  onApplyTemplate: (templateId: DashboardTemplateId) => void;
  onAddWidget: () => void;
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
  onResizeWidgetWidth,
  onReorderWidgets,
  onDeleteWidget,
  onDuplicateWidget,
  onMoveWidget,
  onQuickChartTypeChange,
  onDateGranularityChange,
  onToggleWidth,
  onFilterSelect,
  onApplyTemplate,
  onAddWidget,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [showTip, setShowTip] = useState(true);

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
              onClick={() => onApplyTemplate(tpl.id)}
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
    <div className="space-y-3.5">
      {/* One-Click Auto-Dashboard Template Strip (excluded from PDF/PNG/Print) */}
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
                onClick={() => onApplyTemplate(tpl.id)}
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

        <button
          type="button"
          onClick={onAddWidget}
          className="px-2.5 py-1 rounded-sm text-[11px] font-semibold bg-[#E05E10] hover:bg-[#C24D0A] text-white flex items-center gap-1 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Chart</span>
        </button>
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
              Click any bar or slice to filter all charts · Double-click any title to rename · Drag grip to reorder or right edge to resize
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

      {/* Draggable / Resizable Chart Grid */}
      <div className="grid grid-cols-12 gap-4">
        {widgets.map((widget, idx) => (
          <WidgetCard
            key={widget.id}
            widget={widget}
            records={records}
            columns={columns}
            measures={measures}
            isSelected={selectedWidgetId === widget.id}
            isDragOver={dragOverId === widget.id && draggingId !== widget.id}
            onSelect={onSelectWidget}
            onEdit={onEditWidget}
            onRenameTitle={onRenameWidgetTitle}
            onResizeWidth={onResizeWidgetWidth}
            onDelete={onDeleteWidget}
            onDuplicate={onDuplicateWidget}
            onMove={onMoveWidget}
            onQuickChartTypeChange={onQuickChartTypeChange}
            onDateGranularityChange={onDateGranularityChange}
            onToggleWidth={onToggleWidth}
            onFilterSelect={onFilterSelect}
            onDragStartCard={(id) => setDraggingId(id)}
            onDragOverCard={(id) => {
              if (draggingId && id !== draggingId) setDragOverId(id);
            }}
            onDropOnCard={(targetId) => {
              if (draggingId && draggingId !== targetId) {
                onReorderWidgets(draggingId, targetId);
              }
              setDraggingId(null);
              setDragOverId(null);
            }}
            onDragEndCard={() => {
              setDraggingId(null);
              setDragOverId(null);
            }}
            canMovePrev={idx > 0}
            canMoveNext={idx < widgets.length - 1}
          />
        ))}
      </div>
    </div>
  );
};
