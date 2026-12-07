import React, { useState, useEffect } from 'react';
import { Dataset, AggregationType, ColumnMeta } from '../types/dashboard';
import { X, Calendar, Sliders, Edit3, Check } from 'lucide-react';

export type ModelToolDialogState =
  | { kind: 'manage_aggregations' }
  | { kind: 'calendar_options' }
  | {
      kind: 'rename';
      targetType: 'table' | 'column' | 'measure';
      targetId: string;
      currentName: string;
    };

interface ModelToolsModalProps {
  dialog: ModelToolDialogState | null;
  dataset: Dataset | null;
  onSaveAggregations: (updates: Record<string, AggregationType | 'none'>) => void;
  onGenerateCalendarColumns: (params: {
    dateColumnKey: string;
    parts: ('year' | 'quarter' | 'month_name' | 'month_number' | 'year_month' | 'day_of_week')[];
  }) => void;
  onRenameTarget: (params: {
    targetType: 'table' | 'column' | 'measure';
    targetId: string;
    newName: string;
  }) => void;
  onClose: () => void;
}

export const ModelToolsModal: React.FC<ModelToolsModalProps> = ({
  dialog,
  dataset,
  onSaveAggregations,
  onGenerateCalendarColumns,
  onRenameTarget,
  onClose,
}) => {
  const numericCols: ColumnMeta[] = (dataset?.columns || []).filter(
    (c) => c.type === 'number'
  );
  const dateCols: ColumnMeta[] = (dataset?.columns || []).filter(
    (c) => c.type === 'date'
  );

  const [aggDraft, setAggDraft] = useState<Record<string, AggregationType | 'none'>>({});
  const [selectedDateCol, setSelectedDateCol] = useState('');
  const [calendarParts, setCalendarParts] = useState<
    ('year' | 'quarter' | 'month_name' | 'month_number' | 'year_month' | 'day_of_week')[]
  >(['year', 'quarter', 'month_name', 'year_month']);
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    if (!dialog || !dataset) return;
    if (dialog.kind === 'manage_aggregations') {
      const initial: Record<string, AggregationType | 'none'> = {};
      numericCols.forEach((c) => {
        initial[c.key] = c.defaultAggregation || 'sum';
      });
      setAggDraft(initial);
    } else if (dialog.kind === 'calendar_options') {
      setSelectedDateCol(dateCols[0]?.key || dataset.columns[0]?.key || '');
      setCalendarParts(['year', 'quarter', 'month_name', 'year_month']);
    } else if (dialog.kind === 'rename') {
      setRenameDraft(dialog.currentName);
    }
  }, [dialog, dataset]);

  if (!dialog || !dataset) return null;

  const togglePart = (
    part: 'year' | 'quarter' | 'month_name' | 'month_number' | 'year_month' | 'day_of_week'
  ) => {
    setCalendarParts((prev) =>
      prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dialog.kind === 'manage_aggregations') {
      onSaveAggregations(aggDraft);
      onClose();
    } else if (dialog.kind === 'calendar_options') {
      if (!selectedDateCol || calendarParts.length === 0) return;
      onGenerateCalendarColumns({
        dateColumnKey: selectedDateCol,
        parts: calendarParts,
      });
      onClose();
    } else if (dialog.kind === 'rename') {
      const trimmed = renameDraft.trim();
      if (!trimmed) return;
      onRenameTarget({
        targetType: dialog.targetType,
        targetId: dialog.targetId,
        newName: trimmed,
      });
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 no-export"
      data-no-export="true"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-white border border-[#D2D0CE] rounded-md shadow-2xl overflow-hidden z-10 text-[#252423]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {dialog.kind === 'manage_aggregations' && (
              <>
                <Sliders className="w-4 h-4 text-[#E05E10]" />
                <span>Manage Aggregations</span>
              </>
            )}
            {dialog.kind === 'calendar_options' && (
              <>
                <Calendar className="w-4 h-4 text-[#1D4ED8]" />
                <span>Calendar Options (Date Hierarchy)</span>
              </>
            )}
            {dialog.kind === 'rename' && (
              <>
                <Edit3 className="w-4 h-4 text-[#E05E10]" />
                <span>
                  Rename{' '}
                  {dialog.targetType === 'table'
                    ? 'Table'
                    : dialog.targetType === 'measure'
                    ? 'Measure'
                    : 'Column'}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#EDEBE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {dialog.kind === 'manage_aggregations' && (
            <div className="space-y-2.5">
              <p className="text-[11px] text-[#605E5C]">
                Configure default summarization used when numeric fields are added to visuals.
              </p>
              {numericCols.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#605E5C]">
                  No numeric columns found in this table.
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-[#EDEBE9] border border-[#E1DFDD] rounded-sm">
                  {numericCols.map((col) => (
                    <div
                      key={col.key}
                      className="flex items-center justify-between gap-3 px-3 py-2 bg-white"
                    >
                      <span className="text-xs font-medium text-[#252423] truncate">
                        Σ {col.label}
                      </span>
                      <select
                        value={aggDraft[col.key] || 'sum'}
                        onChange={(e) =>
                          setAggDraft({
                            ...aggDraft,
                            [col.key]: e.target.value as AggregationType | 'none',
                          })
                        }
                        className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423]"
                      >
                        <option value="sum">Sum</option>
                        <option value="avg">Average</option>
                        <option value="count">Count</option>
                        <option value="min">Minimum</option>
                        <option value="max">Maximum</option>
                        <option value="median">Median</option>
                        <option value="none">Don&apos;t summarize</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {dialog.kind === 'calendar_options' && (
            <div className="space-y-3">
              <p className="text-[11px] text-[#605E5C]">
                Automatically create reusable Calendar / Date Hierarchy columns from a date column.
              </p>
              {dateCols.length === 0 ? (
                <div className="p-3 bg-[#FFF3EB] border border-[#E05E10]/30 rounded-sm text-xs text-[#252423]">
                  No Date-typed column detected yet. Select a column below or change a column&apos;s type to Date in Power Query.
                </div>
              ) : null}
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Source Date Column
                </label>
                <select
                  value={selectedDateCol}
                  onChange={(e) => setSelectedDateCol(e.target.value)}
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                >
                  {(dateCols.length > 0 ? dateCols : dataset.columns).map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label} ({c.type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1.5">
                  Calendar Columns to Generate
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'year', label: 'Year (2026)' },
                      { id: 'quarter', label: 'Quarter (Q1–Q4)' },
                      { id: 'month_name', label: 'Month Name (Jan)' },
                      { id: 'month_number', label: 'Month Number (1–12)' },
                      { id: 'year_month', label: 'Year-Month (2026-01)' },
                      { id: 'day_of_week', label: 'Day of Week (Mon)' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm text-xs cursor-pointer hover:border-[#E05E10]/50"
                    >
                      <input
                        type="checkbox"
                        checked={calendarParts.includes(item.id)}
                        onChange={() => togglePart(item.id)}
                        className="accent-[#E05E10]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {dialog.kind === 'rename' && (
            <div>
              <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                New Name
              </label>
              <input
                type="text"
                autoFocus
                required
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-3 py-2 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E1DFDD]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
