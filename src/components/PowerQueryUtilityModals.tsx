import React, { useState, useEffect } from 'react';
import {
  ColumnMeta,
  DataRecord,
  QueryParameter,
  QueryStep,
} from '../types/dashboard';
import { formatStepFormula } from '../utils/powerQueryEngine';
import {
  X,
  Check,
  Plus,
  Trash2,
  Copy,
  FileCode2,
  Sliders,
  Columns,
  Table as TableIcon,
  Settings2,
} from 'lucide-react';

export type PQUtilityDialogState =
  | { kind: 'enter_data' }
  | { kind: 'manage_parameters' }
  | { kind: 'properties' }
  | { kind: 'advanced_editor' }
  | { kind: 'choose_columns' };

interface PowerQueryUtilityModalsProps {
  dialog: PQUtilityDialogState | null;
  queryName: string;
  queryDescription: string;
  parameters: QueryParameter[];
  steps: QueryStep[];
  columns: ColumnMeta[];
  onApplyEnterData: (tableName: string, records: DataRecord[]) => void;
  onSaveParameters: (params: QueryParameter[]) => void;
  onSaveProperties: (name: string, description: string) => void;
  onChooseColumns: (selectedCols: string[]) => void;
  onClose: () => void;
}

function buildFullMScript(
  queryName: string,
  steps: QueryStep[],
  parameters: QueryParameter[]
): string {
  const lines: string[] = [];
  if (parameters.length > 0) {
    lines.push('// Query Parameters');
    parameters.forEach((p) => {
      const val =
        p.type === 'text'
          ? `"${p.currentValue.replace(/"/g, '""')}"`
          : p.currentValue || 'null';
      lines.push(`// ${p.name} (${p.type}) = ${val}`);
    });
    lines.push('');
  }
  lines.push('let');
  lines.push(`    Source = Table.FromRecords(#"${queryName.replace(/"/g, '""')}_Source")`);
  let prevIdent = 'Source';
  const activeSteps = steps.filter((s) => !s.disabled);

  activeSteps.forEach((step, idx) => {
    const stepIdent = `#"${step.label.replace(/"/g, '')}_${idx + 1}"`;
    const expr = formatStepFormula(step)
      .replace(/^=\s*/, '')
      .replace(/\bPreviousStep\b/g, prevIdent);
    lines[lines.length - 1] += ',';
    lines.push(`    ${stepIdent} = ${expr}`);
    prevIdent = stepIdent;
  });

  lines.push('in');
  lines.push(`    ${prevIdent}`);
  return lines.join('\n');
}

