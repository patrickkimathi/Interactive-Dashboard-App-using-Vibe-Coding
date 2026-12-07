import React, { useState, useMemo, useEffect } from 'react';
import { Dataset, CalculatedField } from '../types/dashboard';
import { formatMetric } from '../utils/dataEngine';
import {
  validateFormula,
  evaluateFormula,
  suggestFormulas,
} from '../utils/formulaEngine';
import {
  Calculator,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Wand2,
  Code2,
  X,
} from 'lucide-react';

type GuidedOp =
  | 'subtract'
  | 'add'
  | 'multiply'
  | 'divide'
  | 'margin_pct'
  | 'ratio_pct';

interface GuidedFormulaBuilderProps {
  dataset: Dataset;
  onUpdateCalculatedFields: (fields: CalculatedField[]) => void;
  compact?: boolean;
}

const OPERATIONS: {
  id: GuidedOp;
  label: string;
  symbol: string;
  defaultFmt: 'plain' | 'currency' | 'percentage';
}[] = [
  { id: 'subtract', label: 'Subtract', symbol: 'A − B', defaultFmt: 'plain' },
  { id: 'add', label: 'Add', symbol: 'A + B', defaultFmt: 'plain' },
  { id: 'multiply', label: 'Multiply', symbol: 'A × B', defaultFmt: 'plain' },
  { id: 'divide', label: 'Divide', symbol: 'A ÷ B', defaultFmt: 'plain' },
  {
    id: 'margin_pct',
    label: 'Margin %',
    symbol: '(A − B) ÷ A %',
    defaultFmt: 'percentage',
  },
  {
    id: 'ratio_pct',
    label: 'Share %',
    symbol: 'A ÷ B × 100%',
    defaultFmt: 'percentage',
  },
];

function formatToken(key: string): string {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ? key : `[${key}]`;
}

