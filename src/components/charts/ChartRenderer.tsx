import React from 'react';
import { WidgetConfig, DataRecord, ColumnMeta, Measure } from '../../types/dashboard';
import { aggregateWidgetData } from '../../utils/dataEngine';
import { BarChartWidget } from './BarChartWidget';
import { LineAreaChartWidget } from './LineAreaChartWidget';
import { PieDonutWidget } from './PieDonutWidget';
import { RadarChartWidget } from './RadarChartWidget';
import { ScatterChartWidget } from './ScatterChartWidget';
import { FunnelChartWidget } from './FunnelChartWidget';
import { KpiWidget } from './KpiWidget';
import { HeatmapWidget } from './HeatmapWidget';
import { TableWidget } from './TableWidget';

interface ChartRendererProps {
  records: DataRecord[];
  config: WidgetConfig;
  columns: ColumnMeta[];
  measures?: Measure[];
  onFilterSelect?: (dimension: string, value: string) => void;
}

export const ChartRenderer: React.FC<ChartRendererProps> = ({
  records,
  config,
  columns,
  measures = [],
  onFilterSelect,
}) => {
  const handleDimensionFilter = (val: string) => {
    if (onFilterSelect && config.dimension && config.dimension !== '__raw__') {
      // Do not apply raw categorical filter if date is bucketed (e.g. "Jan 2026" won't equal raw "2026-01-14")
      if (config.dateGranularity && config.dateGranularity !== 'raw') return;
      onFilterSelect(config.dimension, val);
    }
  };

  if (config.chartType === 'kpi') {
    return (
      <KpiWidget
        records={records}
        config={config}
        measures={measures}
        columns={columns}
      />
    );
  }

  if (config.chartType === 'heatmap') {
    return (
      <HeatmapWidget
        records={records}
        config={config}
        measures={measures}
        columns={columns}
        onFilterSelect={handleDimensionFilter}
      />
    );
  }

  const aggregatedData = aggregateWidgetData(records, config, measures, columns);

  switch (config.chartType) {
    case 'bar':
    case 'stacked_bar':
    case 'horizontal_bar':
      return (
        <BarChartWidget
          data={aggregatedData}
          config={config}
          columns={columns}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'line':
    case 'area':
      return (
        <LineAreaChartWidget
          data={aggregatedData}
          config={config}
          columns={columns}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'donut':
      return (
        <PieDonutWidget
          data={aggregatedData}
          config={config}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'radar':
      return (
        <RadarChartWidget
          data={aggregatedData}
          config={config}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'scatter':
      return (
        <ScatterChartWidget
          data={aggregatedData}
          config={config}
          columns={columns}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'funnel':
      return (
        <FunnelChartWidget
          data={aggregatedData}
          config={config}
          onFilterSelect={handleDimensionFilter}
        />
      );

    case 'table':
      return (
        <TableWidget
          data={aggregatedData}
          config={config}
          columns={columns}
          measures={measures}
          onFilterSelect={handleDimensionFilter}
        />
      );

    default:
      return (
        <BarChartWidget
          data={aggregatedData}
          config={config}
          columns={columns}
          onFilterSelect={handleDimensionFilter}
        />
      );
  }
};
