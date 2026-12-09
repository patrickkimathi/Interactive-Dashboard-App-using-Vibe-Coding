import React, { useState } from 'react';
import { AggregatedDataPoint, WidgetConfig, ColumnMeta, Measure } from '../../types/dashboard';
import { formatMetric, getPaletteColors } from '../../utils/dataEngine';
import { findMeasureByKey } from '../../utils/measureEngine';
import { ChevronUp, ChevronDown } from 'lucide-react';

interface TableWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  columns?: ColumnMeta[];
  measures?: Measure[];
  onFilterSelect?: (value: string) => void;
}

export const TableWidget: React.FC<TableWidgetProps> = ({
  data,
  config,
  columns = [],
  measures = [],
  onFilterSelect,
}) => {
  const [sortField, setSortField] = useState<'label' | 'value' | 'count'>('value');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const dimLabel = columns.find((c) => c.key === config.dimension)?.label || config.dimension;
  const activeMeasure = findMeasureByKey(measures, config.metric);
  const metricLabel = activeMeasure
    ? activeMeasure.name
    : config.metric === '__count__'
    ? 'Count'
    : columns.find((c) => c.key === config.metric)?.label || config.metric;

  const colors = getPaletteColors(config.colorPalette);
  const barColor = colors[0] || '#118DFF';

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        No records match the current filter criteria
      </div>
    );
  }

  const grandTotal = data.reduce((sum, item) => sum + item.value, 0);
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  const sortedData = [...data].sort((a, b) => {
    let cmp = 0;
    if (sortField === 'label') cmp = a.label.localeCompare(b.label);
    else if (sortField === 'value') cmp = a.value - b.value;
    else if (sortField === 'count') cmp = a.count - b.count;
    return sortAsc ? cmp : -cmp;
  });

  const toggleSort = (field: 'label' | 'value' | 'count') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="w-full h-full min-h-0 overflow-auto">
      <table className="w-full text-left text-xs border-collapse">
        <thead className="sticky top-0 z-10">
          <tr className="border-b-2 border-[#118DFF]/60 text-[#3B3A39] font-semibold bg-[#FAF9F8]">
            <th
              className="py-2 px-3 cursor-pointer hover:text-[#0078D4] transition-colors"
              onClick={() => toggleSort('label')}
            >
              <div className="flex items-center gap-1">
                <span>{dimLabel}</span>
                {sortField === 'label' &&
                  (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
              </div>
            </th>
            <th
              className="py-2 px-3 text-right cursor-pointer hover:text-[#0078D4] transition-colors"
              onClick={() => toggleSort('count')}
            >
              <div className="flex items-center justify-end gap-1">
                <span>Records</span>
                {sortField === 'count' &&
                  (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
              </div>
            </th>
            <th
              className="py-2 px-3 text-right cursor-pointer hover:text-[#0078D4] transition-colors"
              onClick={() => toggleSort('value')}
            >
              <div className="flex items-center justify-end gap-1">
                <span>{metricLabel}</span>
                {sortField === 'value' &&
                  (sortAsc ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />)}
              </div>
            </th>
            <th className="py-2 px-3 text-right w-44">Share of Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EDEBE9] font-mono tabular-nums text-[#3B3A39]">
          {sortedData.map((row, idx) => {
            const pct = grandTotal > 0 ? ((row.value / grandTotal) * 100).toFixed(1) : '0';
            const barWidth = Math.max(3, Math.round((row.value / maxVal) * 100));

            return (
              <tr
                key={idx}
                onClick={() => onFilterSelect && onFilterSelect(row.label)}
                className="hover:bg-[#F3F2F1] cursor-pointer transition-colors group"
              >
                <td className="py-2 px-3 font-sans font-medium text-[#252423] group-hover:text-[#0078D4] transition-colors">
                  {row.label}
                </td>
                <td className="py-2 px-3 text-right text-[#605E5C]">{row.count}</td>
                <td className="py-2 px-3 text-right font-semibold text-[#252423]">
                  {formatMetric(row.value, { prefix: config.prefix, suffix: config.suffix })}
                </td>
                <td className="py-2 px-3">
                  <div className="flex items-center gap-2 justify-end">
                    <span className="w-10 text-right text-[#605E5C] text-[11px]">{pct}%</span>
                    <div className="w-24 h-2 bg-[#EDEBE9] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-[#D2D0CE] bg-[#FAF9F8] font-mono tabular-nums font-semibold text-[#252423]">
            <td className="py-2.5 px-3 font-sans">Total ({data.length} categories)</td>
            <td className="py-2.5 px-3 text-right">
              {data.reduce((sum, d) => sum + d.count, 0)}
            </td>
            <td className="py-2.5 px-3 text-right text-[#0078D4]">
              {formatMetric(grandTotal, { prefix: config.prefix, suffix: config.suffix })}
            </td>
            <td className="py-2.5 px-3 text-right text-[#605E5C]">100.0%</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
};
