import React from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from 'recharts';
import { AggregatedDataPoint, WidgetConfig } from '../../types/dashboard';
import { getPaletteColors } from '../../utils/dataEngine';
import { CustomTooltip } from './CustomTooltip';

interface RadarChartWidgetProps {
  data: AggregatedDataPoint[];
  config: WidgetConfig;
  onFilterSelect?: (value: string) => void;
}

export const RadarChartWidget: React.FC<RadarChartWidgetProps> = ({
  data,
  config,
  onFilterSelect,
}) => {
  const colors = getPaletteColors(config.colorPalette);
  const strokeColor = colors[0] || '#118DFF';

  if (!data || data.length === 0) {
    return (
      <div className="flex h-full min-h-[100px] items-center justify-center text-xs text-[#605E5C]">
        No data points available for current filters
      </div>
    );
  }

  const radarData = data.slice(0, 8);

  return (
    <div className="w-full h-full min-h-0">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={radarData} margin={{ top: 10, right: 25, bottom: 10, left: 25 }}>
          <PolarGrid stroke="#D2D0CE" />
          <PolarAngleAxis
            dataKey="label"
            stroke="#3B3A39"
            fontSize={11}
            tickLine={false}
            cursor="pointer"
            onClick={(entry: any) => entry && onFilterSelect && onFilterSelect(entry.value)}
          />
          <PolarRadiusAxis stroke="#8A8886" fontSize={9} />
          <Tooltip
            content={
              <CustomTooltip
                prefix={config.prefix}
                suffix={config.suffix}
              />
            }
          />
          <Radar
            name={config.title}
            dataKey="value"
            stroke={strokeColor}
            fill={strokeColor}
            fillOpacity={0.22}
            strokeWidth={2}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};
