import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AggregatedDataPoint, ColumnMeta, WidgetConfig } from '../../types/dashboard';
import { getPaletteColors, formatMetric, extractSeriesKeys } from '../../utils/dataEngine';
import { CustomTooltip } from './CustomTooltip';

interface LineAreaChartWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  columns?: ColumnMeta[];
  onFilterSelect?: (value: string) => void;
}

export const LineAreaChartWidget: React.FC<LineAreaChartWidgetProps> = ({
  data,
  config,
  columns,
  onFilterSelect,
}) => {
  const isArea = config.chartType === 'area';
  const colors = getPaletteColors(config.colorPalette);
  const primaryColor = colors[0] || '#118DFF';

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
  const gradientId = `area-gradient-${config.id}`;

  return (
    <div className="w-full h-full min-h-0">
      <ResponsiveContainer width="100%" height="100%">
        {isArea ? (
          <AreaChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: isMultiSeries ? 10 : 20 }}>
            <defs>
              {isMultiSeries ? (
                seriesKeys.map((key, idx) => (
                  <linearGradient key={key} id={`${gradientId}-${idx}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors[idx % colors.length]} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={colors[idx % colors.length]} stopOpacity={0.04} />
                  </linearGradient>
                ))
              ) : (
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={primaryColor} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={primaryColor} stopOpacity={0.03} />
                </linearGradient>
              )}
            </defs>
            {config.showGrid !== false && (
              <CartesianGrid strokeDasharray="3 3" stroke="#E1DFDD" vertical={false} />
            )}
            <XAxis
              dataKey="label"
              stroke="#3B3A39"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              interval="preserveStartEnd"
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
                iconType="circle"
                iconSize={8}
              />
            )}
            {isMultiSeries ? (
              seriesKeys.map((seriesKey, idx) => (
                <Area
                  key={seriesKey}
                  type="monotone"
                  dataKey={seriesKey}
                  name={seriesKey}
                  stackId="areaStack"
                  stroke={colors[idx % colors.length]}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#${gradientId}-${idx})`}
                  activeDot={{
                    r: 4,
                    stroke: '#ffffff',
                    strokeWidth: 2,
                    cursor: 'pointer',
                    onClick: (_, entry: any) => onFilterSelect && onFilterSelect(entry.payload?.label),
                  }}
                />
              ))
            ) : (
              <Area
                type="monotone"
                dataKey="value"
                name={metricCol?.label || config.metric}
                stroke={primaryColor}
                strokeWidth={2.5}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                activeDot={{
                  r: 5,
                  stroke: '#ffffff',
                  strokeWidth: 2,
                  cursor: 'pointer',
                  onClick: (_, entry: any) => onFilterSelect && onFilterSelect(entry.payload?.label),
                }}
              />
            )}
          </AreaChart>
        ) : (
          <LineChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: isMultiSeries ? 10 : 20 }}>
            {config.showGrid !== false && (
              <CartesianGrid strokeDasharray="3 3" stroke="#E1DFDD" vertical={false} />
            )}
            <XAxis
              dataKey="label"
              stroke="#3B3A39"
              fontSize={11}
              tickLine={false}
              axisLine={{ stroke: '#D2D0CE' }}
              interval="preserveStartEnd"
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
                iconType="circle"
                iconSize={8}
              />
            )}
            {isMultiSeries ? (
              seriesKeys.map((seriesKey, idx) => (
                <Line
                  key={seriesKey}
                  type="monotone"
                  dataKey={seriesKey}
                  name={seriesKey}
                  stroke={colors[idx % colors.length]}
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: colors[idx % colors.length], strokeWidth: 0 }}
                  activeDot={{
                    r: 5,
                    stroke: '#ffffff',
                    strokeWidth: 2,
                    cursor: 'pointer',
                    onClick: (_, entry: any) => onFilterSelect && onFilterSelect(entry.payload?.label),
                  }}
                />
              ))
            ) : (
              <Line
                type="monotone"
                dataKey="value"
                name={metricCol?.label || config.metric}
                stroke={primaryColor}
                strokeWidth={2.5}
                dot={{ r: 3, fill: primaryColor, strokeWidth: 0 }}
                activeDot={{
                  r: 6,
                  stroke: '#ffffff',
                  strokeWidth: 2,
                  cursor: 'pointer',
                  onClick: (_, entry: any) => onFilterSelect && onFilterSelect(entry.payload?.label),
                }}
              />
            )}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
};