export const PowerQueryUtilityModals: React.FC<PowerQueryUtilityModalsProps> = ({
  dialog,
  queryName,
  queryDescription,
  parameters,
  steps,
  columns,
  onApplyEnterData,
  onSaveParameters,
  onSaveProperties,
  onChooseColumns,
  onClose,
}) => {
  // Properties state
  const [nameDraft, setNameDraft] = useState(queryName);
  const [descDraft, setDescDraft] = useState(queryDescription);

  // Parameters state
  const [paramDrafts, setParamDrafts] = useState<QueryParameter[]>(parameters);
  const [newParamName, setNewParamName] = useState('');
  const [newParamType, setNewParamType] = useState<'text' | 'number' | 'date'>('number');
  const [newParamVal, setNewParamVal] = useState('');
  const [newParamDesc, setNewParamDesc] = useState('');

  // Choose columns state
  const [checkedCols, setCheckedCols] = useState<string[]>([]);
  const [colSearch, setColSearch] = useState('');

  // Enter Data mini-grid state
  const [enterTableName, setEnterTableName] = useState('Table 1');
  const [enterHeaders, setEnterHeaders] = useState<string[]>(['Category', 'Region', 'Amount']);
  const [enterRows, setEnterRows] = useState<string[][]>([
    ['Product A', 'North', '12500'],
    ['Product B', 'South', '18400'],
    ['Product C', 'West', '9800'],
  ]);

  // Advanced Editor copy state
  const [copiedM, setCopiedM] = useState(false);

  useEffect(() => {
    if (!dialog) return;
    if (dialog.kind === 'properties') {
      setNameDraft(queryName);
      setDescDraft(queryDescription);
    } else if (dialog.kind === 'manage_parameters') {
      setParamDrafts(parameters);
      setNewParamName('');
      setNewParamType('number');
      setNewParamVal('');
      setNewParamDesc('');
    } else if (dialog.kind === 'choose_columns') {
      setCheckedCols(columns.map((c) => c.key));
      setColSearch('');
    } else if (dialog.kind === 'advanced_editor') {
      setCopiedM(false);
    } else if (dialog.kind === 'enter_data') {
      setEnterTableName(queryName || 'Manual Table');
    }
  }, [dialog, queryName, queryDescription, parameters, columns]);

  if (!dialog) return null;

  const fullMScript =
    dialog.kind === 'advanced_editor'
      ? buildFullMScript(queryName, steps, parameters)
      : '';

  const handleAddParam = () => {
    const clean = newParamName.trim();
    if (!clean) return;
    setParamDrafts((prev) => [
      ...prev,
      {
        id: `param_${Date.now()}`,
        name: clean,
        type: newParamType,
        currentValue: newParamVal.trim(),
        description: newParamDesc.trim() || undefined,
      },
    ]);
    setNewParamName('');
    setNewParamVal('');
    setNewParamDesc('');
  };

  const handleSubmitEnterData = () => {
    const validHeaders = enterHeaders.map((h, i) => h.trim() || `Column${i + 1}`);
    const records: DataRecord[] = enterRows
      .filter((row) => row.some((cell) => cell.trim() !== ''))
      .map((row) => {
        const rec: DataRecord = {};
        validHeaders.forEach((h, i) => {
          const raw = (row[i] ?? '').trim();
          const asNum = Number(raw);
          rec[h] = raw !== '' && !isNaN(asNum) ? asNum : raw;
        });
        return rec;
      });
    if (records.length === 0) return;
    onApplyEnterData(enterTableName.trim() || 'Manual Table', records);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-2xl max-h-[86vh] bg-white border border-[#D2D0CE] rounded-md shadow-2xl flex flex-col z-10 overflow-hidden text-[#252423]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E1DFDD] bg-[#FAF9F8]">
          <div className="flex items-center gap-2">
            {dialog.kind === 'enter_data' && <TableIcon className="w-4 h-4 text-[#E05E10]" />}
            {dialog.kind === 'manage_parameters' && <Sliders className="w-4 h-4 text-[#1D4ED8]" />}
            {dialog.kind === 'properties' && <Settings2 className="w-4 h-4 text-[#E05E10]" />}
            {dialog.kind === 'advanced_editor' && <FileCode2 className="w-4 h-4 text-[#1D4ED8]" />}
            {dialog.kind === 'choose_columns' && <Columns className="w-4 h-4 text-[#107C10]" />}
            <h3 className="text-sm font-semibold">
              {dialog.kind === 'enter_data' && 'Create Table (Enter Data)'}
              {dialog.kind === 'manage_parameters' && 'Manage Parameters'}
              {dialog.kind === 'properties' && 'Query Properties'}
              {dialog.kind === 'advanced_editor' && 'Advanced Editor — Power Query M Script'}
              {dialog.kind === 'choose_columns' && 'Choose Columns'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-[#EDEBE9] text-[#605E5C]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {/* 1. PROPERTIES */}
          {dialog.kind === 'properties' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Query Name
                </label>
                <input
                  type="text"
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs focus:outline-hidden focus:border-[#E05E10]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Describe the data source, refresh cadence, or business rules..."
                  className="w-full bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs focus:outline-hidden focus:border-[#E05E10]"
                />
              </div>
            </>
          )}

          {/* 2. ADVANCED EDITOR */}
          {dialog.kind === 'advanced_editor' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#605E5C]">
                  Auto-generated Power Query M formula script for <strong>{queryName}</strong> ({steps.filter((s) => !s.disabled).length} active steps)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fullMScript);
                    setCopiedM(true);
                    setTimeout(() => setCopiedM(false), 2000);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-sm border border-[#D2D0CE] bg-[#FAF9F8] hover:bg-[#F3F2F1] text-[11px] font-medium"
                >
                  {copiedM ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#107C10]" />
                      <span className="text-[#107C10]">Copied M Script</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Copy M Script</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="w-full bg-[#1E1E1E] text-[#D4D4D4] font-mono text-[11px] leading-relaxed p-3.5 rounded-sm overflow-x-auto max-h-[360px] whitespace-pre">
                {fullMScript}
              </pre>
              <p className="text-[11px] text-[#605E5C]">
                This M expression is also embedded when you export your report as a Power BI Template (.pbit) or Project (.pbip.zip).
              </p>
            </>
          )}

          {/* 3. CHOOSE COLUMNS */}
          {dialog.kind === 'choose_columns' && (
            <>
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={colSearch}
                  onChange={(e) => setColSearch(e.target.value)}
                  placeholder="Search columns..."
                  className="flex-1 bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1.5 text-xs focus:outline-hidden focus:border-[#E05E10]"
                />
                <button
                  type="button"
                  onClick={() => setCheckedCols(columns.map((c) => c.key))}
                  className="px-2 py-1 text-[11px] text-[#1D4ED8] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedCols([])}
                  className="px-2 py-1 text-[11px] text-[#605E5C] hover:underline"
                >
                  Clear All
                </button>
              </div>

              <div className="border border-[#E1DFDD] rounded-sm divide-y divide-[#EDEBE9] max-h-72 overflow-y-auto">
                {columns
                  .filter(
                    (c) =>
                      !colSearch.trim() ||
                      c.label.toLowerCase().includes(colSearch.toLowerCase()) ||
                      c.key.toLowerCase().includes(colSearch.toLowerCase())
                  )
                  .map((col) => {
                    const checked = checkedCols.includes(col.key);
                    return (
                      <label
                        key={col.key}
                        className="flex items-center justify-between px-3 py-2 hover:bg-[#FAF9F8] cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCheckedCols((prev) =>
                                prev.includes(col.key)
                                  ? prev.filter((k) => k !== col.key)
                                  : [...prev, col.key]
                              )
                            }
                            className="accent-[#E05E10]"
                          />
                          <span className="font-medium text-[#252423]">{col.label}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[#605E5C]">{col.type}</span>
                      </label>
                    );
                  })}
              </div>

              <div className="text-[11px] text-[#605E5C]">
                {checkedCols.length} of {columns.length} columns selected to keep.
              </div>
            </>
          )}

          {/* 4. MANAGE PARAMETERS */}
          {dialog.kind === 'manage_parameters' && (
            <>
              <p className="text-[11px] text-[#605E5C]">
                Define reusable named query parameters (e.g. target thresholds, tax rates, or filter constants) stored with your data model.
              </p>

              {/* Add new parameter form */}
              <div className="p-3 bg-[#FAF9F8] border border-[#E1DFDD] rounded-sm space-y-2">
                <div className="text-[11px] font-semibold text-[#252423]">New Parameter</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newParamName}
                    onChange={(e) => setNewParamName(e.target.value)}
                    placeholder="Name (e.g. TaxRate)"
                    className="bg-white border border-[#D2D0CE] rounded-sm px-2 py-1 text-xs focus:outline-hidden focus:border-[#E05E10]"
                  />
                  <select
                    value={newParamType}
                    onChange={(e) =>
                      setNewParamType(e.target.value as 'text' | 'number' | 'date')
                    }
                    className="bg-white border border-[#D2D0CE] rounded-sm px-2 py-1 text-xs focus:outline-hidden focus:border-[#E05E10]"
                  >
                    <option value="number">Number</option>
                    <option value="text">Text</option>
                    <option value="date">Date</option>
                  </select>
                  <input
                    type="text"
                    value={newParamVal}
                    onChange={(e) => setNewParamVal(e.target.value)}
                    placeholder="Current Value (e.g. 0.15)"
                    className="bg-white border border-[#D2D0CE] rounded-sm px-2 py-1 text-xs font-mono focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newParamDesc}
                    onChange={(e) => setNewParamDesc(e.target.value)}
                    placeholder="Description (optional)"
                    className="flex-1 bg-white border border-[#D2D0CE] rounded-sm px-2 py-1 text-xs focus:outline-hidden focus:border-[#E05E10]"
                  />
                  <button
                    type="button"
                    disabled={!newParamName.trim()}
                    onClick={handleAddParam}
                    className="px-3 py-1 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-sm text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>

              {/* Existing parameters list */}
              <div className="space-y-1.5">
                {paramDrafts.length === 0 ? (
                  <div className="py-6 text-center text-[#8A8886] border border-dashed border-[#D2D0CE] rounded-sm">
                    No query parameters defined yet.
                  </div>
                ) : (
                  paramDrafts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-2 p-2.5 bg-white border border-[#E1DFDD] rounded-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-[#252423] flex items-center gap-2">
                          <span>{p.name}</span>
                          <span className="text-[10px] font-mono text-[#605E5C] bg-[#F3F2F1] px-1.5 py-0.5 rounded-xs">
                            {p.type}
                          </span>
                        </div>
                        {p.description && (
                          <div className="text-[10px] text-[#605E5C] truncate">{p.description}</div>
                        )}
                      </div>
                      <input
                        type="text"
                        value={p.currentValue}
                        onChange={(e) =>
                          setParamDrafts((prev) =>
                            prev.map((item) =>
                              item.id === p.id
                                ? { ...item, currentValue: e.target.value }
                                : item
                            )
                          )
                        }
                        className="w-32 bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm px-2 py-1 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#E05E10]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setParamDrafts((prev) => prev.filter((item) => item.id !== p.id))
                        }
                        className="p-1 text-[#8A8886] hover:text-[#A4262C]"
                        title="Delete parameter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* 5. ENTER DATA MINI-GRID */}
          {dialog.kind === 'enter_data' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-[#3B3A39] mb-1">
                    Table Name
                  </label>
                  <input
                    type="text"
                    value={enterTableName}
                    onChange={(e) => setEnterTableName(e.target.value)}
                    className="w-full max-w-xs bg-white border border-[#D2D0CE] rounded-sm px-2.5 py-1 text-xs focus:outline-hidden focus:border-[#E05E10]"
                  />
                </div>
                <div className="flex items-center gap-1.5 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setEnterHeaders((prev) => [...prev, `Column${prev.length + 1}`]);
                      setEnterRows((prev) => prev.map((r) => [...r, '']));
                    }}
                    className="px-2 py-1 bg-[#FAF9F8] hover:bg-[#F3F2F1] border border-[#D2D0CE] rounded-sm text-[11px] font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Column
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEnterRows((prev) => [...prev, enterHeaders.map(() => '')])
                    }
                    className="px-2 py-1 bg-[#FAF9F8] hover:bg-[#F3F2F1] border border-[#D2D0CE] rounded-sm text-[11px] font-medium flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Row
                  </button>
                </div>
              </div>

              <div className="border border-[#D2D0CE] rounded-sm overflow-x-auto max-h-64">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-[#F3F2F1]">
                    <tr>
                      <th className="w-8 px-2 py-1.5 border-b border-r border-[#D2D0CE] text-[10px] text-[#605E5C]">
                        #
                      </th>
                      {enterHeaders.map((h, cIdx) => (
                        <th key={cIdx} className="p-1 border-b border-r border-[#D2D0CE]">
                          <input
                            type="text"
                            value={h}
                            onChange={(e) =>
                              setEnterHeaders((prev) =>
                                prev.map((item, i) => (i === cIdx ? e.target.value : item))
                              )
                            }
                            className="w-full bg-white border border-[#D2D0CE] rounded-xs px-1.5 py-0.5 text-xs font-semibold focus:outline-hidden focus:border-[#E05E10]"
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {enterRows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-[#EDEBE9]">
                        <td className="px-2 py-1 border-r border-[#EDEBE9] text-[10px] font-mono text-center text-[#8A8886]">
                          {rIdx + 1}
                        </td>
                        {enterHeaders.map((_, cIdx) => (
                          <td key={cIdx} className="p-1 border-r border-[#EDEBE9]">
                            <input
                              type="text"
                              value={row[cIdx] ?? ''}
                              onChange={(e) =>
                                setEnterRows((prev) =>
                                  prev.map((r, ri) =>
                                    ri === rIdx
                                      ? r.map((cell, ci) =>
                                          ci === cIdx ? e.target.value : cell
                                        )
                                      : r
                                  )
                                )
                              }
                              className="w-full bg-white px-1.5 py-0.5 text-xs font-mono focus:outline-hidden focus:bg-[#FFF3EB]/40"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-[#605E5C]">
                Replacing source data inside Power Query will update the query source and reset applied steps.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#E1DFDD] bg-[#FAF9F8] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-[#605E5C] hover:text-[#252423]"
          >
            {dialog.kind === 'advanced_editor' ? 'Close' : 'Cancel'}
          </button>

          {dialog.kind === 'properties' && (
            <button
              type="button"
              onClick={() => {
                onSaveProperties(nameDraft.trim() || queryName, descDraft.trim());
                onClose();
              }}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> Save Properties
            </button>
          )}

          {dialog.kind === 'manage_parameters' && (
            <button
              type="button"
              onClick={() => {
                onSaveParameters(paramDrafts);
                onClose();
              }}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-sm flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> Save Parameters
            </button>
          )}

          {dialog.kind === 'choose_columns' && (
            <button
              type="button"
              disabled={checkedCols.length === 0}
              onClick={() => {
                onChooseColumns(checkedCols);
                onClose();
              }}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm flex items-center gap-1.5 disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" /> Keep Selected Columns
            </button>
          )}

          {dialog.kind === 'enter_data' && (
            <button
              type="button"
              onClick={handleSubmitEnterData}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E05E10] hover:bg-[#C24D0A] rounded-sm flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> Load Into Query
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
