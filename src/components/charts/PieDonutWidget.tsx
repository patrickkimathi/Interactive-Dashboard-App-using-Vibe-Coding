import React, { useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { AggregatedDataPoint, WidgetConfig } from '../../types/dashboard';
import { getPaletteColors, formatMetric } from '../../utils/dataEngine';
import { CustomTooltip } from './CustomTooltip';

interface PieDonutWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  onFilterSelect?: (value: string) => void;
}

export const PieDonutWidget: React.FC<PieDonutWidgetProps> = ({
  data,
  config,
  onFilterSelect,
}) => {
  const isDonut = config.chartType === 'donut';
  const colors = getPaletteColors(config.colorPalette);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        No data points available for current filters
      </div>
    );
  }

  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 w-full h-full min-h-0">
      <div className="relative w-full sm:w-1/2 h-full min-h-[120px] flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip
              content={
                <CustomTooltip
                  prefix={config.prefix}
                  suffix={config.suffix}
                />
              }
            />
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={isDonut ? '54%' : 0}
              outerRadius="82%"
              paddingAngle={isDonut ? 2 : 1}
              dataKey="value"
              cursor="pointer"
              onMouseEnter={(_, index) => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onClick={(entry: any) =>
                onFilterSelect &&
                onFilterSelect(entry?.label || entry?.name || entry?.payload?.label || '')
              }
            >
              {data.map((_, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={colors[index % colors.length]}
                  stroke="#ffffff"
                  strokeWidth={2}
                  opacity={activeIndex === null || activeIndex === index ? 1 : 0.45}
                  className="transition-all duration-200"
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {isDonut && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="text-[10px] text-[#605E5C] font-medium">Total</span>
            <span className="text-sm font-bold font-mono tabular-nums text-[#252423]">
              {formatMetric(total, { compact: true, prefix: config.prefix })}
            </span>
          </div>
        )}
      </div>

      <div className="w-full sm:w-1/2 max-h-full overflow-y-auto space-y-1 pr-1">
        {data.map((item, idx) => {
          const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0';
          const isHovered = activeIndex === idx;

          return (
            <button
              key={idx}
              onClick={() => onFilterSelect && onFilterSelect(item.label)}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              className={`w-full flex items-center justify-between text-left px-2 py-1.5 rounded transition-colors text-xs ${
                isHovered ? 'bg-[#F3F2F1] text-[#252423]' : 'hover:bg-[#FAF9F8] text-[#3B3A39]'
              }`}
            >
              <div className="flex items-center gap-2 truncate pr-2">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: colors[idx % colors.length] }}
                />
                <span className="truncate">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className="text-[#252423] font-medium">
                  {formatMetric(item.value, { compact: true, prefix: config.prefix })}
                </span>
                <span className="text-[#605E5C] w-10 text-right">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
