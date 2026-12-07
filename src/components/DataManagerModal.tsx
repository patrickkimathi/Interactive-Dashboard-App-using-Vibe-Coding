import React, { useState, useEffect, useMemo } from 'react';
import {
  Dataset,
  DataRecord,
  ColumnMeta,
  ColumnType,
  CalculatedField,
  DataCleaningOptions,
} from '../types/dashboard';
import {
  parseCSV,
  parseJSON,
  parseExcelWorkbook,
  inferColumns,
  cleanAndCoerceRecords,
  formatMetric,
} from '../utils/dataEngine';
import {
  validateFormula,
  evaluateFormula,
  suggestFormulas,
} from '../utils/formulaEngine';
import {
  X,
  Upload,
  FileText,
  Table as TableIcon,
  Check,
  AlertCircle,
  Plus,
  Trash2,
  Database,
  Eye,
  ArrowRight,
  Sliders,
  Calculator,
  FileSpreadsheet,
} from 'lucide-react';

interface DataManagerModalProps {
  isOpen: boolean;
  initialTab?: 'paste' | 'upload' | 'schema' | 'table';
  activeDataset: Dataset | null;
  onApplyCustomDataset: (dataset: Dataset) => void;
  onUpdateActiveRecords: (records: DataRecord[]) => void;
  onUpdateActiveSchema: (columns: ColumnMeta[], cleaning?: DataCleaningOptions) => void;
  onUpdateCalculatedFields: (fields: CalculatedField[]) => void;
  onClose: () => void;
}

interface ParsedPreviewState {
  rawRecords: DataRecord[];
  columns: ColumnMeta[];
  fileName?: string;
  excelSheets?: Record<string, DataRecord[]>;
  sheetNames?: string[];
  activeSheet?: string;
}

const DEFAULT_CLEANING: DataCleaningOptions = {
  trimWhitespace: true,
  removeDuplicates: false,
  fillEmptyNumbersWithZero: false,
};

