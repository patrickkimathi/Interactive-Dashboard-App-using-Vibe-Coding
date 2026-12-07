import { Dataset, WidgetConfig } from '../types/dashboard';

export type DashboardTemplateId =
  | 'executive'
  | 'trends'
  | 'category'
  | 'comparison';

export interface DashboardTemplateMeta {
  id: DashboardTemplateId;
  name: string;
  shortLabel: string;
  description: string;
}

export const DASHBOARD_TEMPLATES: DashboardTemplateMeta[] = [
  {
    id: 'executive',
    name: 'Executive Overview',
    shortLabel: 'Executive',
    description: 'Headline KPIs, top category bar chart, trend line, and summary table',
  },
  {
    id: 'trends',
    name: 'Trends Over Time',
    shortLabel: 'Trends',
    description: 'Time-series area & line charts with monthly granularity and period table',
  },
  {
    id: 'category',
    name: 'Category Breakdown',
    shortLabel: 'Categories',
    description: 'Ranked bars, share donut, multi-category comparison, and matrix table',
  },
  {
    id: 'comparison',
    name: 'Metric Comparison',
    shortLabel: 'Compare Metrics',
    description: 'Side-by-side KPIs, correlation scatter plot, and dual metric charts',
  },
];

/**
 * Generates a tailored, ready-to-read set of visuals for any dataset based on the chosen template.
 */
