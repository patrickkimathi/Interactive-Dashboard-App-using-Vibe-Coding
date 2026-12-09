import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  Legend,
} from 'recharts';
import { AggregatedDataPoint, ColumnMeta, WidgetConfig } from '../../types/dashboard';
import { getPaletteColors, formatMetric, extractSeriesKeys } from '../../utils/dataEngine';
import { CustomTooltip } from './CustomTooltip';

interface BarChartWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  columns?: ColumnMeta[];
  onFilterSelect?: (value: string) => void;
}

export const BarChartWidget: React.FC<BarChartWidgetProps> = ({
  data,
  config,
  columns,
  onFilterSelect,
}) => {
  const isHorizontal = config.chartType === 'horizontal_bar';
  const isStacked = config.chartType === 'stacked_bar';
  const colors = getPaletteColors(config.colorPalette);

  const metricCol = columns?.find((c) => c.key === config.metric);
  const effectivePrefix = config.prefix || (metricCol?.isCurrency ? '$' : undefined);
  const effectiveSuffix = config.suffix || (metricCol?.isPercentage ? '%' : undefined);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        No data points available for current filters
      </div>
    );
  }

  const seriesKeys = config.secondaryDimension ? extractSeriesKeys(data) : [];
  const isMultiSeries = seriesKeys.length > 0;

  return (
    <div className="w-full h-full min-h-0">
      <ResponsiveContainer width="100%" height="100%">
        {isHorizontal ? (
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 10, right: 24, left: 24, bottom: 10 }}
          >
            {config.showGrid !== false && (
              <CartesianGrid strokeDasharray="3 3" stroke="#E1DFDD" horizontal={false} />
            )}
            <XAxis
              type="number"
              stroke="#605E5C"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              tickFormatter={(v) => formatMetric(v, { compact: true, prefix: effectivePrefix, suffix: effectiveSuffix })}
            />
            <YAxis
              dataKey="label"
              type="category"
              stroke="#3B3A39"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              width={90}
            />
            <Tooltip
              content={
                <CustomTooltip
                  prefix={effectivePrefix}
                  suffix={effectiveSuffix}
                />
              }
            />
            {isMultiSeries && config.showLegend !== false && (
              <Legend
                wrapperStyle={{ fontSize: '11px', color: '#605E5C', paddingTop: '4px' }}
                iconType="square"
                iconSize={8}
              />
            )}
            {isMultiSeries ? (
              seriesKeys.map((seriesKey, idx) => (
                <Bar
                  key={seriesKey}
                  dataKey={seriesKey}
                  name={seriesKey}
                  stackId="a"
                  fill={colors[idx % colors.length]}
                  radius={idx === seriesKeys.length - 1 ? [0, 3, 3, 0] : [0, 0, 0, 0]}
                  cursor="pointer"
                  onClick={(entry: any) =>
                    onFilterSelect && onFilterSelect(entry?.label || entry?.payload?.label || '')
                  }
                />
              ))
            ) : (
              <Bar
                dataKey="value"
                name={metricCol?.label || config.metric}
                radius={[0, 3, 3, 0]}
                cursor="pointer"
                onClick={(entry: any) =>
                  onFilterSelect && onFilterSelect(entry?.label || entry?.payload?.label || '')
                }
              >
                {data.map((_, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={colors[index % colors.length]}
                    className="hover:opacity-80 transition-opacity"
                  />
                ))}
              </Bar>
            )}
          </BarChart>
        ) : (
          <BarChart
            data={data}
            margin={{ top: 10, right: 16, left: 10, bottom: isMultiSeries ? 10 : 25 }}
          >
            {config.showGrid !== false && (
              <CartesianGrid strokeDasharray="3 3" stroke="#E1DFDD" vertical={false} />
            )}
            <XAxis
              dataKey="label"
              stroke="#3B3A39"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              interval={0}
              angle={data.length > 5 ? -22 : 0}
              textAnchor={data.length > 5 ? 'end' : 'middle'}
              height={data.length > 5 ? 48 : 30}
            />
            <YAxis
              stroke="#605E5C"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              tickFormatter={(v) => formatMetric(v, { compact: true, prefix: effectivePrefix, suffix: effectiveSuffix })}
            />
            <Tooltip
              content={
                <CustomTooltip
                  prefix={effectivePrefix}
                  suffix={effectiveSuffix}
                />
              }
            />
            {isMultiSeries && config.showLegend !== false && (
              <Legend
                wrapperStyle={{ fontSize: '11px', color: '#605E5C', paddingTop: '6px' }}
                iconType="square"
                iconSize={8}
              />
            )}
            {isMultiSeries ? (
              seriesKeys.map((seriesKey, idx) => (
                <Bar
                  key={seriesKey}
                  dataKey={seriesKey}
                  name={seriesKey}
                  stackId={isStacked ? 'stack' : undefined}
                  fill={colors[idx % colors.length]}
                  radius={
                    !isStacked || idx === seriesKeys.length - 1
                      ? [3, 3, 0, 0]
                      : [0, 0, 0, 0]
                  }
                  cursor="pointer"
                  onClick={(entry: any) =>
                    onFilterSelect && onFilterSelect(entry?.label || entry?.payload?.label || '')
                  }
                />
              ))
            ) : (
              <Bar
                dataKey="value"
                name={metricCol?.label || config.metric}
                radius={[3, 3, 0, 0]}
                cursor="pointer"
                onClick={(entry: any) =>
                  onFilterSelect && onFilterSelect(entry?.label || entry?.payload?.label || '')
                }
              >
                {data.map((_, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={colors[index % colors.length]}
                    className="hover:opacity-80 transition-opacity"
                  />
                ))}
              </Bar>
            )}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};