export const GuidedFormulaBuilder: React.FC<GuidedFormulaBuilderProps> = ({
  dataset,
  onUpdateCalculatedFields,
  compact = false,
}) => {
  const numericCols = useMemo(
    () => dataset.columns.filter((c) => c.type === 'number'),
    [dataset.columns]
  );

  const [mode, setMode] = useState<'guided' | 'custom'>('guided');
  const [colA, setColA] = useState<string>(numericCols[0]?.key || '');
  const [colB, setColB] = useState<string>(
    numericCols[1]?.key || numericCols[0]?.key || ''
  );
  const [rightKind, setRightKind] = useState<'column' | 'number'>(
    numericCols.length > 1 ? 'column' : 'number'
  );
  const [constB, setConstB] = useState<string>('100');
  const [op, setOp] = useState<GuidedOp>('subtract');

  const [formulaLabel, setFormulaLabel] = useState('');
  const [customExpr, setCustomExpr] = useState('');
  const [formulaFormat, setFormulaFormat] = useState<
    'plain' | 'currency' | 'percentage'
  >('plain');
  const [userEditedLabel, setUserEditedLabel] = useState(false);

  useEffect(() => {
    if (numericCols.length > 0 && !numericCols.some((c) => c.key === colA)) {
      setColA(numericCols[0].key);
    }
    if (numericCols.length > 1 && !numericCols.some((c) => c.key === colB)) {
      setColB(numericCols[1].key);
    }
  }, [numericCols, colA, colB]);

  // Build expression automatically in guided mode
  const guidedExpr = useMemo(() => {
    if (!colA) return '';
    const a = formatToken(colA);
    const b =
      rightKind === 'column'
        ? colB
          ? formatToken(colB)
          : ''
        : constB.trim();
    if (!b) return '';

    switch (op) {
      case 'add':
        return `${a} + ${b}`;
      case 'subtract':
        return `${a} - ${b}`;
      case 'multiply':
        return `${a} * ${b}`;
      case 'divide':
        return `${a} / ${b}`;
      case 'margin_pct':
        return `((${a} - ${b}) / ${a}) * 100`;
      case 'ratio_pct':
        return `(${a} / ${b}) * 100`;
    }
  }, [colA, colB, rightKind, constB, op]);

  const activeExpr = mode === 'guided' ? guidedExpr : customExpr;

  // Auto-suggest friendly name & format in guided mode unless user typed custom name
  useEffect(() => {
    if (mode !== 'guided' || userEditedLabel) return;
    const colAMeta = numericCols.find((c) => c.key === colA);
    const colBMeta = numericCols.find((c) => c.key === colB);
    if (!colAMeta) return;

    const rightLabel =
      rightKind === 'column' ? colBMeta?.label || 'Value' : constB || '0';

    let nextName = '';
    if (op === 'subtract') nextName = `${colAMeta.label} minus ${rightLabel}`;
    else if (op === 'add') nextName = `${colAMeta.label} plus ${rightLabel}`;
    else if (op === 'multiply') nextName = `${colAMeta.label} × ${rightLabel}`;
    else if (op === 'divide') nextName = `${colAMeta.label} per ${rightLabel}`;
    else if (op === 'margin_pct') nextName = `${colAMeta.label} Margin %`;
    else if (op === 'ratio_pct') nextName = `${colAMeta.label} / ${rightLabel} %`;

    setFormulaLabel(nextName);
    if (op === 'margin_pct' || op === 'ratio_pct') {
      setFormulaFormat('percentage');
    } else if (colAMeta.isCurrency && op !== 'divide') {
      setFormulaFormat('currency');
    } else {
      setFormulaFormat('plain');
    }
  }, [mode, colA, colB, rightKind, constB, op, numericCols, userEditedLabel]);

  const validation = useMemo(() => {
    if (!activeExpr.trim()) return null;
    return validateFormula(activeExpr, dataset.columns);
  }, [activeExpr, dataset.columns]);

  const suggestions = useMemo(
    () => suggestFormulas(dataset.columns),
    [dataset.columns]
  );

  // Live 3-row preview
  const previewRows = useMemo(() => {
    if (!validation?.valid || !activeExpr.trim()) return [];
    const labelCol =
      dataset.columns.find((c) => c.type === 'string' || c.type === 'date') ||
      dataset.columns[0];
    return dataset.records.slice(0, 3).map((row, idx) => ({
      rowIndex: idx + 1,
      rowLabel: labelCol ? String(row[labelCol.key] ?? `Row ${idx + 1}`) : `Row ${idx + 1}`,
      result: evaluateFormula(activeExpr, row, dataset.columns),
    }));
  }, [validation, activeExpr, dataset]);

  const calculatedFields = dataset.calculatedFields || [];

  const handleAddFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formulaLabel.trim() || !activeExpr.trim() || !validation?.valid) return;

    const baseKey = formulaLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const key = dataset.columns.some((c) => c.key === baseKey)
      ? `${baseKey}_${Date.now().toString().slice(-3)}`
      : baseKey || `calc_${Date.now()}`;

    const newField: CalculatedField = {
      id: `calc_${Date.now()}`,
      key,
      label: formulaLabel.trim(),
      formula: activeExpr.trim(),
      isCurrency: formulaFormat === 'currency',
      isPercentage: formulaFormat === 'percentage',
    };

    onUpdateCalculatedFields([...calculatedFields, newField]);
    setFormulaLabel('');
    setCustomExpr('');
    setUserEditedLabel(false);
  };

  const handleInsertToken = (token: string) => {
    setMode('custom');
    setCustomExpr((prev) => (prev ? `${prev} ${token}` : token));
  };

  return (
    <div className="space-y-4">
      {/* Existing Calculated Columns */}
      {calculatedFields.length > 0 && (
        <div className="divide-y divide-[#EDEBE9] border border-[#EDEBE9] rounded-sm overflow-hidden">
          {calculatedFields.map((field) => (
            <div
              key={field.id}
              className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[#FAF9F8]"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#252423] truncate">
                  {field.label}
                </div>
                <code className="text-[11px] font-mono text-[#1D4ED8] truncate block">
                  = {field.formula}
                </code>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateCalculatedFields(
                    calculatedFields.filter((f) => f.id !== field.id)
                  )
                }
                title="Delete formula column"
                className="p-1 text-[#8A8886] hover:text-[#A4262C]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Mode Switcher: Guided vs Custom */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-[#F3F2F1] p-0.5 rounded-sm border border-[#E1DFDD]">
          <button
            type="button"
            onClick={() => setMode('guided')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-xs flex items-center gap-1.5 transition-colors ${
              mode === 'guided'
                ? 'bg-white text-[#E05E10] shadow-2xs font-semibold'
                : 'text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Guided Builder</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!customExpr && guidedExpr) setCustomExpr(guidedExpr);
              setMode('custom');
            }}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-xs flex items-center gap-1.5 transition-colors ${
              mode === 'custom'
                ? 'bg-white text-[#1D4ED8] shadow-2xs font-semibold'
                : 'text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Custom Expression</span>
          </button>
        </div>

        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {suggestions.slice(0, compact ? 2 : 4).map((s, i) => (
              <button
                type="button"
                key={i}
                onClick={() => {
                  setMode('custom');
                  setUserEditedLabel(true);
                  setFormulaLabel(s.label);
                  setCustomExpr(s.formula);
                  setFormulaFormat(
                    s.isCurrency ? 'currency' : s.isPercentage ? 'percentage' : 'plain'
                  );
                }}
                className="px-2 py-0.5 text-[10px] font-medium bg-[#FFF3EB] hover:bg-[#E05E10]/20 text-[#252423] border border-[#E05E10]/40 rounded-sm"
              >
                + {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {numericCols.length === 0 ? (
        <div className="p-3 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm text-xs text-[#605E5C]">
          No numeric columns detected yet. Set a column type to <strong>Number</strong> in Model view to build formulas.
        </div>
      ) : (
        <form onSubmit={handleAddFormula} className="space-y-3">
          {mode === 'guided' ? (
            <div className="space-y-3 p-3 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
              {/* Step 1: Pick Column A */}
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  1. First Value (Column A)
                </label>
                <select
                  value={colA}
                  onChange={(e) => setColA(e.target.value)}
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                >
                  {numericCols.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Pick Operation */}
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  2. Calculation
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {OPERATIONS.map((item) => {
                    const active = op === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setOp(item.id)}
                        className={`px-2 py-1.5 rounded-sm border text-left transition-colors ${
                          active
                            ? 'bg-[#FFF3EB] border-[#E05E10] text-[#252423]'
                            : 'bg-white border-[#E1DFDD] text-[#605E5C] hover:border-[#C8C6C4]'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">
                          {item.label}
                        </div>
                        <div className="text-[10px] font-mono text-[#605E5C] mt-0.5">
                          {item.symbol}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Pick Column B or Fixed Number */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#3B3A39]">
                    3. Second Value (B)
                  </label>
                  <div className="inline-flex text-[10px] bg-white border border-[#D2D0CE] rounded-xs overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setRightKind('column')}
                      className={`px-2 py-0.5 ${
                        rightKind === 'column'
                          ? 'bg-[#E05E10] text-white font-semibold'
                          : 'text-[#605E5C]'
                      }`}
                    >
                      Column
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightKind('number')}
                      className={`px-2 py-0.5 ${
                        rightKind === 'number'
                          ? 'bg-[#E05E10] text-white font-semibold'
                          : 'text-[#605E5C]'
                      }`}
                    >
                      Number
                    </button>
                  </div>
                </div>

                {rightKind === 'column' ? (
                  <select
                    value={colB}
                    onChange={(e) => setColB(e.target.value)}
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                  >
                    {numericCols.map((col) => (
                      <option key={col.key} value={col.key}>
                        {col.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    step="any"
                    value={constB}
                    onChange={(e) => setConstB(e.target.value)}
                    placeholder="e.g. 1.15 or 100"
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                  />
                )}
              </div>

              {/* Generated Formula Readout */}
              {guidedExpr && (
                <div className="text-[11px] font-mono text-[#1D4ED8] bg-white border border-[#E1DFDD] rounded-sm px-2.5 py-1.5 truncate">
                  Formula: = {guidedExpr}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                  Formula Expression
                </label>
                <input
                  type="text"
                  required
                  value={customExpr}
                  onChange={(e) => setCustomExpr(e.target.value)}
                  placeholder="e.g. (profit / sales) * 100"
                  className="w-full bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {numericCols.map((col) => (
                  <button
                    type="button"
                    key={col.key}
                    onClick={() => handleInsertToken(formatToken(col.key))}
                    className="px-2 py-0.5 text-[10px] font-mono bg-[#F3F2F1] hover:bg-[#E1DFDD] border border-[#D2D0CE] text-[#252423] rounded-sm"
                  >
                    {col.key}
                  </button>
                ))}
                {['+', '-', '*', '/', '(', ')'].map((sym) => (
                  <button
                    type="button"
                    key={sym}
                    onClick={() => handleInsertToken(sym)}
                    className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#EFF6FF] hover:bg-[#1D4ED8]/15 border border-[#1D4ED8]/30 text-[#1D4ED8] rounded-sm"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Measure Name & Output Format */}
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                New Column Name
              </label>
              <input
                type="text"
                required
                value={formulaLabel}
                onChange={(e) => {
                  setUserEditedLabel(true);
                  setFormulaLabel(e.target.value);
                }}
                placeholder="e.g. Profit Margin %"
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                Format
              </label>
              <select
                value={formulaFormat}
                onChange={(e) =>
                  setFormulaFormat(
                    e.target.value as 'plain' | 'currency' | 'percentage'
                  )
                }
                className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
              >
                <option value="plain">Number (#)</option>
                <option value="currency">Currency ($)</option>
                <option value="percentage">Percent (%)</option>
              </select>
            </div>
          </div>

          {/* Live 3-Row Preview */}
          {validation && (
            <div
              className={`p-2.5 rounded-sm border text-[11px] ${
                validation.valid
                  ? 'bg-[#DFF6DD]/50 border-[#107C10]/30 text-[#107C10]'
                  : 'bg-[#FDE7E9] border-[#A4262C]/30 text-[#A4262C]'
              }`}
            >
              {validation.valid ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1 font-semibold">
                    <Check className="w-3.5 h-3.5" />
                    <span>Live Preview (First {previewRows.length} rows)</span>
                  </div>
                  <div className="bg-white/90 rounded-xs border border-[#107C10]/20 divide-y divide-[#EDEBE9]">
                    {previewRows.map((p) => (
                      <div
                        key={p.rowIndex}
                        className="px-2 py-1 flex items-center justify-between gap-2 text-[11px] text-[#252423]"
                      >
                        <span className="text-[#605E5C] truncate">
                          Row {p.rowIndex}: {p.rowLabel}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#252423] shrink-0">
                          {formatMetric(p.result, {
                            isCurrency: formulaFormat === 'currency',
                            isPercentage: formulaFormat === 'percentage',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{validation.error}</span>
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!validation?.valid || !formulaLabel.trim()}
            className="w-full py-2 bg-[#E05E10] hover:bg-[#C24D0A] disabled:opacity-40 text-white text-xs font-semibold rounded-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Calculated Column</span>
          </button>
        </form>
      )}
    </div>
  );
};

interface FormulaBuilderModalProps {
  isOpen: boolean;
  dataset: Dataset | null;
  onUpdateCalculatedFields: (fields: CalculatedField[]) => void;
  onClose: () => void;
}

export const FormulaBuilderModal: React.FC<FormulaBuilderModalProps> = ({
  isOpen,
  dataset,
  onUpdateCalculatedFields,
  onClose,
}) => {
  if (!isOpen || !dataset) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-export" data-no-export="true">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white border border-[#D2D0CE] rounded-md shadow-2xl overflow-hidden z-10 text-[#252423] max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#E05E10]" />
            <div>
              <h2 className="text-sm font-semibold text-[#252423]">
                Guided Formula Builder
              </h2>
              <p className="text-[11px] text-[#605E5C]">
                Create new calculated columns in seconds — no DAX syntax required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-sm text-[#605E5C] hover:text-[#252423] hover:bg-[#EDEBE9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <GuidedFormulaBuilder
            dataset={dataset}
            onUpdateCalculatedFields={onUpdateCalculatedFields}
          />
        </div>
      </div>
    </div>
  );
};