export function generateTemplateWidgets(
  dataset: Dataset,
  templateId: DashboardTemplateId
): WidgetConfig[] {
  const numCols = dataset.columns.filter((c) => c.type === 'number');
  const catCols = dataset.columns.filter(
    (c) => c.type === 'string' || c.type === 'boolean'
  );
  const dateCol = dataset.columns.find((c) => c.type === 'date');

  const m1 = numCols[0];
  const m2 = numCols[1];
  const m3 = numCols[2];

  const c1 = catCols[0];
  const c2 = catCols[1];

  const primaryMetric = m1?.key || '__count__';
  const primaryMetricLabel = m1?.label || 'Records';
  const primaryAgg = primaryMetric === '__count__' ? 'count' : 'sum';

  const primaryDim =
    c1?.key || dateCol?.key || dataset.columns[0]?.key || '';
  const primaryDimLabel =
    c1?.label || dateCol?.label || dataset.columns[0]?.label || 'Item';

  if (!primaryDim) return [];

  const fmt = (col?: typeof m1) => ({
    prefix: col?.isCurrency ? '$' : undefined,
    suffix: col?.isPercentage ? '%' : undefined,
  });

  const ts = Date.now();

  if (templateId === 'executive') {
    const widgets: WidgetConfig[] = [
      {
        id: `tpl_exec_kpi1_${ts}`,
        title: `Total ${primaryMetricLabel}`,
        chartType: 'kpi',
        colSpan: 4,
        dimension: primaryDim,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        ...fmt(m1),
      },
      {
        id: `tpl_exec_kpi2_${ts + 1}`,
        title: m2 ? `Total ${m2.label}` : `Average ${primaryMetricLabel}`,
        chartType: 'kpi',
        colSpan: 4,
        dimension: primaryDim,
        metric: m2 ? m2.key : primaryMetric,
        aggregation: m2 ? 'sum' : primaryMetric === '__count__' ? 'count' : 'avg',
        colorPalette: 'indigo',
        ...fmt(m2 || m1),
      },
      {
        id: `tpl_exec_kpi3_${ts + 2}`,
        title: m3 ? `Average ${m3.label}` : 'Total Records',
        chartType: 'kpi',
        colSpan: 4,
        dimension: primaryDim,
        metric: m3 ? m3.key : '__count__',
        aggregation: m3 ? 'avg' : 'count',
        colorPalette: 'emerald',
        ...fmt(m3),
      },
      {
        id: `tpl_exec_bar_${ts + 3}`,
        title: `${primaryMetricLabel} by ${primaryDimLabel}`,
        chartType: 'bar',
        colSpan: dateCol ? 6 : 8,
        dimension: primaryDim,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        sortBy: 'value_desc',
        limit: 10,
        showGrid: true,
        ...fmt(m1),
      },
    ];

    if (dateCol) {
      widgets.push({
        id: `tpl_exec_trend_${ts + 4}`,
        title: `${primaryMetricLabel} Over Time`,
        chartType: 'area',
        colSpan: 6,
        dimension: dateCol.key,
        dateGranularity: 'month',
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'indigo',
        sortBy: 'label_asc',
        showGrid: true,
        ...fmt(m1),
      });
    } else {
      widgets.push({
        id: `tpl_exec_donut_${ts + 4}`,
        title: `${primaryMetricLabel} Share`,
        chartType: 'donut',
        colSpan: 4,
        dimension: primaryDim,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        sortBy: 'value_desc',
        limit: 7,
        showLegend: true,
        ...fmt(m1),
      });
    }

    widgets.push({
      id: `tpl_exec_table_${ts + 5}`,
      title: `${primaryDimLabel} Summary Table`,
      chartType: 'table',
      colSpan: 12,
      dimension: primaryDim,
      metric: primaryMetric,
      aggregation: primaryAgg,
      colorPalette: 'monochrome',
      sortBy: 'value_desc',
      ...fmt(m1),
    });

    return widgets;
  }

  if (templateId === 'trends') {
    const timeKey = dateCol?.key || primaryDim;
    const timeLabel = dateCol?.label || primaryDimLabel;
    const widgets: WidgetConfig[] = [
      {
        id: `tpl_tr_kpi_${ts}`,
        title: `Total ${primaryMetricLabel}`,
        chartType: 'kpi',
        colSpan: 4,
        dimension: timeKey,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        ...fmt(m1),
      },
      {
        id: `tpl_tr_area_${ts + 1}`,
        title: `${primaryMetricLabel} Trend by ${timeLabel}`,
        chartType: 'area',
        colSpan: 8,
        dimension: timeKey,
        dateGranularity: dateCol ? 'month' : 'raw',
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        sortBy: dateCol ? 'label_asc' : 'value_desc',
        showGrid: true,
        ...fmt(m1),
      },
      {
        id: `tpl_tr_line_${ts + 2}`,
        title: m2
          ? `${m2.label} Trend by ${timeLabel}`
          : `Average ${primaryMetricLabel} by ${timeLabel}`,
        chartType: 'line',
        colSpan: 6,
        dimension: timeKey,
        dateGranularity: dateCol ? 'month' : 'raw',
        metric: m2 ? m2.key : primaryMetric,
        aggregation: m2 ? 'sum' : primaryMetric === '__count__' ? 'count' : 'avg',
        colorPalette: 'indigo',
        sortBy: dateCol ? 'label_asc' : 'value_desc',
        showGrid: true,
        ...fmt(m2 || m1),
      },
      {
        id: `tpl_tr_table_${ts + 3}`,
        title: `${timeLabel} Period Breakdown`,
        chartType: 'table',
        colSpan: 6,
        dimension: timeKey,
        dateGranularity: dateCol ? 'month' : 'raw',
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'monochrome',
        sortBy: dateCol ? 'label_asc' : 'value_desc',
        ...fmt(m1),
      },
    ];
    return widgets;
  }

  if (templateId === 'category') {
    const widgets: WidgetConfig[] = [
      {
        id: `tpl_cat_hbar_${ts}`,
        title: `Top ${primaryDimLabel} by ${primaryMetricLabel}`,
        chartType: 'horizontal_bar',
        colSpan: 8,
        dimension: primaryDim,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        sortBy: 'value_desc',
        limit: 10,
        showGrid: true,
        ...fmt(m1),
      },
      {
        id: `tpl_cat_donut_${ts + 1}`,
        title: `${primaryDimLabel} Share`,
        chartType: 'donut',
        colSpan: 4,
        dimension: primaryDim,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'mavennet',
        sortBy: 'value_desc',
        limit: 7,
        showLegend: true,
        ...fmt(m1),
      },
    ];

    if (c1 && c2) {
      widgets.push({
        id: `tpl_cat_stack_${ts + 2}`,
        title: `${primaryMetricLabel} by ${c1.label} & ${c2.label}`,
        chartType: 'stacked_bar',
        colSpan: 6,
        dimension: c1.key,
        secondaryDimension: c2.key,
        metric: primaryMetric,
        aggregation: primaryAgg,
        colorPalette: 'indigo',
        sortBy: 'value_desc',
        limit: 8,
        showGrid: true,
        showLegend: true,
        ...fmt(m1),
      });
    }

    widgets.push({
      id: `tpl_cat_table_${ts + 3}`,
      title: `${primaryDimLabel} Detail Breakdown`,
      chartType: 'table',
      colSpan: c1 && c2 ? 6 : 12,
      dimension: primaryDim,
      metric: primaryMetric,
      aggregation: primaryAgg,
      colorPalette: 'monochrome',
      sortBy: 'value_desc',
      ...fmt(m1),
    });

    return widgets;
  }

  // 'comparison' template
  const widgets: WidgetConfig[] = [
    {
      id: `tpl_cmp_kpi1_${ts}`,
      title: `Total ${primaryMetricLabel}`,
      chartType: 'kpi',
      colSpan: 6,
      dimension: primaryDim,
      metric: primaryMetric,
      aggregation: primaryAgg,
      colorPalette: 'mavennet',
      ...fmt(m1),
    },
    {
      id: `tpl_cmp_kpi2_${ts + 1}`,
      title: m2 ? `Total ${m2.label}` : `Max ${primaryMetricLabel}`,
      chartType: 'kpi',
      colSpan: 6,
      dimension: primaryDim,
      metric: m2 ? m2.key : primaryMetric,
      aggregation: m2 ? 'sum' : primaryMetric === '__count__' ? 'count' : 'max',
      colorPalette: 'indigo',
      ...fmt(m2 || m1),
    },
  ];

  if (m1 && m2) {
    widgets.push({
      id: `tpl_cmp_scatter_${ts + 2}`,
      title: `${m1.label} vs ${m2.label}`,
      chartType: 'scatter',
      colSpan: 6,
      dimension: primaryDim,
      xMetric: m1.key,
      metric: m2.key,
      zMetric: m3?.key,
      aggregation: 'avg',
      colorPalette: 'mavennet',
      showGrid: true,
      ...fmt(m2),
    });
    widgets.push({
      id: `tpl_cmp_bar2_${ts + 3}`,
      title: `${m2.label} by ${primaryDimLabel}`,
      chartType: 'bar',
      colSpan: 6,
      dimension: primaryDim,
      metric: m2.key,
      aggregation: 'sum',
      colorPalette: 'indigo',
      sortBy: 'value_desc',
      limit: 10,
      showGrid: true,
      ...fmt(m2),
    });
  } else {
    widgets.push({
      id: `tpl_cmp_bar1_${ts + 2}`,
      title: `${primaryMetricLabel} by ${primaryDimLabel}`,
      chartType: 'bar',
      colSpan: 6,
      dimension: primaryDim,
      metric: primaryMetric,
      aggregation: primaryAgg,
      colorPalette: 'mavennet',
      sortBy: 'value_desc',
      limit: 10,
      showGrid: true,
      ...fmt(m1),
    });
    widgets.push({
      id: `tpl_cmp_funnel_${ts + 3}`,
      title: `${primaryDimLabel} Ranking Funnel`,
      chartType: 'funnel',
      colSpan: 6,
      dimension: primaryDim,
      metric: primaryMetric,
      aggregation: primaryAgg,
      colorPalette: 'indigo',
      sortBy: 'value_desc',
      limit: 8,
      ...fmt(m1),
    });
  }

  return widgets;
}
