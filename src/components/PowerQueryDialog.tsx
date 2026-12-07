import React, { useState } from 'react';
import { ColumnMeta, DataRecord, QueryStep, QueryStepType } from '../types/dashboard';
import { parseCSV, parseJSON, parseExcelWorkbook } from '../utils/dataEngine';
import { validateFormula } from '../utils/formulaEngine';
import {
  X,
  Plus,
  Trash2,
  Upload,
  Check,
  AlertCircle,
} from 'lucide-react';

export type PowerQueryDialogKind =
  | 'filter_rows'
  | 'replace_values'
  | 'split_column'
  | 'merge_columns'
  | 'group_by'
  | 'pivot_column'
  | 'unpivot_columns'
  | 'add_conditional_column'
  | 'add_custom_column'
  | 'row_slice'
  | 'number_math'
  | 'text_arg'
  | 'rename_column'
  | 'append_rows'
  | 'merge_lookup';

export interface ActiveDialogState {
  kind: PowerQueryDialogKind;
  presetOp?: string;
}

interface PowerQueryDialogProps {
  dialog: ActiveDialogState | null;
  columns: ColumnMeta[];
  selectedColumns: string[];
  onSubmitStep: (step: Omit<QueryStep, 'id'>) => void;
  onClose: () => void;
}

const FILTER_OPERATORS = [
  { id: 'equals', label: 'Equals' },
  { id: 'not_equals', label: 'Does not equal' },
  { id: 'contains', label: 'Contains' },
  { id: 'not_contains', label: 'Does not contain' },
  { id: 'starts_with', label: 'Starts with' },
  { id: 'ends_with', label: 'Ends with' },
  { id: 'gt', label: 'Greater than (>)' },
  { id: 'gte', label: 'Greater than or equal (>=)' },
  { id: 'lt', label: 'Less than (<)' },
  { id: 'lte', label: 'Less than or equal (<=)' },
  { id: 'is_empty', label: 'Is blank / null' },
  { id: 'is_not_empty', label: 'Is not blank' },
];

