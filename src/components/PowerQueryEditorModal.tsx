import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Dataset,
  DataRecord,
  ColumnMeta,
  ColumnType,
  QueryStep,
  QueryParameter,
} from '../types/dashboard';
import {
  runQueryPipeline,
  profileColumns,
  formatStepFormula,
} from '../utils/powerQueryEngine';
import {
  downloadCSV,
  downloadExcel,
  downloadJSON,
  parseCSV,
  parseExcelWorkbook,
  parseJSON,
} from '../utils/dataEngine';
import {
  PowerQueryDialog,
  ActiveDialogState,
} from './PowerQueryDialog';
import {
  PowerQueryUtilityModals,
  PQUtilityDialogState,
} from './PowerQueryUtilityModals';
import {
  Check,
  X,
  Filter,
  ArrowUpAZ,
  ArrowDownZA,
  Trash2,
  Columns,
  Replace,
  SplitSquareHorizontal,
  Combine,
  Layers,
  Sigma,
  Calendar,
  Type,
  Hash,
  GitMerge,
  ListPlus,
  Copy,
  Calculator,
  ArrowDownToLine,
  ArrowUpToLine,
  Repeat,
  RotateCcw,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  Scissors,
  Sparkles,
  Table as TableIcon,
  Eraser,
  Heading,
  BarChart2,
  Database,
  Sliders,
  Download,
  RefreshCw,
  Settings2,
  FileCode2,
  FileSpreadsheet,
} from 'lucide-react';

interface PowerQueryEditorModalProps {
  isOpen: boolean;
  dataset: Dataset | null;
  onApplyTransformation: (payload: {
    queryName: string;
    queryDescription?: string;
    sourceRecords: DataRecord[];
    querySteps: QueryStep[];
    queryParameters: QueryParameter[];
    transformedRecords: DataRecord[];
    transformedColumns: ColumnMeta[];
  }) => void;
  onClose: () => void;
}

type PQRibbonTab = 'home' | 'transform' | 'add_column' | 'combine';

