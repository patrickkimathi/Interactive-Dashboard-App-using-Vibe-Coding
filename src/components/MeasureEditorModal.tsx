import React, { useState, useMemo, useEffect } from 'react';
import { Dataset, Measure } from '../types/dashboard';
import {
  makeMeasureKey,
  validateMeasureFormula,
  QUICK_MEASURE_TEMPLATES,
  QuickMeasureTemplateId,
  buildQuickMeasureSpec,
} from '../utils/measureEngine';
import { formatMetric } from '../utils/dataEngine';
import {
  X,
  Calculator,
  Sparkles,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  Edit2,
} from 'lucide-react';

interface MeasureEditorModalProps {
  isOpen: boolean;
  initialMode: 'measure' | 'quick_measure';
  editingMeasure?: Measure | null;
  dataset: Dataset | null;
  onSaveMeasures: (nextMeasures: Measure[]) => void;
  onClose: () => void;
}

const DAX_FUNCTIONS = [
  { label: 'SUM()', snippet: 'SUM([])', desc: 'Sum of column' },
  { label: 'AVERAGE()', snippet: 'AVERAGE([])', desc: 'Average of column' },
  { label: 'DIVIDE()', snippet: 'DIVIDE(, , 0)', desc: 'Safe division' },
  { label: 'CALCULATE()', snippet: 'CALCULATE(SUM([]), [] = "")', desc: 'Filtered expression' },
  { label: 'DISTINCTCOUNT()', snippet: 'DISTINCTCOUNT([])', desc: 'Unique values' },
  { label: 'COUNTROWS()', snippet: 'COUNTROWS()', desc: 'Row count' },
  { label: 'ALL_SUM()', snippet: 'ALL_SUM([])', desc: 'Grand total sum' },
  { label: 'MIN()', snippet: 'MIN([])', desc: 'Minimum value' },
  { label: 'MAX()', snippet: 'MAX([])', desc: 'Maximum value' },
  { label: 'MEDIAN()', snippet: 'MEDIAN([])', desc: 'Median value' },
  { label: 'IF()', snippet: 'IF(, , )', desc: 'Conditional logic' },
];