export const PowerQueryDialog: React.FC<PowerQueryDialogProps> = ({
  dialog,
  columns,
  selectedColumns,
  onSubmitStep,
  onClose,
}) => {
  const defaultCol = selectedColumns[0] || columns[0]?.key || '';
  const secondCol = selectedColumns[1] || columns[1]?.key || defaultCol;
  const firstNumCol = columns.find((c) => c.type === 'number')?.key || defaultCol;

  // Filter Rows state
  const [filterCol, setFilterCol] = useState(defaultCol);
  const [filterOp, setFilterOp] = useState('contains');
  const [filterVal, setFilterVal] = useState('');

  // Replace Values state
  const [repCol, setRepCol] = useState(defaultCol);
  const [findVal, setFindVal] = useState('');
  const [repVal, setRepVal] = useState('');
  const [exactMatch, setExactMatch] = useState(false);

  // Split Column state
  const [splitCol, setSplitCol] = useState(defaultCol);
  const [splitDelim, setSplitDelim] = useState(',');
  const [splitKeepOrig, setSplitKeepOrig] = useState(false);

  // Merge Columns state
  const [mergeCols, setMergeCols] = useState<string[]>(
    selectedColumns.length >= 2 ? selectedColumns : [defaultCol, secondCol].filter(Boolean)
  );
  const [mergeSep, setMergeSep] = useState(' ');
  const [mergeName, setMergeName] = useState('Merged_Column');
  const [mergeKeepOrig, setMergeKeepOrig] = useState(true);

  // Group By state
  const [groupCols, setGroupCols] = useState<string[]>([defaultCol].filter(Boolean));
  const [aggs, setAggs] = useState<
    { newName: string; column: string; operation: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'distinct_count' }[]
  >([
    {
      newName: `Total_${firstNumCol}`,
      column: firstNumCol,
      operation: firstNumCol === defaultCol ? 'count' : 'sum',
    },
  ]);

  // Pivot state
  const [pivIndexCol, setPivIndexCol] = useState(defaultCol);
  const [pivNamesCol, setPivNamesCol] = useState(secondCol);
  const [pivValCol, setPivValCol] = useState(firstNumCol);
  const [pivAgg, setPivAgg] = useState<'sum' | 'avg' | 'count' | 'min' | 'max'>('sum');

  // Unpivot state
  const [unpivotCols, setUnpivotCols] = useState<string[]>(
    selectedColumns.length > 0 ? selectedColumns : columns.slice(1).map((c) => c.key)
  );
  const [unpivotAttr, setUnpivotAttr] = useState('Attribute');
  const [unpivotVal, setUnpivotVal] = useState('Value');

  // Conditional Column state
  const [condName, setCondName] = useState('Segment');
  const [condRules, setCondRules] = useState<
    { column: string; operator: string; value: string; output: string }[]
  >([{ column: defaultCol, operator: 'gte', value: '100', output: 'High' }]);
  const [condElse, setCondElse] = useState('Standard');

  // Custom Formula Column state
  const [customName, setCustomName] = useState('Custom_Value');
  const [customFormula, setCustomFormula] = useState('');

  // Row Slice / Math / Text Arg / Rename state
  const [rowSliceType, setRowSliceType] = useState<
    'keep_top_rows' | 'remove_top_rows' | 'remove_bottom_rows'
  >((dialog?.presetOp as any) || 'keep_top_rows');
  const [rowCount, setRowCount] = useState('10');

  const [mathCol, setMathCol] = useState(
    selectedColumns.find((k) => columns.find((c) => c.key === k)?.type === 'number') || firstNumCol
  );
  const [mathOp, setMathOp] = useState(dialog?.presetOp || 'multiply');
  const [mathArg, setMathArg] = useState(dialog?.presetOp === 'round' ? '2' : '1');

  const [textCol, setTextCol] = useState(defaultCol);
  const [textOp, setTextOp] = useState(dialog?.presetOp || 'add_prefix');
  const [textArg, setTextArg] = useState('');

  const [renameTarget, setRenameTarget] = useState(defaultCol);
  const [renameNew, setRenameNew] = useState(defaultCol);

  // Append / Merge External Table state
  const [extName, setExtName] = useState('');
  const [extRows, setExtRows] = useState<DataRecord[]>([]);
  const [extCols, setExtCols] = useState<string[]>([]);
  const [extError, setExtError] = useState<string | null>(null);
  const [extPaste, setExtPaste] = useState('');
  const [mergeLeftKey, setMergeLeftKey] = useState(defaultCol);
  const [mergeRightKey, setMergeRightKey] = useState('');
  const [mergeIncludeCols, setMergeIncludeCols] = useState<string[]>([]);
  const [mergePrefix, setMergePrefix] = useState('');

  if (!dialog) return null;

  const loadExternalFile = async (file: File) => {
    setExtError(null);
    try {
      const lower = file.name.toLowerCase();
      let rows: DataRecord[] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = parseExcelWorkbook(buf);
        const first = wb.sheetNames[0];
        rows = first ? wb.sheets[first] || [] : [];
      } else if (lower.endsWith('.json')) {
        rows = parseJSON(await file.text());
      } else {
        rows = parseCSV(await file.text());
      }
      if (rows.length === 0) {
        setExtError('No readable rows found in that file.');
        return;
      }
      const cols = Object.keys(rows[0]);
      setExtName(file.name);
      setExtRows(rows);
      setExtCols(cols);
      setMergeRightKey(cols.includes(mergeLeftKey) ? mergeLeftKey : cols[0] || '');
      setMergeIncludeCols(cols.filter((c) => c !== (cols.includes(mergeLeftKey) ? mergeLeftKey : cols[0])));
    } catch {
      setExtError('Could not parse that file. Try CSV, Excel (.xlsx), or JSON.');
    }
  };

  const parseExternalPaste = (raw: string) => {
    setExtPaste(raw);
    setExtError(null);
    if (!raw.trim()) {
      setExtRows([]);
      setExtCols([]);
      return;
    }
    try {
      const trimmed = raw.trim();
      const rows = trimmed.startsWith('[') || trimmed.startsWith('{')
        ? parseJSON(trimmed)
        : parseCSV(trimmed);
      if (rows.length > 0) {
        const cols = Object.keys(rows[0]);
        setExtName('Pasted Table');
        setExtRows(rows);
        setExtCols(cols);
        setMergeRightKey(cols.includes(mergeLeftKey) ? mergeLeftKey : cols[0] || '');
        setMergeIncludeCols(cols.filter((c) => c !== (cols.includes(mergeLeftKey) ? mergeLeftKey : cols[0])));
      }
    } catch {
      setExtError('Unable to parse pasted text yet.');
    }
  };

  const customValidation =
    dialog.kind === 'add_custom_column' && customFormula.trim()
      ? validateFormula(customFormula, columns)
      : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    switch (dialog.kind) {
      case 'filter_rows':
        onSubmitStep({
          type: 'filter_rows',
          label: `Filtered Rows (${filterCol})`,
          params: { column: filterCol, operator: filterOp, value: filterVal },
        });
        break;

      case 'replace_values':
        onSubmitStep({
          type: 'replace_values',
          label: `Replaced Value (${repCol})`,
          params: {
            column: repCol,
            findValue: findVal,
            replaceWith: repVal,
            matchEntireCell: exactMatch,
          },
        });
        break;

      case 'split_column':
        onSubmitStep({
          type: 'split_column',
          label: `Split Column (${splitCol})`,
          params: {
            column: splitCol,
            delimiter: splitDelim,
            keepOriginal: splitKeepOrig,
          },
        });
        break;

      case 'merge_columns':
        if (mergeCols.length < 2) return;
        onSubmitStep({
          type: 'merge_columns',
          label: `Merged Columns -> ${mergeName}`,
          params: {
            columns: mergeCols,
            separator: mergeSep,
            newColumnName: mergeName.trim() || 'Merged',
            keepOriginals: mergeKeepOrig,
          },
        });
        break;

      case 'group_by':
        if (groupCols.length === 0 || aggs.length === 0) return;
        onSubmitStep({
          type: 'group_by',
          label: `Grouped Rows (${groupCols.join(', ')})`,
          params: { groupColumns: groupCols, aggregations: aggs },
        });
        break;

      case 'pivot_column':
        onSubmitStep({
          type: 'pivot_column',
          label: `Pivoted Column (${pivNamesCol})`,
          params: {
            indexColumn: pivIndexCol,
            pivotColumn: pivNamesCol,
            valueColumn: pivValCol,
            aggregation: pivAgg,
          },
        });
        break;

      case 'unpivot_columns':
        if (unpivotCols.length === 0) return;
        onSubmitStep({
          type: 'unpivot_columns',
          label: `Unpivoted ${unpivotCols.length} Columns`,
          params: {
            columns: unpivotCols,
            attributeName: unpivotAttr.trim() || 'Attribute',
            valueName: unpivotVal.trim() || 'Value',
          },
        });
        break;

      case 'add_conditional_column':
        onSubmitStep({
          type: 'add_conditional_column',
          label: `Added Conditional (${condName})`,
          params: {
            newColumnName: condName.trim() || 'Conditional',
            rules: condRules,
            elseValue: condElse,
          },
        });
        break;

      case 'add_custom_column':
        if (!customValidation?.valid) return;
        onSubmitStep({
          type: 'add_custom_column',
          label: `Added Custom (${customName})`,
          params: {
            newColumnName: customName.trim() || 'Custom',
            formula: customFormula.trim(),
          },
        });
        break;

      case 'row_slice': {
        const n = Math.max(1, parseInt(rowCount, 10) || 1);
        const labelMap: Record<string, string> = {
          keep_top_rows: `Kept Top ${n} Rows`,
          remove_top_rows: `Removed Top ${n} Rows`,
          remove_bottom_rows: `Removed Bottom ${n} Rows`,
        };
        onSubmitStep({
          type: rowSliceType as QueryStepType,
          label: labelMap[rowSliceType],
          params: { count: n },
        });
        break;
      }

      case 'number_math':
        onSubmitStep({
          type: 'number_transform',
          label: `${mathOp.replace(/_/g, ' ')} (${mathCol})`,
          params: { column: mathCol, operation: mathOp, argument: Number(mathArg) || 0 },
        });
        break;

      case 'text_arg':
        onSubmitStep({
          type: 'text_transform',
          label: `${textOp.replace(/_/g, ' ')} (${textCol})`,
          params: { column: textCol, operation: textOp, argument: textArg },
        });
        break;

      case 'rename_column':
        if (!renameNew.trim() || renameNew.trim() === renameTarget) return;
        onSubmitStep({
          type: 'rename_column',
          label: `Renamed "${renameTarget}" -> "${renameNew.trim()}"`,
          params: { oldName: renameTarget, newName: renameNew.trim() },
        });
        break;

      case 'append_rows':
        if (extRows.length === 0) return;
        onSubmitStep({
          type: 'append_rows',
          label: `Appended ${extRows.length} Rows`,
          params: { sourceName: extName || 'Appended Table', rows: extRows },
        });
        break;

      case 'merge_lookup':
        if (extRows.length === 0 || !mergeLeftKey || !mergeRightKey || mergeIncludeCols.length === 0) return;
        onSubmitStep({
          type: 'merge_lookup',
          label: `Merged Lookup (${mergeLeftKey} = ${mergeRightKey})`,
          params: {
            sourceName: extName || 'Lookup Table',
            leftKey: mergeLeftKey,
            rightKey: mergeRightKey,
            rightRows: extRows,
            columnsToInclude: mergeIncludeCols,
            prefix: mergePrefix.trim(),
          },
        });
        break;
    }

    onClose();
  };

  const titles: Record<PowerQueryDialogKind, string> = {
    filter_rows: 'Filter Rows',
    replace_values: 'Replace Values',
    split_column: 'Split Column by Delimiter',
    merge_columns: 'Merge Columns',
    group_by: 'Group By & Aggregate',
    pivot_column: 'Pivot Column',
    unpivot_columns: 'Unpivot Columns',
    add_conditional_column: 'Add Conditional Column (IF / ELSE)',
    add_custom_column: 'Add Custom Formula Column',
    row_slice: 'Keep / Remove Rows',
    number_math: 'Standard Numeric Transformation',
    text_arg: 'Text Extraction / Prefix / Suffix',
    rename_column: 'Rename Column',
    append_rows: 'Append Queries (Stack Rows)',
    merge_lookup: 'Merge Queries (Left Outer Join / VLOOKUP)',
  };

  const toggleMulti = (list: string[], setter: (v: string[]) => void, key: string) => {
    setter(list.includes(key) ? list.filter((x) => x !== key) : [...list, key]);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-xl bg-white border border-[#D2D0CE] rounded-md shadow-2xl overflow-hidden z-10 text-[#252423] max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <h3 className="text-sm font-semibold text-[#252423]">{titles[dialog.kind]}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#EDEBE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* 1. FILTER ROWS */}
          {dialog.kind === 'filter_rows' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Column</label>
                  <select
                    value={filterCol}
                    onChange={(e) => setFilterCol(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Condition</label>
                  <select
                    value={filterOp}
                    onChange={(e) => setFilterOp(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {FILTER_OPERATORS.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              {filterOp !== 'is_empty' && filterOp !== 'is_not_empty' && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Value</label>
                  <input
                    type="text"
                    autoFocus
                    value={filterVal}
                    onChange={(e) => setFilterVal(e.target.value)}
                    placeholder="Enter filter value..."
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
              )}
            </div>
          )}

          {/* 2. REPLACE VALUES */}
          {dialog.kind === 'replace_values' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Column</label>
                <select
                  value={repCol}
                  onChange={(e) => setRepCol(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                >
                  {columns.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Value to Find (leave blank for nulls)
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={findVal}
                    onChange={(e) => setFindVal(e.target.value)}
                    placeholder="e.g. N/A or leave empty"
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Replace With</label>
                  <input
                    type="text"
                    value={repVal}
                    onChange={(e) => setRepVal(e.target.value)}
                    placeholder="e.g. 0 or Unknown"
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exactMatch}
                  onChange={(e) => setExactMatch(e.target.checked)}
                  className="accent-[#E05E10]"
                />
                <span>Match entire cell contents</span>
              </label>
            </div>
          )}

          {/* 3. SPLIT COLUMN */}
          {dialog.kind === 'split_column' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Column to Split</label>
                  <select
                    value={splitCol}
                    onChange={(e) => setSplitCol(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Delimiter</label>
                  <input
                    type="text"
                    value={splitDelim}
                    onChange={(e) => setSplitDelim(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Comma (,)', val: ',' },
                  { label: 'Space ( )', val: ' ' },
                  { label: 'Hyphen (-)', val: '-' },
                  { label: 'Slash (/)', val: '/' },
                  { label: 'Pipe (|)', val: '|' },
                  { label: 'Underscore (_)', val: '_' },
                ].map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => setSplitDelim(d.val)}
                    className={`px-2 py-1 rounded-sm border text-[11px] ${
                      splitDelim === d.val
                        ? 'bg-[#FFF3EB] border-[#E05E10] text-[#E05E10] font-semibold'
                        : 'bg-[#FAF9F8] border-[#E1DFDD]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={splitKeepOrig}
                  onChange={(e) => setSplitKeepOrig(e.target.checked)}
                  className="accent-[#E05E10]"
                />
                <span>Keep original column</span>
              </label>
            </div>
          )}

          {/* 4. MERGE COLUMNS */}
          {dialog.kind === 'merge_columns' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1.5">
                  Select Columns to Merge ({mergeCols.length} selected)
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm max-h-32 overflow-y-auto">
                  {columns.map((c) => {
                    const active = mergeCols.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleMulti(mergeCols, setMergeCols, c.key)}
                        className={`px-2 py-1 rounded-sm border text-[11px] ${
                          active
                            ? 'bg-[#E05E10] border-[#E05E10] text-white font-semibold'
                            : 'bg-white border-[#D2D0CE] text-[#252423]'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Separator</label>
                  <input
                    type="text"
                    value={mergeSep}
                    onChange={(e) => setMergeSep(e.target.value)}
                    placeholder="e.g. space, -, /"
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">New Column Name</label>
                  <input
                    type="text"
                    value={mergeName}
                    onChange={(e) => setMergeName(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mergeKeepOrig}
                  onChange={(e) => setMergeKeepOrig(e.target.checked)}
                  className="accent-[#E05E10]"
                />
                <span>Keep original columns</span>
              </label>
            </div>
          )}

          {/* 5. GROUP BY */}
          {dialog.kind === 'group_by' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Group By Column(s)
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
                  {columns.map((c) => {
                    const active = groupCols.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleMulti(groupCols, setGroupCols, c.key)}
                        className={`px-2 py-1 rounded-sm border text-[11px] ${
                          active
                            ? 'bg-[#E05E10] border-[#E05E10] text-white font-semibold'
                            : 'bg-white border-[#D2D0CE]'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold">Aggregations</label>
                  <button
                    type="button"
                    onClick={() =>
                      setAggs([
                        ...aggs,
                        { newName: `Count_${aggs.length + 1}`, column: firstNumCol, operation: 'sum' },
                      ])
                    }
                    className="text-[11px] font-semibold text-[#1D4ED8] hover:text-[#E05E10] flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Aggregation
                  </button>
                </div>

                {aggs.map((agg, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={agg.newName}
                      onChange={(e) =>
                        setAggs(aggs.map((a, i) => (i === idx ? { ...a, newName: e.target.value } : a)))
                      }
                      placeholder="New column name"
                      className="col-span-4 border border-[#D2D0CE] rounded-sm px-2 py-1"
                    />
                    <select
                      value={agg.operation}
                      onChange={(e) =>
                        setAggs(
                          aggs.map((a, i) =>
                            i === idx ? { ...a, operation: e.target.value as any } : a
                          )
                        )
                      }
                      className="col-span-3 border border-[#D2D0CE] rounded-sm px-2 py-1"
                    >
                      <option value="sum">Sum</option>
                      <option value="avg">Average</option>
                      <option value="count">Count Rows</option>
                      <option value="distinct_count">Count Distinct</option>
                      <option value="min">Min</option>
                      <option value="max">Max</option>
                    </select>
                    <select
                      value={agg.column}
                      disabled={agg.operation === 'count'}
                      onChange={(e) =>
                        setAggs(aggs.map((a, i) => (i === idx ? { ...a, column: e.target.value } : a)))
                      }
                      className="col-span-4 border border-[#D2D0CE] rounded-sm px-2 py-1 disabled:opacity-40"
                    >
                      {columns.map((c) => (
                        <option key={c.key} value={c.key}>{c.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={aggs.length <= 1}
                      onClick={() => setAggs(aggs.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1 text-[#8A8886] hover:text-[#A4262C] disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. PIVOT COLUMN */}
          {dialog.kind === 'pivot_column' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Row Index Column</label>
                  <select
                    value={pivIndexCol}
                    onChange={(e) => setPivIndexCol(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Column to Pivot (Becomes Headers)
                  </label>
                  <select
                    value={pivNamesCol}
                    onChange={(e) => setPivNamesCol(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Values Column</label>
                  <select
                    value={pivValCol}
                    onChange={(e) => setPivValCol(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    {columns.map((c) => (
                      <option key={c.key} value={c.key}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Aggregate Function</label>
                  <select
                    value={pivAgg}
                    onChange={(e) => setPivAgg(e.target.value as any)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  >
                    <option value="sum">Sum</option>
                    <option value="avg">Average</option>
                    <option value="count">Count</option>
                    <option value="min">Min</option>
                    <option value="max">Max</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 7. UNPIVOT COLUMNS */}
          {dialog.kind === 'unpivot_columns' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Columns to Unpivot into Rows ({unpivotCols.length} selected)
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm max-h-36 overflow-y-auto">
                  {columns.map((c) => {
                    const active = unpivotCols.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleMulti(unpivotCols, setUnpivotCols, c.key)}
                        className={`px-2 py-1 rounded-sm border text-[11px] ${
                          active
                            ? 'bg-[#E05E10] border-[#E05E10] text-white font-semibold'
                            : 'bg-white border-[#D2D0CE]'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Attribute Column Name</label>
                  <input
                    type="text"
                    value={unpivotAttr}
                    onChange={(e) => setUnpivotAttr(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Value Column Name</label>
                  <input
                    type="text"
                    value={unpivotVal}
                    onChange={(e) => setUnpivotVal(e.target.value)}
                    className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 8. CONDITIONAL COLUMN */}
          {dialog.kind === 'add_conditional_column' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">New Column Name</label>
                <input
                  type="text"
                  value={condName}
                  onChange={(e) => setCondName(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Rules</span>
                  <button
                    type="button"
                    onClick={() =>
                      setCondRules([
                        ...condRules,
                        { column: defaultCol, operator: 'equals', value: '', output: '' },
                      ])
                    }
                    className="text-[11px] font-semibold text-[#1D4ED8] hover:text-[#E05E10] flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Else If Clause
                  </button>
                </div>

                {condRules.map((rule, idx) => (
                  <div key={idx} className="p-2.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#605E5C]">
                      <span>{idx === 0 ? 'IF' : 'ELSE IF'}</span>
                      {condRules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCondRules(condRules.filter((_, i) => i !== idx))}
                          className="text-[#A4262C]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <select
                        value={rule.column}
                        onChange={(e) =>
                          setCondRules(
                            condRules.map((r, i) => (i === idx ? { ...r, column: e.target.value } : r))
                          )
                        }
                        className="border border-[#D2D0CE] bg-white rounded-sm px-2 py-1"
                      >
                        {columns.map((c) => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </select>
                      <select
                        value={rule.operator}
                        onChange={(e) =>
                          setCondRules(
                            condRules.map((r, i) => (i === idx ? { ...r, operator: e.target.value } : r))
                          )
                        }
                        className="border border-[#D2D0CE] bg-white rounded-sm px-2 py-1"
                      >
                        {FILTER_OPERATORS.map((o) => (
                          <option key={o.id} value={o.id}>{o.label}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={rule.value}
                        onChange={(e) =>
                          setCondRules(
                            condRules.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                          )
                        }
                        placeholder="Value"
                        className="border border-[#D2D0CE] bg-white rounded-sm px-2 py-1"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold text-[#605E5C] w-10">THEN</span>
                      <input
                        type="text"
                        value={rule.output}
                        onChange={(e) =>
                          setCondRules(
                            condRules.map((r, i) => (i === idx ? { ...r, output: e.target.value } : r))
                          )
                        }
                        placeholder="Output value..."
                        className="flex-1 border border-[#D2D0CE] bg-white rounded-sm px-2 py-1"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[11px] font-semibold text-[#605E5C] w-12">ELSE</span>
                  <input
                    type="text"
                    value={condElse}
                    onChange={(e) => setCondElse(e.target.value)}
                    placeholder="Fallback value..."
                    className="flex-1 border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 9. CUSTOM FORMULA COLUMN */}
          {dialog.kind === 'add_custom_column' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">New Column Name</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Custom Formula</label>
                <input
                  type="text"
                  autoFocus
                  value={customFormula}
                  onChange={(e) => setCustomFormula(e.target.value)}
                  placeholder="e.g. (revenue - cost) / revenue * 100"
                  className="w-full border border-[#D2D0CE] bg-[#FAF9F8] rounded-sm px-2.5 py-1.5 font-mono"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {columns
                  .filter((c) => c.type === 'number')
                  .map((c) => {
                    const tok = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c.key) ? c.key : `[${c.key}]`;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setCustomFormula((p) => (p ? `${p} ${tok}` : tok))}
                        className="px-2 py-0.5 text-[10px] font-mono bg-[#F3F2F1] hover:bg-[#E1DFDD] border border-[#D2D0CE] rounded-sm"
                      >
                        {c.key}
                      </button>
                    );
                  })}
              </div>
              {customValidation && (
                <div
                  className={`p-2 rounded-sm border text-[11px] flex items-center gap-1.5 ${
                    customValidation.valid
                      ? 'bg-[#DFF6DD]/60 border-[#107C10]/30 text-[#107C10]'
                      : 'bg-[#FDE7E9] border-[#A4262C]/30 text-[#A4262C]'
                  }`}
                >
                  {customValidation.valid ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Formula syntax is valid.</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{customValidation.error}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 10. KEEP / REMOVE ROWS */}
          {dialog.kind === 'row_slice' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Action</label>
                <select
                  value={rowSliceType}
                  onChange={(e) => setRowSliceType(e.target.value as any)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                >
                  <option value="keep_top_rows">Keep Top Rows</option>
                  <option value="remove_top_rows">Remove Top Rows</option>
                  <option value="remove_bottom_rows">Remove Bottom Rows</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Number of Rows</label>
                <input
                  type="number"
                  min={1}
                  autoFocus
                  value={rowCount}
                  onChange={(e) => setRowCount(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 font-mono"
                />
              </div>
            </div>
          )}

          {/* 11. STANDARD MATH */}
          {dialog.kind === 'number_math' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Numeric Column</label>
                <select
                  value={mathCol}
                  onChange={(e) => setMathCol(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                >
                  {columns.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Operation</label>
                <select
                  value={mathOp}
                  onChange={(e) => setMathOp(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                >
                  <option value="multiply">Multiply by</option>
                  <option value="divide">Divide by</option>
                  <option value="add">Add</option>
                  <option value="subtract">Subtract</option>
                  <option value="round">Round (decimals)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Value</label>
                <input
                  type="number"
                  step="any"
                  autoFocus
                  value={mathArg}
                  onChange={(e) => setMathArg(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5 font-mono"
                />
              </div>
            </div>
          )}

          {/* 12. TEXT ARGUMENT */}
          {dialog.kind === 'text_arg' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Column</label>
                <select
                  value={textCol}
                  onChange={(e) => setTextCol(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                >
                  {columns.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Operation</label>
                <select
                  value={textOp}
                  onChange={(e) => setTextOp(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                >
                  <option value="add_prefix">Add Prefix</option>
                  <option value="add_suffix">Add Suffix</option>
                  <option value="extract_before_delimiter">Text Before Delimiter</option>
                  <option value="extract_after_delimiter">Text After Delimiter</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Text / Delimiter</label>
                <input
                  type="text"
                  autoFocus
                  value={textArg}
                  onChange={(e) => setTextArg(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5 font-mono"
                />
              </div>
            </div>
          )}

          {/* 13. RENAME COLUMN */}
          {dialog.kind === 'rename_column' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Column</label>
                <select
                  value={renameTarget}
                  onChange={(e) => {
                    setRenameTarget(e.target.value);
                    setRenameNew(e.target.value);
                  }}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                >
                  {columns.map((c) => (
                    <option key={c.key} value={c.key}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">New Name</label>
                <input
                  type="text"
                  autoFocus
                  value={renameNew}
                  onChange={(e) => setRenameNew(e.target.value)}
                  className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                />
              </div>
            </div>
          )}

          {/* 14 & 15. APPEND / MERGE EXTERNAL TABLE */}
          {(dialog.kind === 'append_rows' || dialog.kind === 'merge_lookup') && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FFF3EB] hover:bg-[#E05E10]/20 border border-[#E05E10]/40 text-[#E05E10] rounded-sm font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload CSV / Excel / JSON</span>
                  <input
                    type="file"
                    accept=".csv,.tsv,.xlsx,.xls,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void loadExternalFile(f);
                    }}
                  />
                </label>
                {extRows.length > 0 && (
                  <span className="text-[11px] font-mono text-[#107C10]">
                    Loaded {extRows.length} rows · {extCols.length} columns ({extName})
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1">
                  Or Paste Table (CSV / TSV / JSON)
                </label>
                <textarea
                  rows={4}
                  value={extPaste}
                  onChange={(e) => parseExternalPaste(e.target.value)}
                  placeholder="Paste headers and rows here..."
                  className="w-full border border-[#D2D0CE] bg-[#FAF9F8] rounded-sm p-2 font-mono text-[11px]"
                />
              </div>

              {extError && (
                <div className="p-2 bg-[#FDE7E9] text-[#A4262C] rounded-sm text-[11px]">
                  {extError}
                </div>
              )}

              {dialog.kind === 'merge_lookup' && extRows.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#E1DFDD]">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Current Table Key Column
                      </label>
                      <select
                        value={mergeLeftKey}
                        onChange={(e) => setMergeLeftKey(e.target.value)}
                        className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                      >
                        {columns.map((c) => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">
                        Lookup Table Key Column
                      </label>
                      <select
                        value={mergeRightKey}
                        onChange={(e) => setMergeRightKey(e.target.value)}
                        className="w-full border border-[#D2D0CE] rounded-sm px-2 py-1.5"
                      >
                        {extCols.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Columns to Bring In ({mergeIncludeCols.length} selected)
                    </label>
                    <div className="flex flex-wrap gap-1.5 p-2 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
                      {extCols.map((c) => {
                        const active = mergeIncludeCols.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => toggleMulti(mergeIncludeCols, setMergeIncludeCols, c)}
                            className={`px-2 py-0.5 rounded-sm border text-[11px] ${
                              active
                                ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white font-semibold'
                                : 'bg-white border-[#D2D0CE]'
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold mb-1">
                      Optional Prefix for Joined Columns
                    </label>
                    <input
                      type="text"
                      value={mergePrefix}
                      onChange={(e) => setMergePrefix(e.target.value)}
                      placeholder="e.g. Lookup"
                      className="w-full border border-[#D2D0CE] rounded-sm px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E1DFDD]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                (dialog.kind === 'add_custom_column' && !customValidation?.valid) ||
                ((dialog.kind === 'append_rows' || dialog.kind === 'merge_lookup') && extRows.length === 0)
              }
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] disabled:opacity-40 rounded-sm transition-colors"
            >
              OK — Add Step
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