export const PowerQueryEditorModal: React.FC<PowerQueryEditorModalProps> = ({
  isOpen,
  dataset,
  onApplyTransformation,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<PQRibbonTab>('home');
  const [queryName, setQueryName] = useState('');
  const [queryDescription, setQueryDescription] = useState('');
  const [steps, setSteps] = useState<QueryStep[]>([]);
  const [parameters, setParameters] = useState<QueryParameter[]>([]);
  const [customSourceRecords, setCustomSourceRecords] = useState<DataRecord[] | null>(null);
  const [previewStepIndex, setPreviewStepIndex] = useState<number>(-1); // -1 = Source, >= 0 = steps[idx]
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [showProfiling, setShowProfiling] = useState<boolean>(true);
  const [dialog, setDialog] = useState<ActiveDialogState | null>(null);
  const [utilityDialog, setUtilityDialog] = useState<PQUtilityDialogState | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [pqStatusMsg, setPqStatusMsg] = useState<string | null>(null);
  const [openTypeMenuCol, setOpenTypeMenuCol] = useState<string | null>(null);
  const newSourceInputRef = useRef<HTMLInputElement | null>(null);

  const sourceRecords = useMemo(() => {
    if (customSourceRecords) return customSourceRecords;
    if (!dataset) return [];
    return dataset.sourceRecords && dataset.sourceRecords.length > 0
      ? dataset.sourceRecords
      : dataset.records;
  }, [dataset, customSourceRecords]);

  useEffect(() => {
    if (isOpen && dataset) {
      const initialSteps = dataset.querySteps ? [...dataset.querySteps] : [];
      setQueryName(dataset.name);
      setQueryDescription(dataset.description || '');
      setSteps(initialSteps);
      setParameters(dataset.queryParameters ? [...dataset.queryParameters] : []);
      setCustomSourceRecords(null);
      setPreviewStepIndex(initialSteps.length - 1);
      setSelectedColumns(dataset.columns[0] ? [dataset.columns[0].key] : []);
      setDialog(null);
      setUtilityDialog(null);
      setShowExportMenu(false);
      setOpenTypeMenuCol(null);
    }
  }, [isOpen, dataset]);

  const flashPqStatus = (msg: string) => {
    setPqStatusMsg(msg);
    setTimeout(() => setPqStatusMsg(null), 2400);
  };

  const handleNewSourceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      let parsed: DataRecord[] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const wb = parseExcelWorkbook(await file.arrayBuffer());
        const first = wb.sheetNames[0];
        parsed = first ? wb.sheets[first] || [] : [];
      } else if (lower.endsWith('.json')) {
        parsed = parseJSON(await file.text());
      } else {
        parsed = parseCSV(await file.text());
      }
      if (parsed.length === 0) {
        flashPqStatus('Selected file had no tabular rows.');
        return;
      }
      setCustomSourceRecords(parsed);
      setQueryName(file.name.replace(/\.(xlsx|xls|csv|tsv|json)$/i, ''));
      setSteps([]);
      setPreviewStepIndex(-1);
      setSelectedColumns(Object.keys(parsed[0] || {}).slice(0, 1));
      flashPqStatus(`Loaded new source "${file.name}" (${parsed.length} rows).`);
    } catch {
      flashPqStatus('Could not read the selected source file.');
    }
  };

  // Execute pipeline up to selected Applied Step (Time-Travel Preview)
  const previewResult = useMemo(() => {
    if (!isOpen || !dataset) {
      return { records: [], columns: [], columnOrder: [] };
    }
    void refreshTick;
    return runQueryPipeline(sourceRecords, steps, previewStepIndex);
  }, [isOpen, dataset, sourceRecords, steps, previewStepIndex, refreshTick]);

  // Final full pipeline result (for Close & Apply)
  const finalResult = useMemo(() => {
    if (!isOpen || !dataset) {
      return { records: [], columns: [], columnOrder: [] };
    }
    if (previewStepIndex === steps.length - 1) return previewResult;
    return runQueryPipeline(sourceRecords, steps);
  }, [isOpen, dataset, sourceRecords, steps, previewStepIndex, previewResult]);

  const profiles = useMemo(() => {
    if (!showProfiling) return {};
    return profileColumns(previewResult.records, previewResult.columns);
  }, [showProfiling, previewResult.records, previewResult.columns]);

  if (!isOpen || !dataset) return null;

  const activeStep = previewStepIndex >= 0 ? steps[previewStepIndex] || null : null;
  const primaryCol = selectedColumns[0] || previewResult.columnOrder[0] || '';
  const primaryColMeta = previewResult.columns.find((c) => c.key === primaryCol);

  const appendStep = (stepDraft: Omit<QueryStep, 'id'>) => {
    const newStep: QueryStep = {
      ...stepDraft,
      id: `pq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    // Insert right after current previewStepIndex (Power Query behavior)
    const insertAt = previewStepIndex + 1;
    const nextSteps = [
      ...steps.slice(0, insertAt),
      newStep,
      ...steps.slice(insertAt),
    ];
    setSteps(nextSteps);
    setPreviewStepIndex(insertAt);
  };

  const handleDeleteStep = (idx: number) => {
    const next = steps.filter((_, i) => i !== idx);
    setSteps(next);
    setPreviewStepIndex(Math.min(previewStepIndex, next.length - 1));
  };

  const handleToggleStepDisabled = (idx: number) => {
    setSteps(
      steps.map((s, i) => (i === idx ? { ...s, disabled: !s.disabled } : s))
    );
  };

  const handleMoveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setSteps(next);
    setPreviewStepIndex(target);
  };

  const handleHeaderClick = (colKey: string, e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      setSelectedColumns((prev) =>
        prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey]
      );
    } else {
      setSelectedColumns([colKey]);
    }
  };

  const handleCloseAndApply = () => {
    onApplyTransformation({
      queryName: queryName.trim() || dataset.name,
      queryDescription: queryDescription.trim() || undefined,
      sourceRecords,
      querySteps: steps,
      queryParameters: parameters,
      transformedRecords: finalResult.records,
      transformedColumns: finalResult.columns,
    });
    onClose();
  };

  const typeBadge = (type: ColumnType) => {
    if (type === 'number') return '123';
    if (type === 'date') return '📅';
    if (type === 'boolean') return 'T/F';
    return 'ABC';
  };

  const previewRows = previewResult.records.slice(0, 200);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#F3F2F1] text-[#252423] select-none no-export"
      data-no-export="true"
    >
      {/* Top Power Query Editor Title Bar */}
      <div className="h-10 px-3 bg-[#252423] text-white flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/Mavennet_Technologies_Logo_3f3ec65f.png"
            alt="Mavennet Power Query"
            className="w-5 h-5 object-contain shrink-0"
          />
          <span className="text-xs font-bold tracking-tight whitespace-nowrap">
            {queryName || dataset.name} — Power Query Editor
          </span>
          <span className="hidden sm:inline text-[11px] text-[#C8C6C4] font-mono">
            ({previewResult.records.length} rows · {previewResult.columnOrder.length} cols)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-sm text-xs font-medium text-[#E1DFDD] hover:bg-white/10 transition-colors"
          >
            Discard & Close
          </button>
          <button
            type="button"
            onClick={handleCloseAndApply}
            className="px-3.5 py-1 rounded-sm text-xs font-semibold bg-[#E05E10] hover:bg-[#C24D0A] text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Close & Apply</span>
          </button>
        </div>
      </div>

      {/* Ribbon Tab Strip */}
      <div className="h-8 px-3 bg-[#F3F2F1] border-b border-[#E1DFDD] flex items-center justify-between shrink-0">
        <div className="flex items-center h-full gap-0.5">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'transform', label: 'Transform' },
              { id: 'add_column', label: 'Add Column' },
              { id: 'combine', label: 'Combine' },
            ] as { id: PQRibbonTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative h-full px-3.5 text-xs transition-colors ${
                  active
                    ? 'bg-white text-[#252423] font-semibold border-t border-x border-[#E1DFDD] -mb-px z-10'
                    : 'text-[#3B3A39] hover:bg-[#E1DFDD]/70 font-medium'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#E05E10]" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#605E5C]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={showProfiling}
              onChange={(e) => setShowProfiling(e.target.checked)}
              className="accent-[#E05E10]"
            />
            <BarChart2 className="w-3.5 h-3.5 text-[#107C10]" />
            <span>Column Quality & Profile</span>
          </label>
        </div>
      </div>

      {/* Ribbon Command Surface */}
      <div className="bg-white border-b border-[#E1DFDD] px-3 py-1.5 overflow-x-auto shrink-0">
        <div className="flex items-stretch gap-1 min-w-max h-[74px]">
          {/* ===== HOME TAB ===== */}
          {activeTab === 'home' && (
            <>
              <PQGroup label="Close">
                <PQLargeBtn
                  icon={<Check className="w-5 h-5 text-[#107C10]" />}
                  label="Close & Apply"
                  onClick={handleCloseAndApply}
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="New Query">
                <PQLargeBtn
                  icon={<Database className="w-5 h-5 text-[#E05E10]" />}
                  label="New Source"
                  onClick={() => newSourceInputRef.current?.click()}
                />
                <PQLargeBtn
                  icon={<TableIcon className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Enter Data"
                  onClick={() => setUtilityDialog({ kind: 'enter_data' })}
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="Parameters">
                <PQLargeBtn
                  icon={<Sliders className="w-5 h-5 text-[#E05E10]" />}
                  label={
                    parameters.length > 0
                      ? `Parameters (${parameters.length})`
                      : 'Manage Params'
                  }
                  onClick={() => setUtilityDialog({ kind: 'manage_parameters' })}
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="Output Data">
                <div className="relative">
                  <PQLargeBtn
                    icon={<Download className="w-5 h-5 text-[#107C10]" />}
                    label="Export results"
                    onClick={() => setShowExportMenu((prev) => !prev)}
                  />
                  {showExportMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setShowExportMenu(false)}
                      />
                      <div className="absolute left-0 top-full mt-1 w-48 bg-white border border-[#D2D0CE] rounded-sm shadow-xl py-1 z-40 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setShowExportMenu(false);
                            downloadExcel(
                              previewResult.records,
                              `${queryName || 'query'}_results.xlsx`,
                              queryName || 'Query'
                            );
                            flashPqStatus(`Exported ${previewResult.records.length} rows to Excel.`);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center gap-2"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-[#107C10]" />
                          <span>Export to Excel (.xlsx)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowExportMenu(false);
                            downloadCSV(
                              previewResult.records,
                              `${queryName || 'query'}_results.csv`
                            );
                            flashPqStatus(`Exported ${previewResult.records.length} rows to CSV.`);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center gap-2"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-[#1D4ED8]" />
                          <span>Export to CSV (.csv)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowExportMenu(false);
                            downloadJSON(
                              previewResult.records,
                              `${queryName || 'query'}_results.json`
                            );
                            flashPqStatus(`Exported ${previewResult.records.length} rows to JSON.`);
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-[#F3F2F1] flex items-center gap-2"
                        >
                          <FileCode2 className="w-3.5 h-3.5 text-[#E05E10]" />
                          <span>Export to JSON (.json)</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Query">
                <PQLargeBtn
                  icon={<RefreshCw className="w-5 h-5 text-[#107C10]" />}
                  label="Refresh Preview"
                  onClick={() => {
                    setRefreshTick((t) => t + 1);
                    flashPqStatus('Preview refreshed.');
                  }}
                />
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Settings2 className="w-3.5 h-3.5 text-[#3B3A39]" />}
                    label="Properties"
                    onClick={() => setUtilityDialog({ kind: 'properties' })}
                  />
                  <PQSmallBtn
                    icon={<FileCode2 className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Advanced Editor"
                    onClick={() => setUtilityDialog({ kind: 'advanced_editor' })}
                  />
                  <PQSmallBtn
                    icon={<RotateCcw className="w-3.5 h-3.5 text-[#A4262C]" />}
                    label="Reset steps"
                    disabled={steps.length === 0}
                    onClick={() => {
                      setSteps([]);
                      setPreviewStepIndex(-1);
                      flashPqStatus('Cleared all applied steps.');
                    }}
                  />
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Manage Columns">
                <PQLargeBtn
                  icon={<Columns className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Choose Cols"
                  onClick={() => setUtilityDialog({ kind: 'choose_columns' })}
                />
                <PQLargeBtn
                  icon={<Trash2 className="w-5 h-5 text-[#A4262C]" />}
                  label="Remove Cols"
                  disabled={selectedColumns.length === 0}
                  onClick={() =>
                    appendStep({
                      type: 'remove_columns',
                      label: `Removed ${selectedColumns.length} Col(s)`,
                      params: { columns: selectedColumns },
                    })
                  }
                />
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Columns className="w-3.5 h-3.5 text-[#107C10]" />}
                    label="Keep only selected"
                    disabled={selectedColumns.length === 0}
                    onClick={() =>
                      appendStep({
                        type: 'remove_other_columns',
                        label: `Kept ${selectedColumns.length} Col(s)`,
                        params: { columns: selectedColumns },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Type className="w-3.5 h-3.5 text-[#3B3A39]" />}
                    label="Rename column"
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'rename_column' })}
                  />
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={!primaryCol}
                      onClick={() =>
                        appendStep({
                          type: 'reorder_column',
                          label: `Moved "${primaryCol}" Left`,
                          params: { column: primaryCol, direction: 'left' },
                        })
                      }
                      title="Move selected column left"
                      className="flex-1 flex items-center justify-center gap-1 px-1.5 py-0.5 text-[10px] font-medium hover:bg-[#F3F2F1] rounded-sm disabled:opacity-35"
                    >
                      <ArrowLeft className="w-3 h-3" /> Left
                    </button>
                    <button
                      type="button"
                      disabled={!primaryCol}
                      onClick={() =>
                        appendStep({
                          type: 'reorder_column',
                          label: `Moved "${primaryCol}" Right`,
                          params: { column: primaryCol, direction: 'right' },
                        })
                      }
                      title="Move selected column right"
                      className="flex-1 flex items-center justify-center gap-1 px-1.5 py-0.5 text-[10px] font-medium hover:bg-[#F3F2F1] rounded-sm disabled:opacity-35"
                    >
                      Right <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Reduce Rows">
                <PQLargeBtn
                  icon={<Filter className="w-5 h-5 text-[#E05E10]" />}
                  label="Filter rows"
                  onClick={() => setDialog({ kind: 'filter_rows' })}
                />
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Eraser className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="Remove duplicates"
                    onClick={() =>
                      appendStep({
                        type: 'remove_duplicates',
                        label:
                          selectedColumns.length > 0
                            ? `Removed Duplicates (${selectedColumns.join(', ')})`
                            : 'Removed Duplicate Rows',
                        params: { columns: selectedColumns },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Trash2 className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Remove blank rows"
                    onClick={() =>
                      appendStep({
                        type: 'remove_blank_rows',
                        label: 'Removed Blank Rows',
                        params: {},
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Scissors className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Keep / remove top..."
                    onClick={() => setDialog({ kind: 'row_slice', presetOp: 'keep_top_rows' })}
                  />
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Sort">
                <PQLargeBtn
                  icon={<ArrowUpAZ className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Sort A→Z"
                  disabled={!primaryCol}
                  onClick={() =>
                    appendStep({
                      type: 'sort_rows',
                      label: `Sorted "${primaryCol}" Asc`,
                      params: { column: primaryCol, direction: 'asc' },
                    })
                  }
                />
                <PQLargeBtn
                  icon={<ArrowDownZA className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Sort Z→A"
                  disabled={!primaryCol}
                  onClick={() =>
                    appendStep({
                      type: 'sort_rows',
                      label: `Sorted "${primaryCol}" Desc`,
                      params: { column: primaryCol, direction: 'desc' },
                    })
                  }
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="Transform Quick">
                <PQLargeBtn
                  icon={<SplitSquareHorizontal className="w-5 h-5 text-[#E05E10]" />}
                  label="Split column"
                  disabled={!primaryCol}
                  onClick={() => setDialog({ kind: 'split_column' })}
                />
                <PQLargeBtn
                  icon={<Layers className="w-5 h-5 text-[#107C10]" />}
                  label="Group by"
                  onClick={() => setDialog({ kind: 'group_by' })}
                />
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Heading className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="First row as headers"
                    onClick={() =>
                      appendStep({
                        type: 'use_first_row_as_headers',
                        label: 'Promoted Headers',
                        params: {},
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Replace className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Replace values..."
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'replace_values' })}
                  />
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Combine">
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<GitMerge className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Merge Queries"
                    onClick={() => setDialog({ kind: 'merge_lookup' })}
                  />
                  <PQSmallBtn
                    icon={<ListPlus className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="Append Queries"
                    onClick={() => setDialog({ kind: 'append_rows' })}
                  />
                </div>
              </PQGroup>
            </>
          )}

          {/* ===== TRANSFORM TAB ===== */}
          {activeTab === 'transform' && (
            <>
              <PQGroup label="Table">
                <PQLargeBtn
                  icon={<Layers className="w-5 h-5 text-[#107C10]" />}
                  label="Group by"
                  onClick={() => setDialog({ kind: 'group_by' })}
                />
                <PQLargeBtn
                  icon={<Repeat className="w-5 h-5 text-[#E05E10]" />}
                  label="Transpose"
                  onClick={() =>
                    appendStep({
                      type: 'transpose',
                      label: 'Transposed Table',
                      params: {},
                    })
                  }
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="Any Column">
                <PQLargeBtn
                  icon={<TableIcon className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Pivot column"
                  onClick={() => setDialog({ kind: 'pivot_column' })}
                />
                <PQLargeBtn
                  icon={<Columns className="w-5 h-5 text-[#E05E10]" />}
                  label="Unpivot cols"
                  onClick={() => setDialog({ kind: 'unpivot_columns' })}
                />
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<ArrowDownToLine className="w-3.5 h-3.5 text-[#107C10]" />}
                    label="Fill Down"
                    disabled={selectedColumns.length === 0}
                    onClick={() =>
                      appendStep({
                        type: 'fill_down',
                        label: `Filled Down (${selectedColumns.join(', ')})`,
                        params: { columns: selectedColumns },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<ArrowUpToLine className="w-3.5 h-3.5 text-[#107C10]" />}
                    label="Fill Up"
                    disabled={selectedColumns.length === 0}
                    onClick={() =>
                      appendStep({
                        type: 'fill_up',
                        label: `Filled Up (${selectedColumns.join(', ')})`,
                        params: { columns: selectedColumns },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Replace className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Replace values..."
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'replace_values' })}
                  />
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="Text Column">
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Sparkles className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="Trim whitespace"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'text_transform',
                        label: `Trimmed "${primaryCol}"`,
                        params: { column: primaryCol, operation: 'trim' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Eraser className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Clean text"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'text_transform',
                        label: `Cleaned "${primaryCol}"`,
                        params: { column: primaryCol, operation: 'clean' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Type className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="UPPERCASE"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'text_transform',
                        label: `Uppercased "${primaryCol}"`,
                        params: { column: primaryCol, operation: 'uppercase' },
                      })
                    }
                  />
                </div>
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Type className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="lowercase"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'text_transform',
                        label: `Lowercased "${primaryCol}"`,
                        params: { column: primaryCol, operation: 'lowercase' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Type className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="Capitalize Each Word"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'text_transform',
                        label: `Capitalized "${primaryCol}"`,
                        params: { column: primaryCol, operation: 'capitalize_each_word' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Scissors className="w-3.5 h-3.5 text-[#3B3A39]" />}
                    label="Prefix / Suffix / Extract..."
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'text_arg', presetOp: 'add_prefix' })}
                  />
                </div>
                <PQLargeBtn
                  icon={<SplitSquareHorizontal className="w-5 h-5 text-[#E05E10]" />}
                  label="Split"
                  disabled={!primaryCol}
                  onClick={() => setDialog({ kind: 'split_column' })}
                />
                <PQLargeBtn
                  icon={<Combine className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Merge"
                  onClick={() => setDialog({ kind: 'merge_columns' })}
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="Number Column">
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Sigma className="w-3.5 h-3.5 text-[#107C10]" />}
                    label="Standard math..."
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'number_math', presetOp: 'multiply' })}
                  />
                  <PQSmallBtn
                    icon={<Hash className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Round decimals..."
                    disabled={!primaryCol}
                    onClick={() => setDialog({ kind: 'number_math', presetOp: 'round' })}
                  />
                  <PQSmallBtn
                    icon={<Hash className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="% of Total"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'number_transform',
                        label: `% of Total (${primaryCol})`,
                        params: { column: primaryCol, operation: 'percent_of_total' },
                      })
                    }
                  />
                </div>
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Hash className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Absolute value"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'number_transform',
                        label: `Abs (${primaryCol})`,
                        params: { column: primaryCol, operation: 'abs' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Hash className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Round Up"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'number_transform',
                        label: `Round Up (${primaryCol})`,
                        params: { column: primaryCol, operation: 'round_up' },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Hash className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Round Down"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'number_transform',
                        label: `Round Down (${primaryCol})`,
                        params: { column: primaryCol, operation: 'round_down' },
                      })
                    }
                  />
                </div>
              </PQGroup>
            </>
          )}

          {/* ===== ADD COLUMN TAB ===== */}
          {activeTab === 'add_column' && (
            <>
              <PQGroup label="General">
                <PQLargeBtn
                  icon={<GitMerge className="w-5 h-5 text-[#E05E10]" />}
                  label="Conditional col"
                  onClick={() => setDialog({ kind: 'add_conditional_column' })}
                />
                <PQLargeBtn
                  icon={<Calculator className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Custom formula"
                  onClick={() => setDialog({ kind: 'add_custom_column' })}
                />
                <PQLargeBtn
                  icon={<ListPlus className="w-5 h-5 text-[#107C10]" />}
                  label="Index (1,2,3)"
                  onClick={() =>
                    appendStep({
                      type: 'add_index_column',
                      label: 'Added Index Column',
                      params: { startAt: 1, columnName: 'Index' },
                    })
                  }
                />
                <PQLargeBtn
                  icon={<Copy className="w-5 h-5 text-[#605E5C]" />}
                  label="Duplicate col"
                  disabled={!primaryCol}
                  onClick={() =>
                    appendStep({
                      type: 'duplicate_column',
                      label: `Duplicated "${primaryCol}"`,
                      params: { column: primaryCol },
                    })
                  }
                />
              </PQGroup>

              <PQDivider />

              <PQGroup label="From Date Column">
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#E05E10]" />}
                    label="Extract Year"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Year (${primaryCol})`,
                        params: { column: primaryCol, part: 'year', addAsNewColumn: true },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#1D4ED8]" />}
                    label="Extract Quarter"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Quarter (${primaryCol})`,
                        params: { column: primaryCol, part: 'quarter', addAsNewColumn: true },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#107C10]" />}
                    label="Extract Month Name"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Month (${primaryCol})`,
                        params: { column: primaryCol, part: 'month_name', addAsNewColumn: true },
                      })
                    }
                  />
                </div>
                <div className="flex flex-col justify-center gap-0.5">
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Extract Year-Month"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Year-Month (${primaryCol})`,
                        params: { column: primaryCol, part: 'year_month', addAsNewColumn: true },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Extract Day of Week"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Weekday (${primaryCol})`,
                        params: { column: primaryCol, part: 'day_of_week', addAsNewColumn: true },
                      })
                    }
                  />
                  <PQSmallBtn
                    icon={<Calendar className="w-3.5 h-3.5 text-[#605E5C]" />}
                    label="Extract Day of Month"
                    disabled={!primaryCol}
                    onClick={() =>
                      appendStep({
                        type: 'date_extract',
                        label: `Extracted Day (${primaryCol})`,
                        params: { column: primaryCol, part: 'day', addAsNewColumn: true },
                      })
                    }
                  />
                </div>
              </PQGroup>

              <PQDivider />

              <PQGroup label="From Text">
                <PQLargeBtn
                  icon={<Combine className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Merge cols"
                  onClick={() => setDialog({ kind: 'merge_columns' })}
                />
                <PQLargeBtn
                  icon={<Hash className="w-5 h-5 text-[#605E5C]" />}
                  label="Text length"
                  disabled={!primaryCol}
                  onClick={() =>
                    appendStep({
                      type: 'text_transform',
                      label: `Length of "${primaryCol}"`,
                      params: { column: primaryCol, operation: 'extract_length' },
                    })
                  }
                />
              </PQGroup>
            </>
          )}

          {/* ===== COMBINE TAB ===== */}
          {activeTab === 'combine' && (
            <>
              <PQGroup label="Combine Tables">
                <PQLargeBtn
                  icon={<ListPlus className="w-5 h-5 text-[#E05E10]" />}
                  label="Append queries"
                  onClick={() => setDialog({ kind: 'append_rows' })}
                />
                <PQLargeBtn
                  icon={<GitMerge className="w-5 h-5 text-[#1D4ED8]" />}
                  label="Merge / Join"
                  onClick={() => setDialog({ kind: 'merge_lookup' })}
                />
              </PQGroup>

              <PQDivider />

              <div className="flex items-center px-3 text-[11px] text-[#605E5C] max-w-md">
                <span>
                  <strong className="text-[#252423]">Append Queries</strong> stacks additional rows from another CSV/Excel/JSON file.{' '}
                  <strong className="text-[#252423]">Merge / Join</strong> performs a Left Outer lookup join on a matching key column.
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Power Query M-Style Formula Bar */}
      <div className="h-8 px-3 bg-[#FAF9F8] border-b border-[#E1DFDD] flex items-center gap-2 shrink-0">
        <span className="text-[11px] font-mono font-bold text-[#605E5C] px-1.5 py-0.5 bg-white border border-[#E1DFDD] rounded-xs">
          fx
        </span>
        <div className="flex-1 font-mono text-[11px] text-[#1D4ED8] truncate bg-white border border-[#E1DFDD] rounded-xs px-2.5 py-0.5">
          {formatStepFormula(activeStep)}
        </div>
        {selectedColumns.length > 0 && (
          <span className="hidden md:inline text-[11px] text-[#605E5C] whitespace-nowrap">
            Selected: <strong className="text-[#252423]">{selectedColumns.join(', ')}</strong>
            {primaryColMeta ? ` (${primaryColMeta.type})` : ''}
          </span>
        )}
      </div>

      {/* Main Editor Split: Data Preview Grid + Right Applied Steps Pane */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Center Data Grid */}
        <div className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
          <div className="flex-1 overflow-auto">
            {previewResult.columnOrder.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#605E5C]">
                No rows or columns to display at this step.
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-20 bg-[#F3F2F1]">
                  <tr>
                    <th className="w-10 px-2 py-2 border-b border-r border-[#D2D0CE] text-[10px] font-mono text-[#605E5C] text-center bg-[#EDEBE9]">
                      #
                    </th>
                    {previewResult.columnOrder.map((colKey) => {
                      const meta = previewResult.columns.find((c) => c.key === colKey);
                      const colType: ColumnType = meta?.type || 'string';
                      const isSelected = selectedColumns.includes(colKey);
                      const prof = profiles[colKey];

                      return (
                        <th
                          key={colKey}
                          onClick={(e) => handleHeaderClick(colKey, e)}
                          className={`min-w-[148px] max-w-[260px] text-left align-top border-b border-r border-[#D2D0CE] p-0 cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#FFF3EB]' : 'hover:bg-[#EDEBE9]/70'
                          }`}
                        >
                          {/* Header Top Bar */}
                          <div className="px-2 py-1.5 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0 relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenTypeMenuCol(
                                    openTypeMenuCol === colKey ? null : colKey
                                  );
                                }}
                                title="Click to change column data type"
                                className="px-1 py-0.5 text-[9px] font-mono font-bold rounded-xs bg-white border border-[#D2D0CE] text-[#1D4ED8] hover:border-[#E05E10] shrink-0"
                              >
                                {typeBadge(colType)}
                              </button>
                              <span
                                className={`font-semibold truncate ${
                                  isSelected ? 'text-[#E05E10]' : 'text-[#252423]'
                                }`}
                                title={`${colKey} (Ctrl+Click to multi-select)`}
                              >
                                {colKey}
                              </span>

                              {/* Inline Type Switcher Popover */}
                              {openTypeMenuCol === colKey && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute left-0 top-full mt-1 w-36 bg-white border border-[#D2D0CE] rounded-sm shadow-lg py-1 z-30 font-normal"
                                >
                                  {(
                                    [
                                      { id: 'string', label: 'ABC Text' },
                                      { id: 'number', label: '123 Number' },
                                      { id: 'date', label: '📅 Date' },
                                      { id: 'boolean', label: 'T/F True/False' },
                                    ] as { id: ColumnType; label: string }[]
                                  ).map((t) => (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => {
                                        setOpenTypeMenuCol(null);
                                        appendStep({
                                          type: 'change_type',
                                          label: `Changed Type (${colKey} -> ${t.id})`,
                                          params: { column: colKey, targetType: t.id },
                                        });
                                      }}
                                      className="w-full px-2.5 py-1 text-left text-[11px] hover:bg-[#F3F2F1] text-[#252423]"
                                    >
                                      {t.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-[#E05E10] shrink-0" />
                            )}
                          </div>

                          {/* Column Quality & Distribution Strip (Signature Power Query feature) */}
                          {showProfiling && prof && (
                            <div className="px-2 pb-1.5 pt-0.5 space-y-1 border-t border-[#E1DFDD]/70 bg-[#FAF9F8]/80 font-normal">
                              <div className="h-1 w-full bg-[#E1DFDD] rounded-full overflow-hidden flex">
                                <div
                                  className="h-full bg-[#107C10]"
                                  style={{ width: `${prof.validPct}%` }}
                                />
                                <div
                                  className="h-full bg-[#A19F9D]"
                                  style={{ width: `${prof.emptyPct}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-mono text-[#605E5C] tabular-nums">
                                <span>Valid {prof.validPct}%</span>
                                <span>Empty {prof.emptyPct}%</span>
                              </div>
                              <div className="text-[10px] font-mono text-[#605E5C] truncate tabular-nums">
                                {prof.distinctCount} distinct
                                {prof.min !== undefined && prof.max !== undefined
                                  ? ` · ${prof.min}–${prof.max}`
                                  : ''}
                              </div>
                            </div>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#EDEBE9]">
                  {previewRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-[#FAF9F8]">
                      <td className="px-2 py-1 border-r border-[#EDEBE9] text-[10px] font-mono text-[#8A8886] text-center bg-[#FAF9F8] tabular-nums">
                        {rowIdx + 1}
                      </td>
                      {previewResult.columnOrder.map((colKey) => {
                        const val = row[colKey];
                        const isSelected = selectedColumns.includes(colKey);
                        const blank = val === null || val === undefined || val === '';
                        return (
                          <td
                            key={colKey}
                            className={`px-2.5 py-1 border-r border-[#EDEBE9] max-w-[260px] truncate font-mono text-[11px] tabular-nums ${
                              isSelected ? 'bg-[#FFF3EB]/35' : ''
                            } ${blank ? 'text-[#A19F9D] italic' : 'text-[#252423]'}`}
                            title={blank ? 'null' : String(val)}
                          >
                            {blank ? 'null' : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Grid Status Footer */}
          <div className="h-7 px-3 bg-[#F3F2F1] border-t border-[#E1DFDD] flex items-center justify-between text-[11px] font-mono text-[#605E5C] shrink-0">
            <span>
              {previewResult.columnOrder.length} columns · {previewResult.records.length} rows
              {previewResult.records.length > 200 ? ' (previewing first 200)' : ''}
            </span>
            <span>
              Tip: Click a column header to select · Ctrl+Click to multi-select columns
            </span>
          </div>
        </div>

        {/* Right Pane: Query Settings & Applied Steps */}
        <aside className="w-68 shrink-0 bg-[#FAF9F8] border-l border-[#E1DFDD] flex flex-col overflow-hidden">
          <div className="px-3 py-2.5 border-b border-[#E1DFDD] bg-[#F3F2F1]">
            <div className="text-xs font-bold text-[#252423]">Query Settings</div>
          </div>

          <div className="p-3 border-b border-[#E1DFDD] space-y-1.5">
            <label className="block text-[10px] font-semibold text-[#605E5C] uppercase tracking-wider">
              Properties · Name
            </label>
            <input
              type="text"
              value={queryName}
              onChange={(e) => setQueryName(e.target.value)}
              className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
            />
          </div>

          <div className="flex-1 flex flex-col min-h-0 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold text-[#605E5C] uppercase tracking-wider">
                Applied Steps ({steps.length})
              </span>
              {steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSteps([]);
                    setPreviewStepIndex(-1);
                  }}
                  title="Reset all transformation steps"
                  className="text-[10px] font-medium text-[#A4262C] hover:underline flex items-center gap-0.5"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
              {/* Base Source Step */}
              <button
                type="button"
                onClick={() => setPreviewStepIndex(-1)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-sm text-xs text-left transition-colors ${
                  previewStepIndex === -1
                    ? 'bg-[#FFF3EB] border border-[#E05E10] text-[#E05E10] font-semibold'
                    : 'bg-white border border-[#E1DFDD] text-[#252423] hover:bg-[#F3F2F1]'
                }`}
              >
                <span className="truncate">Source</span>
                <span className="text-[10px] font-mono text-[#8A8886]">
                  {sourceRecords.length}r
                </span>
              </button>

              {steps.map((step, idx) => {
                const isActive = previewStepIndex === idx;
                return (
                  <div
                    key={step.id}
                    className={`group flex items-center gap-1 px-2 py-1.5 rounded-sm border text-xs transition-colors ${
                      isActive
                        ? 'bg-[#FFF3EB] border-[#E05E10] text-[#252423] font-semibold'
                        : 'bg-white border-[#E1DFDD] text-[#252423] hover:bg-[#F3F2F1]'
                    } ${step.disabled ? 'opacity-50 line-through' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleDeleteStep(idx)}
                      title="Delete step"
                      className="p-0.5 text-[#8A8886] hover:text-[#A4262C] shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewStepIndex(idx)}
                      title={`Preview table at: ${step.label}`}
                      className="flex-1 min-w-0 text-left truncate text-[11px]"
                    >
                      {step.label}
                    </button>

                    <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleStepDisabled(idx)}
                        title={step.disabled ? 'Enable step' : 'Disable step'}
                        className="p-0.5 hover:text-[#1D4ED8]"
                      >
                        {step.disabled ? (
                          <EyeOff className="w-3 h-3" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveStep(idx, -1)}
                        title="Move step up"
                        className="p-0.5 hover:text-[#252423] disabled:opacity-25"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === steps.length - 1}
                        onClick={() => handleMoveStep(idx, 1)}
                        title="Move step down"
                        className="p-0.5 hover:text-[#252423] disabled:opacity-25"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {previewStepIndex < steps.length - 1 && (
              <div className="mt-2 p-2 bg-[#EFF6FF] border border-[#1D4ED8]/30 rounded-sm text-[10px] text-[#1D4ED8]">
                Time-travel previewing step {previewStepIndex + 2} of {steps.length + 1}. Click the last step to see final output.
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Hidden File Input for New Source inside Power Query */}
      <input
        ref={newSourceInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.tsv,.json"
        onChange={handleNewSourceFileChange}
        className="hidden"
      />

      {/* Transient Power Query Feedback Banner */}
      {pqStatusMsg && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-[65] px-3.5 py-1.5 bg-[#252423] text-white text-xs rounded-sm shadow-lg flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#107C10]" />
          <span>{pqStatusMsg}</span>
        </div>
      )}

      {/* Parameter Dialog for Interactive Power Query Steps */}
      <PowerQueryDialog
        key={dialog ? `${dialog.kind}_${dialog.presetOp || ''}_${selectedColumns.join(',')}` : 'closed'}
        dialog={dialog}
        columns={previewResult.columns}
        selectedColumns={selectedColumns}
        onSubmitStep={appendStep}
        onClose={() => setDialog(null)}
      />

      {/* Utility Modals: Enter Data, Manage Parameters, Properties, Advanced Editor, Choose Columns */}
      <PowerQueryUtilityModals
        dialog={utilityDialog}
        queryName={queryName}
        queryDescription={queryDescription}
        parameters={parameters}
        steps={steps}
        columns={previewResult.columns}
        onApplyEnterData={(tableName, records) => {
          setCustomSourceRecords(records);
          setQueryName(tableName);
          setSteps([]);
          setPreviewStepIndex(-1);
          setSelectedColumns(Object.keys(records[0] || {}).slice(0, 1));
          flashPqStatus(`Loaded "${tableName}" (${records.length} rows).`);
        }}
        onSaveParameters={(nextParams) => {
          setParameters(nextParams);
          flashPqStatus(`Saved ${nextParams.length} query parameter${nextParams.length === 1 ? '' : 's'}.`);
        }}
        onSaveProperties={(name, desc) => {
          setQueryName(name);
          setQueryDescription(desc);
          flashPqStatus('Updated query properties.');
        }}
        onChooseColumns={(cols) => {
          appendStep({
            type: 'remove_other_columns',
            label: `Chosen ${cols.length} Col(s)`,
            params: { columns: cols },
          });
        }}
        onClose={() => setUtilityDialog(null)}
      />
    </div>
  );
};

const PQGroup: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <div className="flex flex-col justify-between px-1.5">
    <div className="flex items-center gap-0.5 flex-1">{children}</div>
    <div className="text-[10px] text-[#605E5C] text-center leading-none pt-1">
      {label}
    </div>
  </div>
);

const PQDivider: React.FC = () => (
  <div className="w-px bg-[#E1DFDD] my-1 mx-0.5 shrink-0" />
);

const PQLargeBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}> = ({ icon, label, onClick, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-sm min-w-[56px] h-[56px] text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
  >
    {icon}
    <span className="text-[11px] leading-tight font-medium">{label}</span>
  </button>
);

const PQSmallBtn: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}> = ({ icon, label, onClick, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-medium text-[#252423] hover:bg-[#F3F2F1] transition-colors whitespace-nowrap shrink-0 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
  >
    {icon}
    <span>{label}</span>
  </button>
);
