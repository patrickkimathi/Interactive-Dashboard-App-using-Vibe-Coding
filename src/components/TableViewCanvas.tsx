import React, { useState } from 'react';
import { Dataset, DataRecord } from '../types/dashboard';
import { formatMetric } from '../utils/dataEngine';
import { Plus, Trash2, Search, Table as TableIcon, Columns3 } from 'lucide-react';

interface TableViewCanvasProps {
  dataset: Dataset | null;
  onUpdateRecords: (records: DataRecord[]) => void;
  onAddColumn: (colName: string) => void;
  onOpenDataHub: () => void;
  onEnterBlankData: () => void;
}

export const TableViewCanvas: React.FC<TableViewCanvasProps> = ({
  dataset,
  onUpdateRecords,
  onAddColumn,
  onOpenDataHub,
  onEnterBlankData,
}) => {
  const [search, setSearch] = useState('');
  const [newColName, setNewColName] = useState('');
  const [showAddCol, setShowAddCol] = useState(false);

  if (!dataset) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
        <TableIcon className="w-10 h-10 text-[#A19F9D] mb-3" />
        <h3 className="text-sm font-semibold text-[#252423]">No table loaded</h3>
        <p className="text-xs text-[#605E5C] mt-1 max-w-sm mb-4">
          Import an Excel, CSV, or JSON dataset, or create a blank table to view and edit rows directly here.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenDataHub}
            className="px-4 py-2 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-semibold rounded-sm transition-colors"
          >
            Import Data
          </button>
          <button
            type="button"
            onClick={onEnterBlankData}
            className="px-4 py-2 bg-white hover:bg-[#F3F2F1] border border-[#D2D0CE] text-[#252423] text-xs font-semibold rounded-sm transition-colors"
          >
            Create Blank Table
          </button>
        </div>
      </div>
    );
  }

  const handleCellChange = (rowIndex: number, columnKey: string, newValue: string) => {
    const updated = [...dataset.records];
    const col = dataset.columns.find((c) => c.key === columnKey);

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

    onUpdateRecords(updated);
  };

  const handleAddRow = () => {
    const newRow: DataRecord = {};
    dataset.columns
      .filter((c) => !c.isCalculated)
      .forEach((col) => {
        if (col.type === 'number') newRow[col.key] = 0;
        else if (col.type === 'date') newRow[col.key] = new Date().toISOString().split('T')[0];
        else if (col.type === 'boolean') newRow[col.key] = false;
        else newRow[col.key] = '';
      });
    onUpdateRecords([newRow, ...dataset.records]);
  };

  const handleDeleteRow = (rowIndex: number) => {
    onUpdateRecords(dataset.records.filter((_, i) => i !== rowIndex));
  };

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newColName.trim();
    if (!cleaned) return;
    onAddColumn(cleaned);
    setNewColName('');
    setShowAddCol(false);
  };

  const indexedRows = dataset.records
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase().trim();
      return Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q));
    });

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      {/* Table View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-[#E1DFDD] bg-[#FAF9F8]">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#252423]">{dataset.name}</span>
          <span className="text-[11px] font-mono tabular-nums text-[#605E5C]">
            {indexedRows.length} of {dataset.records.length} rows · {dataset.columns.length} columns
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#605E5C]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter rows..."
              className="w-48 bg-white border border-[#D2D0CE] rounded-sm pl-8 pr-2.5 py-1 text-xs text-[#252423] placeholder-[#8A8886] focus:outline-hidden focus:border-[#E05E10]"
            />
          </div>

          {showAddCol ? (
            <form onSubmit={handleCreateColumn} className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Column name..."
                className="w-32 bg-white border border-[#E05E10] rounded-sm px-2 py-1 text-xs text-[#252423] focus:outline-hidden"
              />
              <button
                type="submit"
                className="px-2.5 py-1 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-medium rounded-sm"
              >
                Add
              </button>
              <button
                type="button"
                onClick={() => setShowAddCol(false)}
                className="px-2 py-1 text-xs text-[#605E5C] hover:text-[#252423]"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddCol(true)}
              className="px-2.5 py-1 bg-white hover:bg-[#F3F2F1] border border-[#D2D0CE] text-[#252423] text-xs font-medium rounded-sm flex items-center gap-1 transition-colors"
            >
              <Columns3 className="w-3.5 h-3.5 text-[#605E5C]" />
              Add Column
            </button>
          )}

          <button
            type="button"
            onClick={handleAddRow}
            className="px-2.5 py-1 bg-[#E05E10] hover:bg-[#C24D0A] text-white text-xs font-medium rounded-sm flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
        </div>
      </div>

      {/* Full Spreadsheet Grid */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 bg-[#F3F2F1] text-[#3B3A39] font-semibold z-10 border-b border-[#D2D0CE]">
            <tr>
              <th className="py-2 px-3 w-12 text-center text-[#605E5C] border-r border-[#E1DFDD] font-mono text-[11px]">
                #
              </th>
              {dataset.columns.map((col) => (
                <th
                  key={col.key}
                  className="py-2 px-3 whitespace-nowrap border-r border-[#E1DFDD]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span>{col.label}</span>
                    <span className="text-[10px] font-mono text-[#605E5C] font-normal">
                      {col.isCalculated ? 'fx' : col.type}
                    </span>
                  </div>
                </th>
              ))}
              <th className="py-2 px-2 w-10 text-center" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDEBE9] font-mono tabular-nums text-[#252423]">
            {indexedRows.map(({ row, idx }) => (
              <tr key={idx} className="hover:bg-[#FAF9F8]">
                <td className="py-1.5 px-3 text-center text-[#8A8886] text-[11px] bg-[#FAF9F8] border-r border-[#EDEBE9]">
                  {idx + 1}
                </td>
                {dataset.columns.map((col) => {
                  const val = row[col.key];
                  return (
                    <td
                      key={col.key}
                      className="p-0 border-r border-[#EDEBE9] whitespace-nowrap"
                    >
                      {col.isCalculated ? (
                        <span className="block px-3 py-1.5 text-xs text-[#1D4ED8] bg-[#FAF9F8]/70">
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
                          className="w-full bg-transparent hover:bg-[#F3F2F1]/60 focus:bg-white focus:ring-1 focus:ring-inset focus:ring-[#E05E10] px-3 py-1.5 text-xs text-[#252423] focus:outline-hidden"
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
                    className="p-1 text-[#8A8886] hover:text-[#A4262C] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
