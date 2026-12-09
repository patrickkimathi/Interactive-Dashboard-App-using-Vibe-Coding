export type ColumnType = 'number' | 'string' | 'date' | 'boolean';

export interface ColumnMeta {
  key: string;
  label: string;
  type: ColumnType;
  uniqueValues?: string[];
  min?: number;
  max?: number;
  isCurrency?: boolean;
  isPercentage?: boolean;
  isCalculated?: boolean;
  formula?: string;
  isHidden?: boolean;
  defaultAggregation?: AggregationType | 'none';
}

export interface CalculatedField {
  id: string;
  key: string;
  label: string;
  formula: string;
  isCurrency?: boolean;
  isPercentage?: boolean;
}

export interface Measure {
  id: string;
  key: string;
  name: string;
  formula: string;
  format?: 'number' | 'currency' | 'percentage';
  description?: string;
  isHidden?: boolean;
}

export interface QueryParameter {
  id: string;
  name: string;
  type: 'text' | 'number' | 'date';
  currentValue: string;
  description?: string;
}

export interface DataCleaningOptions {
  trimWhitespace: boolean;
  removeDuplicates: boolean;
  fillEmptyNumbersWithZero: boolean;
}

export type DataRecord = Record<string, string | number | boolean | null | undefined>;

export type QueryStepType =
  | 'use_first_row_as_headers'
  | 'keep_top_rows'
  | 'remove_top_rows'
  | 'remove_bottom_rows'
  | 'remove_duplicates'
  | 'remove_blank_rows'
  | 'filter_rows'
  | 'sort_rows'
  | 'group_by'
  | 'remove_columns'
  | 'remove_other_columns'
  | 'rename_column'
  | 'reorder_column'
  | 'change_type'
  | 'replace_values'
  | 'fill_down'
  | 'fill_up'
  | 'text_transform'
  | 'number_transform'
  | 'date_extract'
  | 'split_column'
  | 'merge_columns'
  | 'unpivot_columns'
  | 'pivot_column'
  | 'transpose'
  | 'add_conditional_column'
  | 'add_index_column'
  | 'duplicate_column'
  | 'add_custom_column'
  | 'append_rows'
  | 'merge_lookup';

export interface QueryStep {
  id: string;
  type: QueryStepType;
  label: string;
  disabled?: boolean;
  params: Record<string, any>;
}

export interface Dataset {
  id: string;
  name: string;
  category: string;
  description: string;
  records: DataRecord[];
  columns: ColumnMeta[];
  sourceRecords?: DataRecord[];
  querySteps?: QueryStep[];
  queryParameters?: QueryParameter[];
  calculatedFields?: CalculatedField[];
  measures?: Measure[];
  defaultDateColumn?: string;
  defaultMetricColumn?: string;
  defaultDimensionColumn?: string;
}

export type ChartType =
  | 'kpi'
  | 'bar'
  | 'stacked_bar'
  | 'horizontal_bar'
  | 'line'
  | 'area'
  | 'donut'
  | 'scatter'
  | 'radar'
  | 'funnel'
  | 'heatmap'
  | 'table';

export type AggregationType = 'sum' | 'avg' | 'count' | 'max' | 'min' | 'median';

export type DateGranularity = 'raw' | 'day' | 'week' | 'month' | 'quarter' | 'year';

export type PaletteName = 'mavennet' | 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'monochrome';

export interface WidgetConfig {
  id: string;
  title: string;
  description?: string;
  chartType: ChartType;
  colSpan: 4 | 6 | 8 | 12;
  /** Freeform canvas geometry in pixels */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  zIndex?: number;
  lockAspectRatio?: boolean;
  dimension: string;
  secondaryDimension?: string;
  metric: string;
  xMetric?: string;
  zMetric?: string;
  dateGranularity?: DateGranularity;
  aggregation: AggregationType;
  colorPalette: PaletteName;
  limit?: number;
  sortBy?: 'value_desc' | 'value_asc' | 'label_asc';
  showGrid?: boolean;
  showLegend?: boolean;
  prefix?: string;
  suffix?: string;
  benchmarkGoal?: number;
}

export interface ReportPage {
  id: string;
  name: string;
  widgets: WidgetConfig[];
}

export type WorkspaceView = 'report' | 'table' | 'model';
export type RibbonTab = 'home' | 'insert' | 'modeling' | 'view' | 'export';

export interface DateFilter {
  preset: 'all' | '30d' | '90d' | 'ytd' | 'custom';
  startDate?: string;
  endDate?: string;
}

export interface MetricRangeFilter {
  min?: number;
  max?: number;
}

export interface GlobalFilterState {
  dateRange: DateFilter;
  categorical: Record<string, string[]>;
  metricRanges: Record<string, MetricRangeFilter>;
  searchQuery: string;
}

export interface AggregatedDataPoint {
  label: string;
  sortKey?: string;
  value: number;
  xValue?: number;
  zValue?: number;
  secondaryLabel?: string;
  count: number;
  rawRecords?: DataRecord[];
  [seriesKey: string]: any;
}