export const MeasureEditorModal: React.FC<MeasureEditorModalProps> = ({
  isOpen,
  initialMode,
  editingMeasure = null,
  dataset,
  onSaveMeasures,
  onClose,
}) => {
  const [mode, setMode] = useState<'measure' | 'quick_measure'>(initialMode);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [formula, setFormula] = useState('');
  const [format, setFormat] = useState<'number' | 'currency' | 'percentage'>('number');
  const [description, setDescription] = useState('');

  // Quick Measure Wizard state
  const [qmTemplateId, setQmTemplateId] = useState<QuickMeasureTemplateId>('ratio_margin');
  const [qmPrimaryCol, setQmPrimaryCol] = useState('');
  const [qmSecondaryCol, setQmSecondaryCol] = useState('');
  const [qmFilterCol, setQmFilterCol] = useState('');
  const [qmFilterVal, setQmFilterVal] = useState('');
  const [qmNameOverride, setQmNameOverride] = useState('');

  const measures = dataset?.measures || [];
  const columns = dataset?.columns || [];
  const records = dataset?.records || [];
  const numericCols = useMemo(
    () => columns.filter((c) => c.type === 'number'),
    [columns]
  );
  const categoricalCols = useMemo(
    () => columns.filter((c) => c.type === 'string' || c.type === 'boolean'),
    [columns]
  );

  useEffect(() => {
    if (!isOpen || !dataset) return;
    setMode(editingMeasure ? 'measure' : initialMode);
    if (editingMeasure) {
      setEditingId(editingMeasure.id);
      setName(editingMeasure.name);
      setFormula(editingMeasure.formula);
      setFormat(editingMeasure.format || 'number');
      setDescription(editingMeasure.description || '');
    } else {
      setEditingId(null);
      setName('');
      const firstNum = numericCols[0]?.key || '';
      setFormula(firstNum ? `SUM([${firstNum}])` : 'COUNTROWS()');
      setFormat(numericCols[0]?.isCurrency ? 'currency' : 'number');
      setDescription('');
    }

    const num0 = numericCols[0]?.key || columns[0]?.key || '';
    const num1 = numericCols[1]?.key || num0;
    const cat0 = categoricalCols[0]?.key || columns[0]?.key || '';
    const cat0Val = categoricalCols[0]?.uniqueValues?.[0] || '';
    setQmTemplateId('ratio_margin');
    setQmPrimaryCol(num0);
    setQmSecondaryCol(num1);
    setQmFilterCol(cat0);
    setQmFilterVal(cat0Val);
    setQmNameOverride('');
  }, [isOpen, initialMode, editingMeasure, dataset]);

  const activeQmTemplate = useMemo(
    () =>
      QUICK_MEASURE_TEMPLATES.find((t) => t.id === qmTemplateId) ||
      QUICK_MEASURE_TEMPLATES[0],
    [qmTemplateId]
  );

  const generatedQmSpec = useMemo(() => {
    return buildQuickMeasureSpec({
      templateId: qmTemplateId,
      primaryCol: qmPrimaryCol,
      secondaryCol: qmSecondaryCol,
      filterCol: qmFilterCol,
      filterValue: qmFilterVal,
      columns,
    });
  }, [qmTemplateId, qmPrimaryCol, qmSecondaryCol, qmFilterCol, qmFilterVal, columns]);

  const activeFormulaToValidate =
    mode === 'measure' ? formula : generatedQmSpec.formula;
  const activeFormat = mode === 'measure' ? format : generatedQmSpec.format;

  const validation = useMemo(() => {
    if (!isOpen || !dataset) {
      return { valid: false, previewValue: null as number | null };
    }
    return validateMeasureFormula(
      activeFormulaToValidate,
      records,
      measures,
      columns
    );
  }, [isOpen, dataset, activeFormulaToValidate, records, measures, columns]);

  if (!isOpen || !dataset) return null;

  const handleSaveMeasure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) return;

    const finalName =
      mode === 'measure'
        ? name.trim() || 'New Measure'
        : qmNameOverride.trim() || generatedQmSpec.name;
    const finalFormula =
      mode === 'measure' ? formula.trim() : generatedQmSpec.formula;
    const finalFormat =
      mode === 'measure' ? format : generatedQmSpec.format;

    if (editingId && mode === 'measure') {
      const next = measures.map((m) =>
        m.id === editingId
          ? {
              ...m,
              name: finalName,
              formula: finalFormula,
              format: finalFormat,
              description: description.trim() || undefined,
            }
          : m
      );
      onSaveMeasures(next);
    } else {
      const existingKeys = new Set(measures.map((m) => m.key));
      const newMeasure: Measure = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        key: makeMeasureKey(finalName, existingKeys),
        name: finalName,
        formula: finalFormula,
        format: finalFormat,
        description:
          mode === 'measure'
            ? description.trim() || undefined
            : activeQmTemplate.description,
      };
      onSaveMeasures([...measures, newMeasure]);
    }

    setEditingId(null);
    setName('');
    setDescription('');
    setQmNameOverride('');
    onClose();
  };

  const handleStartEditExisting = (m: Measure) => {
    setMode('measure');
    setEditingId(m.id);
    setName(m.name);
    setFormula(m.formula);
    setFormat(m.format || 'number');
    setDescription(m.description || '');
  };

  const handleDeleteExisting = (id: string) => {
    onSaveMeasures(measures.filter((m) => m.id !== id));
    if (editingId === id) {
      setEditingId(null);
      setName('');
    }
  };

  const handleToggleHideExisting = (id: string) => {
    onSaveMeasures(
      measures.map((m) => (m.id === id ? { ...m, isHidden: !m.isHidden } : m))
    );
  };

  const filterColUniqueVals =
    columns.find((c) => c.key === qmFilterCol)?.uniqueValues || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 no-export"
      data-no-export="true"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative w-full max-w-3xl max-h-[90vh] bg-white border border-[#D2D0CE] rounded-md shadow-2xl flex flex-col overflow-hidden z-10 text-[#252423]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E1DFDD] bg-[#FAF9F8] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-sm bg-[#EFF6FF] text-[#1D4ED8]">
              {mode === 'measure' ? (
                <Calculator className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#E05E10]" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#252423]">
                {editingId
                  ? 'Edit DAX Measure'
                  : mode === 'measure'
                  ? 'New Measure (DAX)'
                  : 'New Quick Measure'}
              </h2>
              <p className="text-[11px] text-[#605E5C]">
                Dynamic calculations evaluated on the fly across filters, charts, and KPIs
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

        {/* Mode Switch Tabs */}
        <div className="flex items-center gap-1 px-5 pt-2.5 bg-[#F3F2F1] border-b border-[#E1DFDD] shrink-0">
          <button
            type="button"
            onClick={() => setMode('measure')}
            className={`px-3.5 py-2 text-xs font-semibold border-t border-x rounded-t-xs transition-colors flex items-center gap-1.5 ${
              mode === 'measure'
                ? 'bg-white text-[#1D4ED8] border-[#E1DFDD] -mb-px'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>DAX Measure Editor</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setMode('quick_measure');
            }}
            className={`px-3.5 py-2 text-xs font-semibold border-t border-x rounded-t-xs transition-colors flex items-center gap-1.5 ${
              mode === 'quick_measure'
                ? 'bg-white text-[#E05E10] border-[#E1DFDD] -mb-px'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Quick Measure Wizard</span>
          </button>
        </div>

        <form
          onSubmit={handleSaveMeasure}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          {mode === 'measure' ? (
            <>
              {/* Name & Format */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    Measure Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Profit Margin % or Total Sales"
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-3 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    Display Format
                  </label>
                  <select
                    value={format}
                    onChange={(e) =>
                      setFormat(e.target.value as 'number' | 'currency' | 'percentage')
                    }
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#1D4ED8]"
                  >
                    <option value="number">Decimal / Number</option>
                    <option value="currency">Currency ($)</option>
                    <option value="percentage">Percentage (%)</option>
                  </select>
                </div>
              </div>

              {/* DAX Formula Bar */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#3B3A39]">
                    DAX Formula Expression
                  </label>
                  <span className="text-[10px] font-mono text-[#605E5C]">
                    {name.trim() || 'Measure'} =
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={formula}
                  onChange={(e) => setFormula(e.target.value)}
                  placeholder="e.g. DIVIDE(SUM([profit]), SUM([revenue]), 0) * 100"
                  className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-sm px-3 py-2 text-xs font-mono text-[#1D4ED8] focus:outline-hidden focus:border-[#1D4ED8]"
                />
              </div>

              {/* Click-to-Insert DAX Functions */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold text-[#605E5C] uppercase tracking-wider">
                  Insert DAX Function
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DAX_FUNCTIONS.map((fn) => (
                    <button
                      key={fn.label}
                      type="button"
                      title={fn.desc}
                      onClick={() =>
                        setFormula((prev) =>
                          prev.trim() ? `${prev} ${fn.snippet}` : fn.snippet
                        )
                      }
                      className="px-2 py-1 text-[11px] font-mono bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] rounded-xs transition-colors"
                    >
                      {fn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Click-to-Insert Columns & Existing Measures */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold text-[#605E5C] uppercase tracking-wider">
                  Insert Column or Measure Reference
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
                  {columns.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() =>
                        setFormula((prev) => `${prev}[${c.key}]`)
                      }
                      className="px-2 py-0.5 text-[11px] font-mono bg-white hover:bg-[#FFF3EB] hover:border-[#E05E10] text-[#252423] border border-[#D2D0CE] rounded-xs transition-colors"
                    >
                      [{c.key}]
                    </button>
                  ))}
                  {measures
                    .filter((m) => m.id !== editingId)
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setFormula((prev) => `${prev}[${m.name}]`)
                        }
                        className="px-2 py-0.5 text-[11px] font-mono bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#93C5FD] rounded-xs transition-colors"
                      >
                        Σ [{m.name}]
                      </button>
                    ))}
                </div>
              </div>

              {/* Optional Description */}
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain what this KPI measures"
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-3 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#1D4ED8]"
                />
              </div>
            </>
          ) : (
            /* ===== QUICK MEASURE WIZARD ===== */
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1.5">
                  1. Choose Calculation
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_MEASURE_TEMPLATES.map((tpl) => {
                    const active = qmTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setQmTemplateId(tpl.id)}
                        className={`p-2.5 rounded-sm border text-left transition-colors ${
                          active
                            ? 'bg-[#FFF3EB] border-[#E05E10] ring-1 ring-[#E05E10]/30'
                            : 'bg-[#FAF9F8] border-[#E1DFDD] hover:border-[#C8C6C4]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#252423]">
                            {tpl.name}
                          </span>
                          <span className="text-[10px] text-[#605E5C]">
                            {tpl.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#605E5C] mt-0.5 leading-snug">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Measure Field Pickers */}
              {qmTemplateId !== 'row_count' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                      {activeQmTemplate.needsSecondMetric
                        ? 'Numerator / Primary Field (A)'
                        : activeQmTemplate.needsAnyColumn
                        ? 'Column to Count'
                        : 'Base Value Column'}
                    </label>
                    <select
                      value={qmPrimaryCol}
                      onChange={(e) => setQmPrimaryCol(e.target.value)}
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                    >
                      {(activeQmTemplate.needsAnyColumn ? columns : numericCols.length > 0 ? numericCols : columns).map(
                        (c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  {activeQmTemplate.needsSecondMetric && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                        Denominator / Second Field (B)
                      </label>
                      <select
                        value={qmSecondaryCol}
                        onChange={(e) => setQmSecondaryCol(e.target.value)}
                        className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                      >
                        {(numericCols.length > 0 ? numericCols : columns).map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeQmTemplate.needsFilter && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                          Filter Column
                        </label>
                        <select
                          value={qmFilterCol}
                          onChange={(e) => {
                            const nextCol = e.target.value;
                            setQmFilterCol(nextCol);
                            const vals =
                              columns.find((c) => c.key === nextCol)?.uniqueValues || [];
                            setQmFilterVal(vals[0] || '');
                          }}
                          className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                        >
                          {(categoricalCols.length > 0 ? categoricalCols : columns).map(
                            (c) => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                          Equals Value
                        </label>
                        {filterColUniqueVals.length > 0 ? (
                          <select
                            value={qmFilterVal}
                            onChange={(e) => setQmFilterVal(e.target.value)}
                            className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                          >
                            {filterColUniqueVals.map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={qmFilterVal}
                            onChange={(e) => setQmFilterVal(e.target.value)}
                            placeholder="Filter value..."
                            className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423]"
                          />
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Generated Name & DAX Preview */}
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    Measure Name
                  </label>
                  <input
                    type="text"
                    value={qmNameOverride}
                    onChange={(e) => setQmNameOverride(e.target.value)}
                    placeholder={generatedQmSpec.name}
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-3 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
                <div className="p-2.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm">
                  <div className="text-[10px] font-semibold text-[#605E5C] mb-1">
                    Generated DAX Formula
                  </div>
                  <div className="font-mono text-[11px] text-[#1D4ED8] break-all">
                    {qmNameOverride.trim() || generatedQmSpec.name} ={' '}
                    {generatedQmSpec.formula}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Live Evaluation Preview Banner */}
          <div
            className={`p-3 rounded-sm border flex items-center justify-between gap-3 ${
              validation.valid
                ? 'bg-[#DFF6DD]/50 border-[#107C10]/30'
                : 'bg-[#FDE7E9]/70 border-[#A4262C]/30'
            }`}
          >
            <div className="flex items-center gap-2 text-xs">
              {validation.valid ? (
                <>
                  <Check className="w-4 h-4 text-[#107C10] shrink-0" />
                  <span className="font-medium text-[#107C10]">
                    Valid DAX Measure (evaluated across {records.length} rows)
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-[#A4262C] shrink-0" />
                  <span className="text-[#A4262C]">
                    {validation.error || 'Invalid DAX expression'}
                  </span>
                </>
              )}
            </div>
            {validation.valid && validation.previewValue !== null && (
              <div className="text-sm font-bold font-mono tabular-nums text-[#252423]">
                {formatMetric(validation.previewValue, {
                  isCurrency: activeFormat === 'currency',
                  isPercentage: activeFormat === 'percentage',
                })}
              </div>
            )}
          </div>

          {/* Existing Measures Library */}
          {measures.length > 0 && (
            <div className="pt-2 border-t border-[#E1DFDD] space-y-2">
              <div className="text-[11px] font-semibold text-[#605E5C]">
                Existing Measures in Model ({measures.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {measures.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[#252423] flex items-center gap-1.5">
                        <Calculator className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                        <span className={`truncate ${m.isHidden ? 'opacity-50 line-through' : ''}`}>
                          {m.name}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-[#605E5C] truncate">
                        {m.formula}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEditExisting(m)}
                        title="Edit measure"
                        className="p-1 text-[#605E5C] hover:text-[#1D4ED8] hover:bg-white rounded-xs"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleHideExisting(m.id)}
                        title={m.isHidden ? 'Unhide measure' : 'Hide measure'}
                        className="p-1 text-[#605E5C] hover:text-[#252423] hover:bg-white rounded-xs"
                      >
                        {m.isHidden ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExisting(m.id)}
                        title="Delete measure"
                        className="p-1 text-[#605E5C] hover:text-[#A4262C] hover:bg-[#FDE7E9] rounded-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer */}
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
              disabled={!validation.valid}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] disabled:opacity-40 rounded-sm transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {editingId && mode === 'measure'
                  ? 'Update Measure'
                  : mode === 'quick_measure'
                  ? 'Add Quick Measure'
                  : 'Create Measure'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