export const DataManagerModal: React.FC<DataManagerModalProps> = ({
  isOpen,
  initialTab = 'upload',
  activeDataset,
  onApplyCustomDataset,
  onUpdateActiveRecords,
  onUpdateActiveSchema,
  onUpdateCalculatedFields,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste' | 'schema' | 'table'>(initialTab);
  const [pastedText, setPastedText] = useState('');
  const [datasetName, setDatasetName] = useState('Imported Table');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<ParsedPreviewState | null>(null);
  const [cleaningOptions, setCleaningOptions] = useState<DataCleaningOptions>(DEFAULT_CLEANING);

  // Table editor state
  const [tableSearch, setTableSearch] = useState('');
  const [editingRowIdx, setEditingRowIdx] = useState<number | null>(null);

  // Formula Builder state
  const [formulaLabel, setFormulaLabel] = useState('');
  const [formulaExpr, setFormulaExpr] = useState('');
  const [formulaFormat, setFormulaFormat] = useState<'plain' | 'currency' | 'percentage'>('plain');

  useEffect(() => {
    if (isOpen) {
      if ((initialTab === 'schema' || initialTab === 'table') && !activeDataset) {
        setActiveTab('upload');
      } else {
        setActiveTab(initialTab);
      }
      setParseError(null);
    }
  }, [isOpen, initialTab, activeDataset]);

  // Auto-parse pasted CSV / TSV / JSON
  useEffect(() => {
    if (!pastedText.trim()) {
      if (!parsedPreview?.excelSheets) {
        setParsedPreview(null);
      }
      setParseError(null);
      return;
    }

    const trimmed = pastedText.trim();
    if (
      trimmed.length > 10 &&
      (trimmed.includes('\n') || trimmed.startsWith('[') || trimmed.startsWith('{'))
    ) {
      try {
        const records =
          trimmed.startsWith('[') || trimmed.startsWith('{')
            ? parseJSON(trimmed)
            : parseCSV(trimmed);

        if (records && records.length > 0) {
          const columns = inferColumns(records);
          setParsedPreview({ rawRecords: records, columns });
          setParseError(null);
        }
      } catch {
        // Wait for complete input
      }
    }
  }, [pastedText]);

  const cleanedPreview = useMemo(() => {
    if (!parsedPreview) return null;
    return cleanAndCoerceRecords(
      parsedPreview.rawRecords,
      parsedPreview.columns,
      cleaningOptions
    );
  }, [parsedPreview, cleaningOptions]);

  const formulaValidation = useMemo(() => {
    if (!activeDataset || !formulaExpr.trim()) return null;
    return validateFormula(formulaExpr, activeDataset.columns);
  }, [formulaExpr, activeDataset]);

  const formulaSuggestions = useMemo(
    () => (activeDataset ? suggestFormulas(activeDataset.columns) : []),
    [activeDataset]
  );

  if (!isOpen) return null;

  const handlePreviewPasted = () => {
    setParseError(null);
    if (!pastedText.trim()) {
      setParseError('Please paste CSV, TSV, or JSON data first.');
      return;
    }

    try {
      const trimmed = pastedText.trim();
      const records =
        trimmed.startsWith('[') || trimmed.startsWith('{')
          ? parseJSON(trimmed)
          : parseCSV(trimmed);

      if (!records || records.length === 0) {
        setParseError('No records could be extracted. Verify the header row and delimiter format.');
        return;
      }

      const columns = inferColumns(records);
      setParsedPreview({ rawRecords: records, columns });
    } catch (err: any) {
      setParseError(err.message || 'Failed to parse data.');
    }
  };

  const handlePreviewColumnOverride = (
    colKey: string,
    patch: Partial<Pick<ColumnMeta, 'type' | 'isCurrency' | 'isPercentage' | 'label'>>
  ) => {
    if (!parsedPreview) return;
    setParsedPreview({
      ...parsedPreview,
      columns: parsedPreview.columns.map((c) =>
        c.key === colKey ? { ...c, ...patch } : c
      ),
    });
  };

  const handleConfirmImport = () => {
    if (!cleanedPreview || cleanedPreview.records.length === 0) return;

    const numCol = cleanedPreview.columns.find((c) => c.type === 'number')?.key;
    const catCol = cleanedPreview.columns.find((c) => c.type === 'string' || c.type === 'date')?.key;

    const newDataset: Dataset = {
      id: `custom_${Date.now()}`,
      name: datasetName.trim() || 'Imported Table',
      category: 'Custom Data',
      description: `Imported table with ${cleanedPreview.records.length} rows and ${cleanedPreview.columns.length} columns.`,
      records: cleanedPreview.records,
      columns: cleanedPreview.columns,
      calculatedFields: [],
      defaultDateColumn: cleanedPreview.columns.find((c) => c.type === 'date')?.key,
      defaultMetricColumn: numCol,
      defaultDimensionColumn: catCol,
    };

    onApplyCustomDataset(newDataset);
    setParsedPreview(null);
    setPastedText('');
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const cleanName = file.name.replace(/\.[^/.]+$/, '');
    setDatasetName(cleanName);
    setParseError(null);

    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const buffer = event.target?.result as ArrayBuffer;
          const { sheetNames, sheets } = parseExcelWorkbook(buffer);
          const firstSheet = sheetNames[0];
          const records = firstSheet ? sheets[firstSheet] : [];
          if (!records || records.length === 0) {
            setParseError('The selected Excel workbook appears to be empty.');
            return;
          }
          const columns = inferColumns(records);
          setParsedPreview({
            rawRecords: records,
            columns,
            fileName: file.name,
            excelSheets: sheets,
            sheetNames,
            activeSheet: firstSheet,
          });
        } catch (err: any) {
          setParseError(err.message || 'Could not parse Excel workbook.');
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        if (content) {
          try {
            const records = lowerName.endsWith('.json')
              ? parseJSON(content)
              : parseCSV(content);
            if (records.length === 0) {
              setParseError('No rows found in uploaded file.');
              return;
            }
            const columns = inferColumns(records);
            setParsedPreview({
              rawRecords: records,
              columns,
              fileName: file.name,
            });
          } catch (err: any) {
            setParseError(err.message || 'Could not parse uploaded file.');
          }
        }
      };
      reader.readAsText(file);
    }
  };

  const handleSelectExcelSheet = (sheetName: string) => {
    if (!parsedPreview?.excelSheets) return;
    const records = parsedPreview.excelSheets[sheetName] || [];
    const columns = inferColumns(records);
    setParsedPreview({
      ...parsedPreview,
      rawRecords: records,
      columns,
      activeSheet: sheetName,
    });
  };

  const handleActiveColumnUpdate = (
    colKey: string,
    patch: Partial<Pick<ColumnMeta, 'type' | 'isCurrency' | 'isPercentage' | 'label'>>
  ) => {
    if (!activeDataset) return;
    const updatedColumns = activeDataset.columns.map((c) =>
      c.key === colKey ? { ...c, ...patch } : c
    );
    onUpdateActiveSchema(updatedColumns);
  };

  const handleAddCalculatedField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDataset || !formulaLabel.trim() || !formulaExpr.trim()) return;
    if (!formulaValidation?.valid) return;

    const baseKey = formulaLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const key = activeDataset.columns.some((c) => c.key === baseKey)
      ? `${baseKey}_${Date.now().toString().slice(-3)}`
      : baseKey || `calc_${Date.now()}`;

    const newField: CalculatedField = {
      id: `calc_${Date.now()}`,
      key,
      label: formulaLabel.trim(),
      formula: formulaExpr.trim(),
      isCurrency: formulaFormat === 'currency',
      isPercentage: formulaFormat === 'percentage',
    };

    const existing = activeDataset.calculatedFields || [];
    onUpdateCalculatedFields([...existing, newField]);

    setFormulaLabel('');
    setFormulaExpr('');
    setFormulaFormat('plain');
  };

  const handleRemoveCalculatedField = (fieldId: string) => {
    if (!activeDataset) return;
    const existing = activeDataset.calculatedFields || [];
    onUpdateCalculatedFields(existing.filter((f) => f.id !== fieldId));
  };

  const handleInsertColumnToken = (colKey: string) => {
    const token = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(colKey) ? colKey : `[${colKey}]`;
    setFormulaExpr((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleCellChange = (rowIndex: number, columnKey: string, newValue: string) => {
    if (!activeDataset) return;
    const updated = [...activeDataset.records];
    const col = activeDataset.columns.find((c) => c.key === columnKey);

    if (col?.type === 'number') {
      const num = Number(newValue);
      updated[rowIndex] = {
        ...updated[rowIndex],
        [columnKey]: newValue === '' ? null : !isNaN(num) ? num : newValue,
      };
    } else {
      updated[rowIndex] = {
        ...updated[rowIndex],
        [columnKey]: newValue,
      };
    }

    onUpdateActiveRecords(updated);
  };

  const handleAddNewRow = () => {
    if (!activeDataset) return;
    const newRow: DataRecord = {};
    activeDataset.columns
      .filter((c) => !c.isCalculated)
      .forEach((col) => {
        if (col.type === 'number') newRow[col.key] = 0;
        else if (col.type === 'date') newRow[col.key] = new Date().toISOString().split('T')[0];
        else if (col.type === 'boolean') newRow[col.key] = false;
        else newRow[col.key] = '';
      });

    onUpdateActiveRecords([newRow, ...activeDataset.records]);
    setEditingRowIdx(0);
  };

  const handleDeleteRow = (rowIndex: number) => {
    if (!activeDataset) return;
    onUpdateActiveRecords(activeDataset.records.filter((_, idx) => idx !== rowIndex));
  };

  const filteredRecordsForTable = (activeDataset?.records || [])
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      if (!tableSearch.trim()) return true;
      const q = tableSearch.toLowerCase().trim();
      return Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q));
    });

  const calculatedFields = activeDataset?.calculatedFields || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-5xl max-h-[90vh] bg-white border border-[#D2D0CE] rounded-md shadow-2xl flex flex-col z-10 overflow-hidden text-[#252423]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <div>
            <h2 className="text-sm font-semibold text-[#252423] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#E05E10]" />
              Get Data & Transform Studio
            </h2>
            <p className="text-[11px] text-[#605E5C] mt-0.5 font-mono tabular-nums">
              {activeDataset ? (
                <>
                  Active table:{' '}
                  <span className="text-[#252423] font-sans font-semibold">
                    {activeDataset.name}
                  </span>{' '}
                  · {activeDataset.records.length} rows · {activeDataset.columns.length} columns
                  {calculatedFields.length > 0 ? ` (${calculatedFields.length} calculated)` : ''}
                </>
              ) : (
                'No dataset loaded yet · Upload a file or paste tabular data to begin'
              )}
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

        {/* Tab Strip */}
        <div className="flex items-center gap-1 px-5 pt-2 border-b border-[#E1DFDD] bg-[#F3F2F1] text-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'upload'
                ? 'border-[#E05E10] text-[#252423] bg-white'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Excel / CSV / JSON
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('paste')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'paste'
                ? 'border-[#E05E10] text-[#252423] bg-white'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Paste Data (CSV / TSV / JSON)
          </button>

          <button
            type="button"
            disabled={!activeDataset}
            onClick={() => setActiveTab('schema')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
              activeTab === 'schema'
                ? 'border-[#E05E10] text-[#252423] bg-white'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Schema & Formulas
            {calculatedFields.length > 0 && (
              <span className="font-mono text-[10px] text-[#1D4ED8]">
                ({calculatedFields.length})
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={!activeDataset}
            onClick={() => setActiveTab('table')}
            className={`flex items-center gap-2 px-3 py-2 border-b-2 font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
              activeTab === 'table'
                ? 'border-[#E05E10] text-[#252423] bg-white'
                : 'border-transparent text-[#605E5C] hover:text-[#252423]'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            Live Table{activeDataset ? ` (${activeDataset.records.length})` : ''}
          </button>
        </div>

        {/* Tab 1: Upload File */}
        {activeTab === 'upload' && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {!cleanedPreview || !parsedPreview ? (
              <div className="w-full border-2 border-dashed border-[#D2D0CE] hover:border-[#E05E10] rounded-md p-10 flex flex-col items-center text-center transition-colors bg-[#FAF9F8] my-2">
                <FileSpreadsheet className="w-11 h-11 text-[#E05E10] mb-3" />
                <h3 className="text-sm font-semibold text-[#252423] mb-1">
                  Import Excel, CSV, TSV, or JSON File
                </h3>
                <p className="text-xs text-[#605E5C] mb-5 max-w-md">
                  Load Excel workbooks (.xlsx, .xls) with multi-sheet selection, comma or semicolon CSV files, tab-separated files, or structured JSON arrays.
                </p>

                <label className="px-4 py-2 bg-[#E05E10] hover:bg-[#C24D0A] text-white font-semibold text-xs rounded-sm cursor-pointer transition-colors">
                  <span>Browse File from Computer</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.tsv,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <span className="text-[11px] text-[#605E5C] mt-4 font-mono">
                  .xlsx · .xls · .csv · .tsv · .json
                </span>

                {parseError && (
                  <div className="mt-4 flex items-center gap-2 p-3 bg-[#FDE7E9] border border-[#A4262C]/30 rounded-sm text-xs text-[#A4262C]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{parseError}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF9F8] p-3 rounded-sm border border-[#E1DFDD]">
                  <div className="flex items-center gap-2.5 text-xs text-[#3B3A39]">
                    <FileSpreadsheet className="w-4 h-4 text-[#107C10] shrink-0" />
                    <div>
                      <span className="text-[#605E5C]">File: </span>
                      <strong className="text-[#252423]">
                        {parsedPreview.fileName || datasetName}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={datasetName}
                      onChange={(e) => setDatasetName(e.target.value)}
                      aria-label="Table name"
                      className="bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                    />
                    <label className="text-xs text-[#0078D4] hover:underline cursor-pointer font-medium whitespace-nowrap">
                      Choose another file
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv,.tsv,.json"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {parsedPreview.sheetNames && parsedPreview.sheetNames.length > 1 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#605E5C] font-medium">Workbook Sheet:</span>
                    <div className="flex items-center gap-1 p-0.5 bg-[#F3F2F1] border border-[#E1DFDD] rounded-sm overflow-x-auto">
                      {parsedPreview.sheetNames.map((sheet) => (
                        <button
                          key={sheet}
                          type="button"
                          onClick={() => handleSelectExcelSheet(sheet)}
                          className={`px-3 py-1 rounded-xs text-xs font-medium transition-colors whitespace-nowrap ${
                            parsedPreview.activeSheet === sheet
                              ? 'bg-white text-[#252423] shadow-2xs font-semibold'
                              : 'text-[#605E5C] hover:text-[#252423]'
                          }`}
                        >
                          {sheet}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <DataPreviewPane
                  records={cleanedPreview.records}
                  columns={cleanedPreview.columns}
                  duplicatesRemoved={cleanedPreview.duplicatesRemoved}
                  emptyCellsFilled={cleanedPreview.emptyCellsFilled}
                  cleaningOptions={cleaningOptions}
                  onCleaningChange={setCleaningOptions}
                  onColumnOverride={handlePreviewColumnOverride}
                  onConfirmImport={handleConfirmImport}
                  onClear={() => {
                    setParsedPreview(null);
                    setPastedText('');
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Paste CSV / TSV / JSON */}
        {activeTab === 'paste' && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <label className="block text-xs font-medium text-[#252423]">
                  Table Name
                </label>
                <input
                  type="text"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  className="mt-1 w-64 bg-white border border-[#D2D0CE] rounded-sm px-3 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3B3A39] mb-1">
                Paste CSV, semicolon-CSV, tab-separated (copied from Excel/Sheets), or JSON array:
              </label>
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                rows={6}
                placeholder={`date,category,region,revenue,quantity\n2026-01-01,Hardware,East,12500,50\n...`}
                className="w-full bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] rounded-sm p-3 text-xs font-mono text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
              />
            </div>

            {parseError && (
              <div className="flex items-center gap-2 p-3 bg-[#FDE7E9] border border-[#A4262C]/30 rounded-sm text-xs text-[#A4262C]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {cleanedPreview && parsedPreview && (
              <DataPreviewPane
                records={cleanedPreview.records}
                columns={cleanedPreview.columns}
                duplicatesRemoved={cleanedPreview.duplicatesRemoved}
                emptyCellsFilled={cleanedPreview.emptyCellsFilled}
                cleaningOptions={cleaningOptions}
                onCleaningChange={setCleaningOptions}
                onColumnOverride={handlePreviewColumnOverride}
                onConfirmImport={handleConfirmImport}
                onClear={() => {
                  setPastedText('');
                  setParsedPreview(null);
                }}
              />
            )}

            {!cleanedPreview && (
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={handlePreviewPasted}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm transition-colors flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Parse & Preview First 5 Rows</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Schema Overrides & Calculated Formulas */}
        {activeTab === 'schema' && activeDataset && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {/* Formula Builder */}
            <div className="space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#252423] flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#8764B8]" />
                  Calculated Columns & Measures
                </h3>
                <p className="text-[11px] text-[#605E5C] mt-0.5">
                  Define custom arithmetic expressions (+, -, *, /, parentheses, abs, round, min, max). Evaluated across all rows immediately.
                </p>
              </div>

              {calculatedFields.length > 0 && (
                <div className="border border-[#E1DFDD] rounded-sm divide-y divide-[#EDEBE9] bg-[#FAF9F8]">
                  {calculatedFields.map((field) => {
                    const colStats = activeDataset.columns.find((c) => c.key === field.key);
                    return (
                      <div
                        key={field.id}
                        className="flex items-center justify-between px-3.5 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#252423]">{field.label}</span>
                            <span className="text-[#8A8886] font-mono">=</span>
                            <code className="text-[#8764B8] font-mono truncate">
                              {field.formula}
                            </code>
                          </div>
                          {colStats && (
                            <div className="text-[11px] text-[#605E5C] font-mono tabular-nums mt-0.5">
                              Range:{' '}
                              {formatMetric(colStats.min, {
                                isCurrency: colStats.isCurrency,
                                isPercentage: colStats.isPercentage,
                              })}{' '}
                              to{' '}
                              {formatMetric(colStats.max, {
                                isCurrency: colStats.isCurrency,
                                isPercentage: colStats.isPercentage,
                              })}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCalculatedField(field.id)}
                          className="p-1 text-[#605E5C] hover:text-[#A4262C] transition-colors"
                          title="Delete calculated column"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <form
                onSubmit={handleAddCalculatedField}
                className="bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                      New Measure Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formulaLabel}
                      onChange={(e) => setFormulaLabel(e.target.value)}
                      placeholder="e.g. Profit Margin %"
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                      Unit Format
                    </label>
                    <select
                      value={formulaFormat}
                      onChange={(e) =>
                        setFormulaFormat(e.target.value as 'plain' | 'currency' | 'percentage')
                      }
                      className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                    >
                      <option value="plain">Standard Number</option>
                      <option value="currency">Currency ($)</option>
                      <option value="percentage">Percentage (%)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#3B3A39] mb-1">
                    Formula Expression
                  </label>
                  <input
                    type="text"
                    required
                    value={formulaExpr}
                    onChange={(e) => setFormulaExpr(e.target.value)}
                    placeholder="e.g. (profit / sales) * 100"
                    className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs font-mono text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#605E5C] mr-1">Insert field:</span>
                  {activeDataset.columns
                    .filter((c) => c.type === 'number')
                    .map((col) => (
                      <button
                        type="button"
                        key={col.key}
                        onClick={() => handleInsertColumnToken(col.key)}
                        className="px-2 py-0.5 text-[11px] font-mono bg-white hover:bg-[#F3F2F1] border border-[#D2D0CE] text-[#252423] rounded-xs"
                      >
                        {col.key}
                      </button>
                    ))}
                </div>

                {formulaSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-[#605E5C] mr-1">Templates:</span>
                    {formulaSuggestions.map((s, i) => (
                      <button
                        type="button"
                        key={i}
                        onClick={() => {
                          setFormulaLabel(s.label);
                          setFormulaExpr(s.formula);
                          setFormulaFormat(
                            s.isCurrency ? 'currency' : s.isPercentage ? 'percentage' : 'plain'
                          );
                        }}
                        className="px-2 py-0.5 text-[11px] bg-[#FFF3EB] hover:bg-[#E05E10]/20 border border-[#E05E10]/40 text-[#252423] rounded-xs"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}

                {formulaValidation && (
                  <div
                    className={`p-2.5 rounded-sm border text-xs ${
                      formulaValidation.valid
                        ? 'bg-[#DFF6DD]/60 border-[#107C10]/30 text-[#107C10]'
                        : 'bg-[#FDE7E9] border-[#A4262C]/30 text-[#A4262C]'
                    }`}
                  >
                    {formulaValidation.valid ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Check className="w-3.5 h-3.5" />
                          Formula valid
                        </span>
                        <div className="flex items-center gap-3 font-mono tabular-nums text-[11px] text-[#252423]">
                          <span className="text-[#605E5C]">Preview:</span>
                          {activeDataset.records.slice(0, 3).map((rec, idx) => {
                            const sampleVal = evaluateFormula(
                              formulaExpr,
                              rec,
                              activeDataset.columns
                            );
                            return (
                              <span key={idx}>
                                R{idx + 1}:{' '}
                                <strong>
                                  {formatMetric(sampleVal, {
                                    isCurrency: formulaFormat === 'currency',
                                    isPercentage: formulaFormat === 'percentage',
                                  })}
                                </strong>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{formulaValidation.error}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!formulaValidation?.valid || !formulaLabel.trim()}
                    className="px-4 py-1.5 bg-[#E05E10] hover:bg-[#C24D0A] disabled:opacity-40 text-white text-xs font-semibold rounded-sm transition-colors flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Calculated Column
                  </button>
                </div>
              </form>
            </div>

            {/* Column Type Overrides */}
            <div className="space-y-3 pt-4 border-t border-[#E1DFDD]">
              <div>
                <h3 className="text-xs font-semibold text-[#252423] flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-[#0078D4]" />
                  Column Schema & Data Types
                </h3>
                <p className="text-[11px] text-[#605E5C] mt-0.5">
                  Override auto-detected types (such as numeric ZIP codes or IDs to Text) and adjust unit formatting.
                </p>
              </div>

              <div className="border border-[#E1DFDD] rounded-sm overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F3F2F1] text-[#3B3A39] border-b border-[#E1DFDD]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Column Key</th>
                      <th className="py-2 px-3 font-semibold">Display Label</th>
                      <th className="py-2 px-3 font-semibold">Data Type</th>
                      <th className="py-2 px-3 font-semibold">Unit Format</th>
                      <th className="py-2 px-3 font-semibold text-right">Bounds / Distinct</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDEBE9] bg-white">
                    {activeDataset.columns.map((col) => {
                      const currentFmt = col.isCurrency
                        ? 'currency'
                        : col.isPercentage
                        ? 'percentage'
                        : 'plain';

                      return (
                        <tr key={col.key} className="hover:bg-[#FAF9F8]">
                          <td className="py-2 px-3 font-mono text-[#3B3A39]">
                            {col.key}
                            {col.isCalculated && (
                              <span className="ml-1.5 text-[10px] text-[#8764B8]">fx</span>
                            )}
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={col.label}
                              onChange={(e) =>
                                handleActiveColumnUpdate(col.key, { label: e.target.value })
                              }
                              className="w-40 bg-[#FAF9F8] focus:bg-white border border-[#D2D0CE] focus:border-[#0078D4] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <select
                              disabled={col.isCalculated}
                              value={col.type}
                              onChange={(e) =>
                                handleActiveColumnUpdate(col.key, {
                                  type: e.target.value as ColumnType,
                                  isCurrency: e.target.value === 'number' ? col.isCurrency : false,
                                  isPercentage:
                                    e.target.value === 'number' ? col.isPercentage : false,
                                })
                              }
                              className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4] disabled:opacity-50"
                            >
                              <option value="string">Category / Text</option>
                              <option value="number">Number</option>
                              <option value="date">Date / Time</option>
                              <option value="boolean">Boolean</option>
                            </select>
                          </td>
                          <td className="py-1.5 px-3">
                            {col.type === 'number' ? (
                              <select
                                value={currentFmt}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  handleActiveColumnUpdate(col.key, {
                                    isCurrency: v === 'currency',
                                    isPercentage: v === 'percentage',
                                  });
                                }}
                                className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-xs px-2 py-1 text-xs text-[#252423] focus:outline-hidden focus:border-[#0078D4]"
                              >
                                <option value="plain">Plain Number</option>
                                <option value="currency">Currency ($)</option>
                                <option value="percentage">Percentage (%)</option>
                              </select>
                            ) : (
                              <span className="text-[#8A8886]">—</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[11px] text-[#605E5C]">
                            {col.type === 'number' && col.min !== undefined
                              ? `${formatMetric(col.min, {
                                  isCurrency: col.isCurrency,
                                  isPercentage: col.isPercentage,
                                  compact: true,
                                })} – ${formatMetric(col.max, {
                                  isCurrency: col.isCurrency,
                                  isPercentage: col.isPercentage,
                                  compact: true,
                                })}`
                              : `${col.uniqueValues?.length || 0} unique`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Live Spreadsheet Editor */}
        {activeTab === 'table' && activeDataset && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-2.5 border-b border-[#E1DFDD] bg-[#FAF9F8]">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  placeholder="Filter rows..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="w-56 bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#0078D4]"
                />
                <span className="text-[11px] text-[#605E5C] font-mono tabular-nums">
                  Showing {filteredRecordsForTable.length} of {activeDataset.records.length}
                </span>
              </div>

              <button
                type="button"
                onClick={handleAddNewRow}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm transition-colors flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#F3F2F1] text-[#3B3A39] font-semibold z-10 border-b border-[#D2D0CE]">
                  <tr>
                    <th className="py-2 px-3 w-12 text-center text-[#605E5C] border-r border-[#E1DFDD]">
                      #
                    </th>
                    {activeDataset.columns.map((col) => (
                      <th
                        key={col.key}
                        className="py-2 px-3 whitespace-nowrap border-r border-[#E1DFDD]"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{col.label}</span>
                          <span className="text-[10px] text-[#605E5C] font-mono font-normal">
                            ({col.isCalculated ? 'fx' : col.type})
                          </span>
                        </div>
                      </th>
                    ))}
                    <th className="py-2 px-3 w-12 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDEBE9] font-mono tabular-nums text-[#252423]">
                  {filteredRecordsForTable.map(({ row, idx }) => {
                    const isEditing = editingRowIdx === idx;
                    return (
                      <tr
                        key={idx}
                        className={`hover:bg-[#FAF9F8] ${isEditing ? 'bg-[#FFF3EB]/60' : ''}`}
                      >
                        <td className="py-1.5 px-3 text-center text-[#8A8886] text-[11px] border-r border-[#EDEBE9] bg-[#FAF9F8]">
                          {idx + 1}
                        </td>
                        {activeDataset.columns.map((col) => {
                          const val = row[col.key];
                          return (
                            <td
                              key={col.key}
                              className="p-0 border-r border-[#EDEBE9] whitespace-nowrap"
                            >
                              {col.isCalculated ? (
                                <span className="px-2.5 py-1.5 text-xs text-[#8764B8] block bg-[#FAF9F8]/60">
                                  {formatMetric(typeof val === 'number' ? val : Number(val), {
                                    isCurrency: col.isCurrency,
                                    isPercentage: col.isPercentage,
                                  })}
                                </span>
                              ) : (
                                <input
                                  type={col.type === 'number' ? 'number' : 'text'}
                                  value={val !== undefined && val !== null ? String(val) : ''}
                                  onChange={(e) => handleCellChange(idx, col.key, e.target.value)}
                                  onFocus={() => setEditingRowIdx(idx)}
                                  className="w-full bg-transparent hover:bg-[#F3F2F1] focus:bg-white focus:ring-1 focus:ring-inset focus:ring-[#0078D4] px-2.5 py-1.5 text-xs text-[#252423] focus:outline-hidden"
                                />
                              )}
                            </td>
                          );
                        })}
                        <td className="py-1 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(idx)}
                            title="Delete row"
                            className="p-1 text-[#8A8886] hover:text-[#A4262C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-[#E1DFDD] bg-[#FAF9F8] text-xs">
          <span className="text-[11px] text-[#605E5C]">
            Changes synchronize directly with your Report, Table, and Model views.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-[#252423] bg-white hover:bg-[#F3F2F1] rounded-sm transition-colors border border-[#D2D0CE]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

interface DataPreviewPaneProps {
  records: DataRecord[];
  columns: ColumnMeta[];
  duplicatesRemoved: number;
  emptyCellsFilled: number;
  cleaningOptions: DataCleaningOptions;
  onCleaningChange: (next: DataCleaningOptions) => void;
  onColumnOverride: (
    colKey: string,
    patch: Partial<Pick<ColumnMeta, 'type' | 'isCurrency' | 'isPercentage'>>
  ) => void;
  onConfirmImport: () => void;
  onClear: () => void;
}

const DataPreviewPane: React.FC<DataPreviewPaneProps> = ({
  records,
  columns,
  duplicatesRemoved,
  emptyCellsFilled,
  cleaningOptions,
  onCleaningChange,
  onColumnOverride,
  onConfirmImport,
  onClear,
}) => {
  const first5Rows = records.slice(0, 5);
  const numColsCount = columns.filter((c) => c.type === 'number').length;
  const dateColsCount = columns.filter((c) => c.type === 'date').length;
  const catColsCount = columns.filter((c) => c.type === 'string' || c.type === 'boolean').length;

  return (
    <div className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm p-4 space-y-3.5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E1DFDD]">
        <div>
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#E05E10]" />
            <h4 className="text-xs font-semibold text-[#252423]">
              Data Preview & Schema Mapping (First 5 Rows)
            </h4>
            <span className="text-[11px] text-[#107C10] font-mono">
              · Ready ({records.length} rows)
            </span>
          </div>
          <p className="text-[11px] text-[#605E5C] mt-0.5">
            Verify columns and adjust any data type or unit format before loading into your workspace.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClear}
            className="px-3 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onConfirmImport}
            className="px-4 py-1.5 bg-[#E05E10] hover:bg-[#C24D0A] text-white font-semibold text-xs rounded-sm transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Load ({records.length} Rows)</span>
          </button>
        </div>
      </div>

      {/* Data Cleaning Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-[#3B3A39]">
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
            <input
              type="checkbox"
              checked={cleaningOptions.trimWhitespace}
              onChange={(e) =>
                onCleaningChange({ ...cleaningOptions, trimWhitespace: e.target.checked })
              }
              className="rounded-xs border-[#8A8886] text-[#0078D4] focus:ring-0"
            />
            <span>Trim whitespace</span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
            <input
              type="checkbox"
              checked={cleaningOptions.removeDuplicates}
              onChange={(e) =>
                onCleaningChange({ ...cleaningOptions, removeDuplicates: e.target.checked })
              }
              className="rounded-xs border-[#8A8886] text-[#0078D4] focus:ring-0"
            />
            <span>
              Deduplicate rows
              {duplicatesRemoved > 0 && (
                <span className="ml-1 text-[#E05E10] font-mono">(-{duplicatesRemoved})</span>
              )}
            </span>
          </label>

          <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
            <input
              type="checkbox"
              checked={cleaningOptions.fillEmptyNumbersWithZero}
              onChange={(e) =>
                onCleaningChange({
                  ...cleaningOptions,
                  fillEmptyNumbersWithZero: e.target.checked,
                })
              }
              className="rounded-xs border-[#8A8886] text-[#0078D4] focus:ring-0"
            />
            <span>
              Fill empty numbers with 0
              {emptyCellsFilled > 0 && (
                <span className="ml-1 text-[#0078D4] font-mono">({emptyCellsFilled})</span>
              )}
            </span>
          </label>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-[#605E5C]">
          <span>{numColsCount} numeric</span>
          <span>·</span>
          <span>{dateColsCount} date</span>
          <span>·</span>
          <span>{catColsCount} text</span>
        </div>
      </div>

      {/* 5-Row Preview Table */}
      <div className="border border-[#D2D0CE] rounded-sm overflow-x-auto bg-white">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="bg-[#F3F2F1] text-[#252423] font-medium border-b border-[#D2D0CE]">
            <tr>
              <th className="py-2 px-3 w-10 text-center text-[#605E5C] font-mono text-[11px] align-top border-r border-[#E1DFDD]">
                #
              </th>
              {columns.map((col) => {
                const fmt = col.isCurrency ? '$' : col.isPercentage ? '%' : 'plain';
                return (
                  <th
                    key={col.key}
                    className="py-2 px-3 whitespace-nowrap align-top border-r border-[#E1DFDD] last:border-r-0"
                  >
                    <div className="space-y-1.5">
                      <div className="font-semibold text-[#252423]">{col.label}</div>
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`Type for ${col.label}`}
                          value={col.type}
                          onChange={(e) => {
                            const nextType = e.target.value as ColumnType;
                            onColumnOverride(col.key, {
                              type: nextType,
                              isCurrency: nextType === 'number' ? col.isCurrency : false,
                              isPercentage: nextType === 'number' ? col.isPercentage : false,
                            });
                          }}
                          className="bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-0.5 text-[10px] font-mono text-[#0078D4] focus:outline-hidden focus:border-[#0078D4]"
                        >
                          <option value="string">text</option>
                          <option value="number">number</option>
                          <option value="date">date</option>
                          <option value="boolean">bool</option>
                        </select>

                        {col.type === 'number' && (
                          <select
                            aria-label={`Unit for ${col.label}`}
                            value={fmt}
                            onChange={(e) => {
                              const v = e.target.value;
                              onColumnOverride(col.key, {
                                isCurrency: v === '$',
                                isPercentage: v === '%',
                              });
                            }}
                            className="bg-white border border-[#D2D0CE] rounded-xs px-1 py-0.5 text-[10px] font-mono text-[#3B3A39] focus:outline-hidden focus:border-[#0078D4]"
                          >
                            <option value="plain">#</option>
                            <option value="$">$</option>
                            <option value="%">%</option>
                          </select>
                        )}
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDEBE9] font-mono tabular-nums text-[#252423]">
            {first5Rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-[#FAF9F8]">
                <td className="py-1.5 px-3 text-center text-[#8A8886] text-[11px] bg-[#FAF9F8] border-r border-[#EDEBE9]">
                  {idx + 1}
                </td>
                {columns.map((col) => {
                  const val = row[col.key];
                  const isNum = col.type === 'number';
                  const display =
                    val === undefined || val === null || val === ''
                      ? '—'
                      : isNum && typeof val === 'number'
                      ? formatMetric(val, {
                          isCurrency: col.isCurrency,
                          isPercentage: col.isPercentage,
                        })
                      : String(val);

                  return (
                    <td
                      key={col.key}
                      className={`py-1.5 px-3 whitespace-nowrap border-r border-[#EDEBE9] last:border-r-0 ${
                        isNum ? 'text-right font-semibold text-[#252423]' : 'text-[#3B3A39]'
                      }`}
                    >
                      {display}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between text-[11px] text-[#605E5C] font-mono">
        <span>
          Showing rows 1–{first5Rows.length} of {records.length} detected records.
        </span>
        <button
          type="button"
          onClick={onConfirmImport}
          className="text-[#E05E10] hover:underline font-sans font-semibold flex items-center gap-1"
        >
          <span>Load into Report</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
