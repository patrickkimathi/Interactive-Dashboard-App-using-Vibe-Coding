import React from 'react';
import { Dataset, ColumnMeta, ColumnType, CalculatedField } from '../types/dashboard';
import { GuidedFormulaBuilder } from './GuidedFormulaBuilder';
import {
  Table as TableIcon,
  Calculator,
  GitFork,
} from 'lucide-react';

interface ModelViewCanvasProps {
  dataset: Dataset | null;
  onUpdateSchema: (columns: ColumnMeta[]) => void;
  onUpdateCalculatedFields: (fields: CalculatedField[]) => void;
  onOpenDataHub: () => void;
}

export const ModelViewCanvas: React.FC<ModelViewCanvasProps> = ({
  dataset,
  onUpdateSchema,
  onUpdateCalculatedFields,
  onOpenDataHub,
}) => {
  if (!dataset) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#F3F2F1] pbi-canvas-grid">
        <GitFork className="w-10 h-10 text-[#A19F9D] mb-3" />
        <h3 className="text-sm font-semibold text-[#252423]">No data model loaded</h3>
        <p className="text-xs text-[#605E5C] mt-1 max-w-sm mb-4">
          Load a dataset to inspect column schemas, override data types, and build calculated formulas with zero DAX syntax.
        </p>
        <button
          type="button"
          onClick={onOpenDataHub}
          className="px-4 py-2 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-semibold rounded-sm transition-colors"
        >
          Get Data
        </button>
      </div>
    );
  }

  const handleColUpdate = (
    colKey: string,
    patch: Partial<Pick<ColumnMeta, 'type' | 'isCurrency' | 'isPercentage' | 'label'>>
  ) => {
    const nextCols = dataset.columns.map((c) => (c.key === colKey ? { ...c, ...patch } : c));
    onUpdateSchema(nextCols);
  };

  return (
    <div className="flex-1 overflow-auto bg-[#F3F2F1] pbi-canvas-grid p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Visual Table Schema Card */}
        <div className="lg:col-span-7 bg-white border border-[#D2D0CE] rounded-md shadow-xs overflow-hidden">
          <div className="bg-[#E05E10] text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TableIcon className="w-4 h-4 text-white" />
              <span className="text-xs font-semibold">{dataset.name}</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-white/85">
              {dataset.records.length} rows · {dataset.columns.length} fields
            </span>
          </div>

          <div className="divide-y divide-[#EDEBE9]">
            {dataset.columns.map((col) => {
              const fmt = col.isCurrency ? 'currency' : col.isPercentage ? 'percentage' : 'plain';
              return (
                <div
                  key={col.key}
                  className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#FAF9F8]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center font-mono text-[11px] font-semibold text-[#605E5C]">
                      {col.isCalculated
                        ? 'fx'
                        : col.type === 'number'
                        ? 'Σ'
                        : col.type === 'date'
                        ? '◷'
                        : 'Ab'}
                    </span>
                    <input
                      type="text"
                      value={col.label}
                      onChange={(e) => handleColUpdate(col.key, { label: e.target.value })}
                      className="font-medium text-[#252423] bg-transparent hover:bg-[#F3F2F1] focus:bg-white border border-transparent focus:border-[#E05E10] rounded px-1.5 py-0.5 text-xs focus:outline-hidden w-40"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      disabled={col.isCalculated}
                      value={col.type}
                      onChange={(e) =>
                        handleColUpdate(col.key, {
                          type: e.target.value as ColumnType,
                          isCurrency: e.target.value === 'number' ? col.isCurrency : false,
                          isPercentage: e.target.value === 'number' ? col.isPercentage : false,
                        })
                      }
                      className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm px-2 py-0.5 text-[11px] text-[#252423] focus:outline-hidden focus:border-[#E05E10] disabled:opacity-50"
                    >
                      <option value="string">Category / Text</option>
                      <option value="number">Number</option>
                      <option value="date">Date / Time</option>
                      <option value="boolean">Boolean</option>
                    </select>

                    {col.type === 'number' && (
                      <select
                        value={fmt}
                        onChange={(e) => {
                          const v = e.target.value;
                          handleColUpdate(col.key, {
                            isCurrency: v === 'currency',
                            isPercentage: v === 'percentage',
                          });
                        }}
                        className="bg-[#FAF9F8] border border-[#D2D0CE] rounded-sm px-1.5 py-0.5 text-[11px] font-mono text-[#252423] focus:outline-hidden focus:border-[#E05E10]"
                      >
                        <option value="plain">#</option>
                        <option value="currency">$</option>
                        <option value="percentage">%</option>
                      </select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Guided Formula Builder */}
        <div className="lg:col-span-5 bg-white border border-[#D2D0CE] rounded-md shadow-xs p-4 space-y-3">
          <div className="border-b border-[#EDEBE9] pb-2.5">
            <h3 className="text-xs font-semibold text-[#252423] flex items-center gap-1.5">
              <Calculator className="w-4 h-4 text-[#1D4ED8]" />
              Guided Formula Builder
            </h3>
            <p className="text-[11px] text-[#605E5C] mt-0.5">
              Point-and-click math or custom expressions with live row previews.
            </p>
          </div>

          <GuidedFormulaBuilder
            dataset={dataset}
            onUpdateCalculatedFields={onUpdateCalculatedFields}
            compact
          />
        </div>
      </div>
    </div>
  );
};
