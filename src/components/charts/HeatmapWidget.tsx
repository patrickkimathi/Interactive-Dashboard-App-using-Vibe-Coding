import React from 'react';
import { WidgetConfig, Measure, ColumnMeta } from '../../types/dashboard';
import { generateCrossTabMatrix, formatMetric, getPaletteColors } from '../../utils/dataEngine';

interface HeatmapWidgetProps {
  records: any[];
  config: WidgetConfig;
  measures?: Measure[];
  columns?: ColumnMeta[];
  onFilterSelect?: (dimValue: string) => void;
}

export const HeatmapWidget: React.FC<HeatmapWidgetProps> = ({
  records,
  config,
  measures = [],
  columns = [],
  onFilterSelect,
}) => {
  const rowDim = config.dimension;
  const colDim = config.secondaryDimension || 'category';
  const colors = getPaletteColors(config.colorPalette);
  const baseColor = colors[0] || '#118DFF';

  const { rows, cols, matrix, maxValue } = generateCrossTabMatrix(
    records,
    rowDim,
    colDim,
    config.metric,
    config.aggregation,
    measures,
    columns
  );

  if (!records || records.length === 0 || rows.length === 0 || cols.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        Requires at least 2 dimensions to render cross-tab matrix
      </div>
    );
  }

  const getCellData = (r: string, c: string) => {
    return matrix.find((m) => m.row === r && m.col === c);
  };

  return (
    <div className="w-full h-full min-h-0 overflow-auto flex flex-col">
      <div className="min-w-[400px]">
        <div
          className="grid gap-1 mb-1"
          style={{ gridTemplateColumns: `100px repeat(${cols.length}, minmax(0, 1fr))` }}
        >
          <div className="text-[10px] text-[#605E5C] font-semibold truncate self-end pb-1">
            {rowDim} \ {colDim}
          </div>
          {cols.map((col, idx) => (
            <div
              key={idx}
              className="text-[11px] text-[#3B3A39] font-medium truncate text-center px-1"
              title={col}
            >
              {col}
            </div>
          ))}
        </div>

        <div className="space-y-1">
          {rows.map((row, rIdx) => (
            <div
              key={rIdx}
              className="grid gap-1 items-center"
              style={{ gridTemplateColumns: `100px repeat(${cols.length}, minmax(0, 1fr))` }}
            >
              <button
                onClick={() => onFilterSelect && onFilterSelect(row)}
                className="text-[11px] text-[#252423] font-medium truncate text-left hover:text-[#0078D4] transition-colors cursor-pointer"
                title={row}
              >
                {row}
              </button>

              {cols.map((col, cIdx) => {
                const cell = getCellData(row, col);
                const val = cell?.value || 0;
                const ratio = maxValue > 0 ? val / maxValue : 0;
                const opacity = val === 0 ? 0.07 : Math.max(0.18, ratio);

                return (
                  <div
                    key={cIdx}
                    onClick={() => onFilterSelect && onFilterSelect(row)}
                    className="h-9 rounded-xs flex flex-col items-center justify-center p-1 cursor-pointer transition-all hover:ring-1 hover:ring-[#252423]/50"
                    style={{
                      backgroundColor: baseColor,
                      opacity,
                    }}
                    title={`${row} + ${col}: ${formatMetric(val, { prefix: config.prefix })} (${cell?.count || 0} items)`}
                  >
                    <span
                      className={`text-[11px] font-mono tabular-nums font-semibold truncate ${
                        ratio > 0.55 ? 'text-white' : 'text-[#252423]'
                      }`}
                    >
                      {val > 0 ? formatMetric(val, { compact: true, prefix: config.prefix }) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 mt-3 text-[10px] text-[#605E5C] font-mono">
          <span>0</span>
          <div
            className="w-24 h-2 rounded-xs border border-[#E1DFDD]"
            style={{
              background: `linear-gradient(to right, #f3f2f1, ${baseColor})`,
            }}
          />
          <span>{formatMetric(maxValue, { compact: true, prefix: config.prefix })}</span>
        </div>
      </div>
    </div>
  );
};
