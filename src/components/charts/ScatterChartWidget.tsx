import React from 'react';
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { AggregatedDataPoint, ColumnMeta, WidgetConfig } from '../../types/dashboard';
import { getPaletteColors, formatMetric } from '../../utils/dataEngine';

interface ScatterChartWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  columns?: ColumnMeta[];
  onFilterSelect?: (value: string) => void;
}

export const ScatterChartWidget: React.FC<ScatterChartWidgetProps> = ({
  data,
  config,
  columns,
  onFilterSelect,
}) => {
  const colors = getPaletteColors(config.colorPalette);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        No data points available for current filters
      </div>
    );
  }

  const xCol = columns?.find((c) => c.key === config.xMetric);
  const yCol = columns?.find((c) => c.key === config.metric);
  const zCol = columns?.find((c) => c.key === config.zMetric);

  const xLabel = xCol?.label || (config.xMetric ? config.xMetric : 'Record Count');
  const yLabel = yCol?.label || config.metric;
  const zLabel = zCol?.label || config.zMetric;

  const yPrefix = config.prefix || (yCol?.isCurrency ? '$' : undefined);
  const ySuffix = config.suffix || (yCol?.isPercentage ? '%' : undefined);
  const xPrefix = xCol?.isCurrency ? '$' : undefined;
  const xSuffix = xCol?.isPercentage ? '%' : undefined;
  const zPrefix = zCol?.isCurrency ? '$' : undefined;
  const zSuffix = zCol?.isPercentage ? '%' : undefined;

  const hasBubbleSize = Boolean(config.zMetric);

  const scatterPoints = data.map((item, index) => ({
    x: item.xValue !== undefined ? item.xValue : item.count || index + 1,
    y: item.value,
    z: item.zValue !== undefined ? Math.max(item.zValue, 1) : 10,
    label: item.label,
    count: item.count,
  }));

  return (
    <div className="w-full h-full min-h-0">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 20, bottom: 22, left: 10 }}>
          {config.showGrid !== false && (
            <CartesianGrid strokeDasharray="3 3" stroke="#E1DFDD" />
          )}
          <XAxis
            type="number"
            dataKey="x"
            name={xLabel}
            stroke="#605E5C"
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: '#D2D0CE' }}
            tickFormatter={(v) =>
              formatMetric(v, { compact: true, prefix: xPrefix, suffix: xSuffix })
            }
            label={{
              value: xLabel,
              position: 'insideBottom',
              offset: -12,
              fill: '#605E5C',
              fontSize: 10,
            }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name={yLabel}
            stroke="#605E5C"
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: '#D2D0CE' }}
            tickFormatter={(v) =>
              formatMetric(v, { compact: true, prefix: yPrefix, suffix: ySuffix })
            }
          />
          {hasBubbleSize && (
            <ZAxis type="number" dataKey="z" range={[60, 480]} name={zLabel} />
          )}
          <Tooltip
            cursor={{ strokeDasharray: '3 3', stroke: '#A19F9D' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const pt = payload[0]?.payload;
              if (!pt) return null;
              return (
                <div className="bg-[#252423] text-white border border-[#3B3A39] rounded-md px-3 py-2 shadow-lg text-xs space-y-1">
                  <div className="font-semibold text-white border-b border-white/15 pb-1">
                    {pt.label}
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-neutral-300">{xLabel}:</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {formatMetric(pt.x, { prefix: xPrefix, suffix: xSuffix })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-neutral-300">{yLabel}:</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {formatMetric(pt.y, { prefix: yPrefix, suffix: ySuffix })}
                    </span>
                  </div>
                  {hasBubbleSize && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-neutral-300">{zLabel}:</span>
                      <span className="font-mono tabular-nums text-[#E05E10] font-semibold">
                        {formatMetric(pt.z, { prefix: zPrefix, suffix: zSuffix })}
                      </span>
                    </div>
                  )}
                </div>
              );
            }}
          />
          <Scatter
            name={config.title}
            data={scatterPoints}
            cursor="pointer"
            onClick={(entry: any) =>
              config.dimension !== '__raw__' &&
              onFilterSelect &&
              onFilterSelect(entry?.label || entry?.payload?.label || '')
            }
          >
            {scatterPoints.map((_, index) => (
              <Cell
                key={`scatter-cell-${index}`}
                fill={colors[index % colors.length]}
                fillOpacity={0.82}
                stroke={colors[index % colors.length]}
                strokeWidth={1.5}
              />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
};
