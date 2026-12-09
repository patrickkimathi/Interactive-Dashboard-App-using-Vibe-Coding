import JSZip from 'jszip';
import {
  Dataset,
  ReportPage,
  WidgetConfig,
  ColumnMeta,
  DataRecord,
  ChartType,
  AggregationType,
  Measure,
} from '../types/dashboard';
import { sanitizeFileName } from './projectFileUtils';
import { inferColumns } from './dataEngine';
import { formatStepFormula } from './powerQueryEngine';

export interface PowerBIExportOptions {
  projectName: string;
  dataset: Dataset | null;
  pages: ReportPage[];
}

export interface ParsedPowerBIImport {
  projectName: string;
  dataset: Dataset | null;
  pages: ReportPage[];
}

/**
 * Encodes a string as UTF-16LE WITHOUT BOM — the exact binary encoding
 * required by Microsoft Power BI Desktop for DataModelSchema, Report/Layout,
 * Version, Settings, and Metadata inside .pbit packages.
 */
function encodeUtf16LeNoBom(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[i * 2] = code & 0xff;
    bytes[i * 2 + 1] = (code >> 8) & 0xff;
  }
  return bytes;
}

/**
 * Decodes either UTF-16LE (with or without BOM) or UTF-8 bytes cleanly.
 */
function decodePowerBIText(bytes: Uint8Array): string {
  if (bytes.length >= 2) {
    // Explicit UTF-16LE BOM
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.slice(2));
    }
    // Explicit UTF-8 BOM
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.slice(3));
    }
    // Heuristic for UTF-16LE without BOM: ASCII JSON/Version starts with '{' (0x7B, 0x00) or digit (0x31, 0x00)
    if (bytes[1] === 0x00 && bytes[0] !== 0x00) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Chunk-safe UTF-8 string -> Base64 encoder (handles Unicode & large tables safely).
 */
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function sanitizePowerBIName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|[\]'\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function escapeMString(val: string): string {
  return val.replace(/"/g, '""');
}

function formatMColumnIdent(name: string): string {
  return `#"${escapeMString(name)}"`;
}

function randomHex(len: number): string {
  let out = '';
  const chars = '0123456789abcdef';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * 16)];
  }
  return out;
}

function normalizeDateForPowerBI(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  const str = String(val).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Maps internal ColumnMeta array to unique, Power BI-safe display column names.
 */
function buildColumnNameMap(columns: ColumnMeta[]): {
  keyToPbiName: Map<string, string>;
  orderedCols: Array<ColumnMeta & { pbiName: string }>;
} {
  const used = new Set<string>();
  const keyToPbiName = new Map<string, string>();
  const orderedCols: Array<ColumnMeta & { pbiName: string }> = [];

  for (const col of columns) {
    const base = sanitizePowerBIName(col.label || col.key, col.key || 'Column');
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base} ${suffix++}`;
    }
    used.add(candidate.toLowerCase());
    keyToPbiName.set(col.key, candidate);
    orderedCols.push({ ...col, pbiName: candidate });
  }

  return { keyToPbiName, orderedCols };
}

/**
 * Converts a Mavennet calculated field expression to a valid DAX calculated column expression.
 * Returns null if the expression contains unsupported constructs (in which case it is exported
 * as a materialized source column so Power BI Desktop always opens cleanly).
 */
function tryConvertFormulaToDAX(
  formula: string,
  tableName: string,
  keyToPbiName: Map<string, string>
): string | null {
  if (!formula || !formula.trim()) return null;
  let dax = formula.trim();

  // Replace [colKey] references with 'TableName'[PbiColName]
  const refRegex = /\[([^\]]+)\]/g;
  let allValid = true;
  dax = dax.replace(refRegex, (_match, colKey: string) => {
    const pbiName = keyToPbiName.get(colKey.trim());
    if (!pbiName) {
      allValid = false;
      return `[${colKey}]`;
    }
    return `'${tableName}'[${pbiName}]`;
  });

  if (!allValid) return null;

  // Reject JS-specific operators that aren't valid DAX
  if (/(\?\?|===|!==|=>|\bMath\.|\bNumber\(|\bString\()/.test(dax)) {
    return null;
  }

  // Normalize common function casing to DAX
  dax = dax
    .replace(/\babs\s*\(/gi, 'ABS(')
    .replace(/\bround\s*\(/gi, 'ROUND(')
    .replace(/\bsqrt\s*\(/gi, 'SQRT(')
    .replace(/\bmin\s*\(/gi, 'MIN(')
    .replace(/\bmax\s*\(/gi, 'MAX(')
    .replace(/\bif\s*\(/gi, 'IF(');

  return dax;
}

/**
 * Generates a valid Power Query M script embedding all rows via Json.Document + Binary.FromText
 * so Microsoft Power BI Desktop loads the dataset immediately without external file path errors.
 */
function buildPowerQueryMExpression(
  sourceColumns: Array<ColumnMeta & { pbiName: string }>,
  records: DataRecord[],
  dataset: Dataset
): string[] {
  const rows2D: Array<Array<string | null>> = records.map((rec) =>
    sourceColumns.map((col) => {
      const val = rec[col.key];
      if (val === null || val === undefined || val === '') return null;
      if (col.type === 'date') {
        return normalizeDateForPowerBI(val);
      }
      if (col.type === 'number') {
        const num = Number(val);
        return Number.isFinite(num) ? String(num) : null;
      }
      if (col.type === 'boolean') {
        if (typeof val === 'boolean') return val ? 'true' : 'false';
        const lower = String(val).trim().toLowerCase();
        if (lower === 'true' || lower === '1' || lower === 'yes') return 'true';
        if (lower === 'false' || lower === '0' || lower === 'no') return 'false';
        return null;
      }
      return String(val);
    })
  );

  const jsonPayload = JSON.stringify(rows2D);
  const base64Payload = utf8ToBase64(jsonPayload);

  const tableTypeFields = sourceColumns
    .map((c) => `${formatMColumnIdent(c.pbiName)} = _t`)
    .join(', ');

  const transformPairs = sourceColumns
    .map((c) => {
      const mType =
        c.type === 'number'
          ? 'type number'
          : c.type === 'date'
          ? 'type date'
          : c.type === 'boolean'
          ? 'type logical'
          : 'type text';
      return `{"${escapeMString(c.pbiName)}", ${mType}}`;
    })
    .join(', ');

  const lines: string[] = [];

  // Document applied Mavennet Power Query steps as comments in the M script
  if (dataset.querySteps && dataset.querySteps.length > 0) {
    lines.push('// Generated by Mavennet Data Studio (Power BI Compatible)');
    dataset.querySteps
      .filter((s) => !s.disabled)
      .forEach((step, idx) => {
        lines.push(`// Step ${idx + 1}: ${step.label} — ${formatStepFormula(step)}`);
      });
  }

  lines.push('let');
  lines.push(
    `    Source = Table.FromRows(Json.Document(Binary.FromText("${base64Payload}", BinaryEncoding.Base64)), let _t = ((type nullable text) meta [Serialized.Text = true]) in type table [${tableTypeFields}]),`
  );
  lines.push(
    `    #"Changed Type" = Table.TransformColumnTypes(Source, {${transformPairs}}, "en-US")`
  );
  lines.push('in');
  lines.push('    #"Changed Type"');

  return lines;
}

/**
 * Generates the TMSL DataModelSchema JSON (used as DataModelSchema in .pbit and model.bim in .pbip).
 */
function buildDataModelSchema(
  projectName: string,
  dataset: Dataset | null
): {
  schema: Record<string, unknown>;
  tableName: string;
  keyToPbiName: Map<string, string>;
  orderedCols: Array<ColumnMeta & { pbiName: string }>;
} {
  const tableName = sanitizePowerBIName(dataset?.name || projectName, 'Data');

  if (!dataset || dataset.columns.length === 0) {
    const emptySchema = {
      name: sanitizePowerBIName(projectName, 'SemanticModel'),
      compatibilityLevel: 1550,
      model: {
        culture: 'en-US',
        dataAccessOptions: {
          legacyRedirects: true,
          returnErrorValuesAsNull: true,
        },
        defaultPowerBIDataSourceVersion: 'powerBI_V3',
        sourceQueryCulture: 'en-US',
        tables: [],
        annotations: [
          { name: 'PBIDesktopVersion', value: '2.128.751.0 (24.04)' },
          { name: '__PBI_TimeIntelligenceEnabled', value: '0' },
          { name: 'MavennetSource', value: 'Mavennet Data Studio' },
        ],
      },
    };
    return {
      schema: emptySchema,
      tableName,
      keyToPbiName: new Map(),
      orderedCols: [],
    };
  }

  const { keyToPbiName, orderedCols } = buildColumnNameMap(dataset.columns);
  const calcFieldMap = new Map(
    (dataset.calculatedFields || []).map((cf) => [cf.key, cf])
  );

  // Determine which calculated columns can be safely exported as native DAX calculated columns
  const daxExprByKey = new Map<string, string>();
  for (const col of orderedCols) {
    if (col.isCalculated) {
      const cf = calcFieldMap.get(col.key);
      if (cf) {
        const dax = tryConvertFormulaToDAX(cf.formula, tableName, keyToPbiName);
        if (dax) {
          daxExprByKey.set(col.key, dax);
        }
      }
    }
  }

  // Columns embedded in the M partition (all base columns + any calculated column that couldn't be safely converted to DAX)
  const sourceColumns = orderedCols.filter((c) => !daxExprByKey.has(c.key));
  const mExpression = buildPowerQueryMExpression(
    sourceColumns,
    dataset.records,
    dataset
  );

  const tmslColumns = orderedCols.map((col) => {
    const dataType =
      col.type === 'number'
        ? 'double'
        : col.type === 'date'
        ? 'dateTime'
        : col.type === 'boolean'
        ? 'boolean'
        : 'string';

    const formatString = col.isCurrency
      ? '$#,0.00'
      : col.isPercentage
      ? '0.0%'
      : col.type === 'date'
      ? 'Short Date'
      : undefined;

    const daxExpr = daxExprByKey.get(col.key);
    if (daxExpr) {
      return {
        type: 'calculated',
        name: col.pbiName,
        dataType,
        isDataTypeInferred: true,
        expression: daxExpr,
        summarizeBy: col.type === 'number' ? 'sum' : 'none',
        ...(formatString ? { formatString } : {}),
      };
    }

    return {
      name: col.pbiName,
      dataType,
      sourceColumn: col.pbiName,
      summarizeBy: col.type === 'number' ? 'sum' : 'none',
      ...(formatString ? { formatString } : {}),
    };
  });

  const tmslMeasures = (dataset.measures || []).map((m) => {
    // Translate [colKey] references inside measure DAX formula to 'TableName'[PbiColName]
    let daxExpr = m.formula.trim();
    daxExpr = daxExpr.replace(/\bALL_SUM\s*\(\s*\[([^\]]+)\]\s*\)/gi, (_match, colKey: string) => {
      const pbiName = keyToPbiName.get(colKey.trim()) || colKey.trim();
      return `CALCULATE(SUM('${tableName}'[${pbiName}]), ALL('${tableName}'))`;
    });
    daxExpr = daxExpr.replace(/\bALL_COUNTROWS\s*\(\s*\)/gi, `CALCULATE(COUNTROWS('${tableName}'), ALL('${tableName}'))`);
    daxExpr = daxExpr.replace(/\bCOUNTROWS\s*\(\s*\)/gi, `COUNTROWS('${tableName}')`);
    daxExpr = daxExpr.replace(/\[([^\]]+)\]/g, (_match, ref: string) => {
      const pbiName = keyToPbiName.get(ref.trim());
      if (pbiName) return `'${tableName}'[${pbiName}]`;
      return `[${ref.trim()}]`;
    });

    const formatString =
      m.format === 'currency'
        ? '$#,0.00'
        : m.format === 'percentage'
        ? '0.0%'
        : '#,0.##';

    return {
      name: sanitizePowerBIName(m.name, 'Measure'),
      expression: daxExpr,
      formatString,
      ...(m.description ? { description: m.description } : {}),
      ...(m.isHidden ? { isHidden: true } : {}),
    };
  });

  const schema = {
    name: sanitizePowerBIName(projectName, 'SemanticModel'),
    compatibilityLevel: 1550,
    model: {
      culture: 'en-US',
      dataAccessOptions: {
        legacyRedirects: true,
        returnErrorValuesAsNull: true,
      },
      defaultPowerBIDataSourceVersion: 'powerBI_V3',
      sourceQueryCulture: 'en-US',
      tables: [
        {
          name: tableName,
          columns: tmslColumns,
          ...(tmslMeasures.length > 0 ? { measures: tmslMeasures } : {}),
          partitions: [
            {
              name: 'Partition',
              mode: 'import',
              source: {
                type: 'm',
                expression: mExpression,
              },
            },
          ],
          annotations: [{ name: 'PBI_ResultType', value: 'Table' }],
        },
      ],
      annotations: [
        { name: 'PBIDesktopVersion', value: '2.128.751.0 (24.04)' },
        { name: 'PBI_QueryOrder', value: JSON.stringify([tableName]) },
        { name: '__PBI_TimeIntelligenceEnabled', value: '0' },
        { name: 'MavennetSource', value: 'Mavennet Data Studio' },
      ],
    },
  };

  return { schema, tableName, keyToPbiName, orderedCols };
}

function mapAggregationToPowerBIFn(agg: AggregationType): number {
  switch (agg) {
    case 'sum':
      return 0;
    case 'avg':
      return 1;
    case 'min':
      return 3;
    case 'max':
      return 4;
    case 'median':
      return 6;
    case 'count':
    default:
      return 5;
  }
}

function mapAggregationName(agg: AggregationType): string {
  switch (agg) {
    case 'sum':
      return 'Sum';
    case 'avg':
      return 'Avg';
    case 'min':
      return 'Min';
    case 'max':
      return 'Max';
    case 'median':
      return 'Median';
    case 'count':
    default:
      return 'CountNonNull';
  }
}

function mapChartTypeToPowerBIVisual(chartType: ChartType): string {
  switch (chartType) {
    case 'bar':
      return 'clusteredColumnChart';
    case 'stacked_bar':
      return 'stackedColumnChart';
    case 'horizontal_bar':
      return 'clusteredBarChart';
    case 'line':
      return 'lineChart';
    case 'area':
      return 'areaChart';
    case 'donut':
      return 'donutChart';
    case 'scatter':
      return 'scatterChart';
    case 'funnel':
      return 'funnel';
    case 'heatmap':
      return 'pivotTable';
    case 'kpi':
      return 'card';
    case 'table':
      return 'tableEx';
    case 'radar':
    default:
      return 'clusteredColumnChart';
  }
}

function buildColumnSelect(
  alias: string,
  tableName: string,
  colName: string
) {
  return {
    Column: {
      Expression: { SourceRef: { Source: alias } },
      Property: colName,
    },
    Name: `${tableName}.${colName}`,
    NativeReferenceName: colName,
  };
}

function buildAggSelect(
  alias: string,
  tableName: string,
  colName: string,
  agg: AggregationType
) {
  const fnCode = mapAggregationToPowerBIFn(agg);
  const fnName = mapAggregationName(agg);
  return {
    Aggregation: {
      Expression: {
        Column: {
          Expression: { SourceRef: { Source: alias } },
          Property: colName,
        },
      },
      Function: fnCode,
    },
    Name: `${fnName}(${tableName}.${colName})`,
    NativeReferenceName: `${fnName} of ${colName}`,
  };
}

function buildMeasureSelect(
  alias: string,
  tableName: string,
  measureName: string
) {
  return {
    Measure: {
      Expression: { SourceRef: { Source: alias } },
      Property: measureName,
    },
    Name: `${tableName}.${measureName}`,
    NativeReferenceName: measureName,
  };
}

/**
 * Converts a single Mavennet widget to a valid Power BI visualContainer entry.
 */
function buildPowerBIVisualContainer(params: {
  widget: WidgetConfig;
  tableName: string;
  keyToPbiName: Map<string, string>;
  orderedCols: Array<ColumnMeta & { pbiName: string }>;
  measures?: Measure[];
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}): Record<string, unknown> {
  const {
    widget,
    tableName,
    keyToPbiName,
    orderedCols,
    measures = [],
    x,
    y,
    width,
    height,
    zIndex,
  } = params;

  const alias = 't';
  const visualName = randomHex(20);
  const visualType = mapChartTypeToPowerBIVisual(widget.chartType);

  const fallbackDimCol =
    orderedCols.find((c) => c.type === 'string' || c.type === 'date')?.pbiName ||
    orderedCols[0]?.pbiName;
  const fallbackNumCol =
    orderedCols.find((c) => c.type === 'number')?.pbiName ||
    orderedCols[0]?.pbiName;

  const dimCol = keyToPbiName.get(widget.dimension) || fallbackDimCol;
  const secDimCol = widget.secondaryDimension
    ? keyToPbiName.get(widget.secondaryDimension)
    : undefined;

  const matchedMeasure = measures.find((m) => m.key === widget.metric);
  const measurePbiName = matchedMeasure
    ? sanitizePowerBIName(matchedMeasure.name, 'Measure')
    : undefined;

  const isRowCount = widget.metric === '__count__';
  const metricCol = isRowCount
    ? dimCol || fallbackNumCol
    : keyToPbiName.get(widget.metric) || fallbackNumCol;
  const metricAgg: AggregationType = isRowCount ? 'count' : widget.aggregation;

  const makePrimaryMetricSelect = () =>
    measurePbiName
      ? buildMeasureSelect(alias, tableName, measurePbiName)
      : buildAggSelect(alias, tableName, metricCol!, metricAgg);

  const projections: Record<string, Array<{ queryRef: string; active?: boolean }>> = {};
  const selects: Array<Record<string, unknown>> = [];

  if (orderedCols.length > 0 && (metricCol || measurePbiName)) {
    if (visualType === 'card') {
      const mSel = makePrimaryMetricSelect();
      selects.push(mSel);
      projections.Values = [{ queryRef: mSel.Name }];
    } else if (visualType === 'tableEx') {
      const tableCols = orderedCols.slice(0, 8);
      projections.Values = [];
      for (const col of tableCols) {
        const sel = buildColumnSelect(alias, tableName, col.pbiName);
        selects.push(sel);
        projections.Values.push({ queryRef: sel.Name });
      }
      if (measurePbiName) {
        const mSel = buildMeasureSelect(alias, tableName, measurePbiName);
        selects.push(mSel);
        projections.Values.push({ queryRef: mSel.Name });
      }
    } else if (visualType === 'scatterChart') {
      const xCol =
        (widget.xMetric ? keyToPbiName.get(widget.xMetric) : undefined) ||
        fallbackNumCol;
      if (dimCol) {
        const dSel = buildColumnSelect(alias, tableName, dimCol);
        selects.push(dSel);
        projections.Category = [{ queryRef: dSel.Name, active: true }];
      }
      if (xCol) {
        const xSel = buildAggSelect(alias, tableName, xCol, metricAgg);
        selects.push(xSel);
        projections.X = [{ queryRef: xSel.Name }];
      }
      const ySel = makePrimaryMetricSelect();
      selects.push(ySel);
      projections.Y = [{ queryRef: ySel.Name }];
      if (widget.zMetric) {
        const zCol = keyToPbiName.get(widget.zMetric);
        if (zCol) {
          const zSel = buildAggSelect(alias, tableName, zCol, metricAgg);
          selects.push(zSel);
          projections.Size = [{ queryRef: zSel.Name }];
        }
      }
    } else if (visualType === 'pivotTable') {
      if (dimCol) {
        const rSel = buildColumnSelect(alias, tableName, dimCol);
        selects.push(rSel);
        projections.Rows = [{ queryRef: rSel.Name, active: true }];
      }
      if (secDimCol && secDimCol !== dimCol) {
        const cSel = buildColumnSelect(alias, tableName, secDimCol);
        selects.push(cSel);
        projections.Columns = [{ queryRef: cSel.Name, active: true }];
      }
      const vSel = makePrimaryMetricSelect();
      selects.push(vSel);
      projections.Values = [{ queryRef: vSel.Name }];
    } else {
      // Bar / Column / Stacked / Line / Area / Donut / Funnel
      if (dimCol) {
        const cSel = buildColumnSelect(alias, tableName, dimCol);
        selects.push(cSel);
        projections.Category = [{ queryRef: cSel.Name, active: true }];
      }
      if (visualType === 'stackedColumnChart' && secDimCol && secDimCol !== dimCol) {
        const sSel = buildColumnSelect(alias, tableName, secDimCol);
        selects.push(sSel);
        projections.Series = [{ queryRef: sSel.Name, active: true }];
      }
      const ySel = makePrimaryMetricSelect();
      selects.push(ySel);
      projections.Y = [{ queryRef: ySel.Name }];
    }
  }

  const escapedTitle = widget.title.replace(/'/g, "''");

  const singleVisual: Record<string, unknown> = {
    visualType,
    projections,
    prototypeQuery: {
      Version: 2,
      From: orderedCols.length > 0 ? [{ Name: alias, Entity: tableName, Type: 0 }] : [],
      Select: selects,
    },
    drillFilterOtherVisuals: true,
    vcObjects: {
      title: [
        {
          properties: {
            show: { expr: { Literal: { Value: 'true' } } },
            text: { expr: { Literal: { Value: `'${escapedTitle}'` } } },
          },
        },
      ],
    },
  };

  const containerConfig = {
    name: visualName,
    layouts: [
      {
        id: 0,
        position: {
          x,
          y,
          z: zIndex * 1000,
          width,
          height,
          tabOrder: zIndex * 1000,
        },
      },
    ],
    singleVisual,
  };

  return {
    x,
    y,
    z: zIndex * 1000,
    width,
    height,
    config: JSON.stringify(containerConfig),
    filters: '[]',
    tabOrder: zIndex * 1000,
  };
}

/**
 * Generates Mavennet's brand Power BI Theme JSON (base theme compatible with Power BI Desktop).
 */
function buildMavennetPowerBITheme(): Record<string, unknown> {
  return {
    name: 'Mavennet Data Studio',
    dataColors: [
      '#E05E10',
      '#1D4ED8',
      '#107C10',
      '#F59E0B',
      '#0E7490',
      '#7C3AED',
      '#C2410C',
      '#2563EB',
    ],
    background: '#FFFFFF',
    foreground: '#252423',
    tableAccent: '#E05E10',
    good: '#107C10',
    neutral: '#E05E10',
    bad: '#A4262C',
    visualStyles: {
      '*': {
        '*': {
          background: [{ color: { solid: { color: '#FFFFFF' } }, transparency: 0 }],
          border: [
            {
              show: true,
              color: { solid: { color: '#E1DFDD' } },
              radius: 4,
            },
          ],
          title: [
            {
              fontColor: { solid: { color: '#252423' } },
              fontSize: 12,
              bold: true,
            },
          ],
        },
      },
    },
  };
}

/**
 * Generates the Power BI Report/Layout JSON (used as Report/Layout in .pbit and report.json in .pbip).
 */
function buildReportLayout(
  pages: ReportPage[],
  tableName: string,
  keyToPbiName: Map<string, string>,
  orderedCols: Array<ColumnMeta & { pbiName: string }>,
  measures: Measure[] = []
): Record<string, unknown> {
  const safePages =
    pages.length > 0 ? pages : [{ id: 'page_1', name: 'Page 1', widgets: [] }];

  const CANVAS_WIDTH = 1280;
  const PADDING = 16;
  const GAP = 14;
  const USABLE_WIDTH = CANVAS_WIDTH - PADDING * 2;

  const sections = safePages.map((page, pageIdx) => {
    const visualContainers: Array<Record<string, unknown>> = [];

    let curCol = 0; // 0..12
    let curY = PADDING;
    let rowMaxHeight = 0;
    let maxBottom = 0;

    page.widgets.forEach((widget, wIdx) => {
      const hasCustomGeom =
        typeof widget.x === 'number' &&
        typeof widget.y === 'number' &&
        typeof widget.width === 'number' &&
        widget.width > 0 &&
        typeof widget.height === 'number' &&
        widget.height > 0;

      let x: number;
      let y: number;
      let width: number;
      let height: number;

      if (hasCustomGeom) {
        x = Math.round(PADDING + (widget.x as number));
        y = Math.round(PADDING + (widget.y as number));
        width = Math.round(widget.width as number);
        height = Math.round(widget.height as number);
      } else {
        const span = Math.min(12, Math.max(3, widget.colSpan || 6));
        if (curCol + span > 12) {
          curY += rowMaxHeight + GAP;
          curCol = 0;
          rowMaxHeight = 0;
        }

        const colUnit = (USABLE_WIDTH - GAP * 11) / 12;
        x = Math.round(PADDING + curCol * (colUnit + GAP));
        y = curY;
        width = Math.round(span * colUnit + (span - 1) * GAP);
        height =
          widget.chartType === 'kpi'
            ? 124
            : widget.chartType === 'table'
            ? 280
            : 268;

        curCol += span;
        rowMaxHeight = Math.max(rowMaxHeight, height);
      }

      maxBottom = Math.max(maxBottom, y + height);

      visualContainers.push(
        buildPowerBIVisualContainer({
          widget,
          tableName,
          keyToPbiName,
          orderedCols,
          measures,
          x,
          y,
          width,
          height,
          zIndex: typeof widget.zIndex === 'number' ? widget.zIndex : wIdx,
        })
      );
    });

    const requiredHeight = Math.max(720, Math.max(curY + rowMaxHeight, maxBottom) + PADDING);

    return {
      id: pageIdx,
      name: `ReportSection${randomHex(12)}`,
      displayName: page.name || `Page ${pageIdx + 1}`,
      filters: '[]',
      ordinal: pageIdx,
      visualContainers,
      config: '{}',
      displayOption: 1,
      width: CANVAS_WIDTH,
      height: requiredHeight,
    };
  });

  const reportConfig = {
    version: '5.53',
    themeCollection: {
      baseTheme: {
        name: 'CY24SU06',
        version: '5.53',
        type: 2,
      },
    },
    activeSectionIndex: 0,
    defaultDrillFilterOtherVisuals: true,
    settings: {
      useNewFilterPaneExperience: true,
      allowChangeFilterTypes: true,
    },
  };

  return {
    id: 0,
    resourcePackages: [
      {
        resourcePackage: {
          disabled: false,
          items: [
            {
              name: 'CY24SU06',
              path: 'BaseThemes/CY24SU06.json',
              type: 202,
            },
          ],
          name: 'SharedResources',
          type: 2,
        },
      },
    ],
    sections,
    config: JSON.stringify(reportConfig),
    layoutOptimization: 0,
  };
}

/**
 * Builds a genuine Microsoft Power BI Template (.pbit) Blob ready to double-click
 * or open via File -> Open report in Microsoft Power BI Desktop.
 */
export async function buildPowerBITemplateBlob(
  options: PowerBIExportOptions
): Promise<Blob> {
  const { projectName, dataset, pages } = options;
  const { schema, tableName, keyToPbiName, orderedCols } = buildDataModelSchema(
    projectName,
    dataset
  );
  const reportLayout = buildReportLayout(pages, tableName, keyToPbiName, orderedCols, dataset?.measures || []);
  const baseThemeJson = JSON.stringify(buildMavennetPowerBITheme());

  const contentTypesXml = `<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="" /><Override PartName="/Version" ContentType="" /><Override PartName="/DataModelSchema" ContentType="" /><Override PartName="/Report/Layout" ContentType="" /><Override PartName="/Settings" ContentType="" /><Override PartName="/Metadata" ContentType="" /><Override PartName="/Connections" ContentType="" /></Types>`;

  const settingsJson = JSON.stringify({
    Version: 4,
    ReportSettings: {},
    QueriesSettings: {
      Version: '2.128.751.0',
      TypeDetectionEnabled: true,
      RelationshipImportEnabled: true,
    },
  });

  const metadataJson = JSON.stringify({
    Version: 5,
    AutoCreatedRelationships: [],
    FileDescription: `Exported from Mavennet Data Studio (${projectName})`,
    CreatedFrom: 'Cloud',
    CreatedFromRelease: '2024.04',
  });

  const connectionsJson = JSON.stringify({
    Version: 1,
    RemoteArtifacts: [],
  });

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('Version', encodeUtf16LeNoBom('1.28'));
  zip.file('DataModelSchema', encodeUtf16LeNoBom(JSON.stringify(schema)));
  zip.file('Report/Layout', encodeUtf16LeNoBom(JSON.stringify(reportLayout)));
  zip.file('Settings', encodeUtf16LeNoBom(settingsJson));
  zip.file('Metadata', encodeUtf16LeNoBom(metadataJson));
  zip.file('Connections', connectionsJson);
  zip.file(
    'Report/StaticResources/SharedResources/BaseThemes/CY24SU06.json',
    baseThemeJson
  );

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: 'application/octet-stream',
  });
}

/**
 * Builds a Microsoft Power BI Project (.pbip) ZIP archive using Microsoft's official
 * open-text Power BI Project folder structure (*.pbip + *.SemanticModel + *.Report).
 */
export async function buildPowerBIProjectZipBlob(
  options: PowerBIExportOptions
): Promise<Blob> {
  const { projectName, dataset, pages } = options;
  const safeBase = sanitizeFileName(projectName);
  const { schema, tableName, keyToPbiName, orderedCols } = buildDataModelSchema(
    projectName,
    dataset
  );
  const reportLayout = buildReportLayout(pages, tableName, keyToPbiName, orderedCols, dataset?.measures || []);
  const baseThemeJson = JSON.stringify(buildMavennetPowerBITheme(), null, 2);

  const pbipRoot = {
    version: '1.0',
    artifacts: [
      {
        report: {
          path: `${safeBase}.Report`,
        },
      },
    ],
    settings: {
      enableAutoRecovery: true,
    },
  };

  const definitionPbism = {
    version: '1.0',
    settings: {},
  };

  const definitionPbir = {
    version: '4.0',
    datasetReference: {
      byPath: {
        path: `../${safeBase}.SemanticModel`,
      },
      byConnection: null,
    },
  };

  const zip = new JSZip();
  const rootFolder = zip.folder(safeBase)!;

  rootFolder.file(`${safeBase}.pbip`, JSON.stringify(pbipRoot, null, 2));

  // SemanticModel folder
  const modelFolder = rootFolder.folder(`${safeBase}.SemanticModel`)!;
  modelFolder.file('definition.pbism', JSON.stringify(definitionPbism, null, 2));
  modelFolder.file('model.bim', JSON.stringify(schema, null, 2));

  // Report folder
  const reportFolder = rootFolder.folder(`${safeBase}.Report`)!;
  reportFolder.file('definition.pbir', JSON.stringify(definitionPbir, null, 2));
  reportFolder.file('report.json', JSON.stringify(reportLayout, null, 2));
  reportFolder.file(
    'StaticResources/SharedResources/BaseThemes/CY24SU06.json',
    baseThemeJson
  );

  // Include a clean CSV backup of the dataset inside the project folder
  if (dataset && dataset.records.length > 0) {
    const headers = orderedCols.map((c) => c.pbiName);
    const csvLines = [
      headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','),
      ...dataset.records.map((rec) =>
        orderedCols
          .map((c) => {
            const val = rec[c.key];
            if (val === null || val === undefined) return '';
            const s = String(val);
            return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      ),
    ];
    rootFolder.file(`${safeBase}_Data.csv`, csvLines.join('\r\n'));
  }

  const readme = [
    `${projectName} — Power BI Project (.pbip)`,
    `Exported from Mavennet Data Studio`,
    '',
    'How to open in Microsoft Power BI Desktop:',
    '1. Extract (unzip) this entire folder to your computer.',
    `2. Double-click "${safeBase}.pbip" (or open Power BI Desktop -> File -> Open report -> select "${safeBase}.pbip").`,
    '3. Click "Refresh" if prompted — all data, column types, DAX formulas, and visuals are embedded.',
    '4. Press Ctrl+S inside Power BI Desktop if you also want a single binary .pbix copy.',
  ].join('\r\n');
  rootFolder.file('README.txt', readme);

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: 'application/zip',
  });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Generates and downloads a Power BI Template (.pbit) file.
 */
export async function downloadPowerBITemplate(
  options: PowerBIExportOptions
): Promise<boolean> {
  try {
    const blob = await buildPowerBITemplateBlob(options);
    const fileName = `${sanitizeFileName(options.projectName)}.pbit`;
    triggerBlobDownload(blob, fileName);
    return true;
  } catch (err) {
    console.error('Failed to generate Power BI Template (.pbit):', err);
    return false;
  }
}

/**
 * Generates and downloads a Power BI Project (.pbip) ZIP archive.
 */
export async function downloadPowerBIProjectZip(
  options: PowerBIExportOptions
): Promise<boolean> {
  try {
    const blob = await buildPowerBIProjectZipBlob(options);
    const fileName = `${sanitizeFileName(options.projectName)}.pbip.zip`;
    triggerBlobDownload(blob, fileName);
    return true;
  } catch (err) {
    console.error('Failed to generate Power BI Project (.pbip.zip):', err);
    return false;
  }
}

function reverseMapPowerBIVisualType(pbiType: string): ChartType {
  switch (pbiType) {
    case 'clusteredColumnChart':
      return 'bar';
    case 'stackedColumnChart':
    case 'hundredPercentStackedColumnChart':
      return 'stacked_bar';
    case 'clusteredBarChart':
    case 'stackedBarChart':
      return 'horizontal_bar';
    case 'lineChart':
      return 'line';
    case 'areaChart':
    case 'stackedAreaChart':
      return 'area';
    case 'donutChart':
    case 'pieChart':
      return 'donut';
    case 'scatterChart':
      return 'scatter';
    case 'funnel':
      return 'funnel';
    case 'pivotTable':
      return 'heatmap';
    case 'card':
    case 'kpi':
      return 'kpi';
    case 'tableEx':
      return 'table';
    default:
      return 'bar';
  }
}

function reverseMapPowerBIAgg(fnCode: number | undefined): AggregationType {
  switch (fnCode) {
    case 0:
      return 'sum';
    case 1:
      return 'avg';
    case 2:
    case 5:
      return 'count';
    case 3:
      return 'min';
    case 4:
      return 'max';
    case 6:
      return 'median';
    default:
      return 'sum';
  }
}

/**
 * Imports a Power BI Template (.pbit) file back into Mavennet Data Studio.
 * Extracts embedded Power Query M table data (Json.Document + Binary.FromText)
 * and reconstructs report pages & visuals from Report/Layout.
 */
export async function parsePowerBITemplateFile(
  arrayBuffer: ArrayBuffer,
  fileName: string
): Promise<ParsedPowerBIImport | null> {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const baseName = fileName.replace(/\.pbit$/i, '') || 'Power BI Report';

    let dataset: Dataset | null = null;
    const pbiNameToKey = new Map<string, string>();

    const schemaEntry = zip.file('DataModelSchema');
    if (schemaEntry) {
      const schemaBytes = await schemaEntry.async('uint8array');
      const schemaText = decodePowerBIText(schemaBytes);
      const schemaJson = JSON.parse(schemaText);
      const tables: any[] = schemaJson?.model?.tables || [];
      const mainTable = tables.find(
        (t) => !String(t?.name || '').startsWith('LocalDateTable_')
      );

      if (mainTable) {
        const tableName = String(mainTable.name || baseName);
        const tmslCols: any[] = mainTable.columns || [];
        const mExprLines = mainTable.partitions?.[0]?.source?.expression;
        const mScript = Array.isArray(mExprLines)
          ? mExprLines.join('\n')
          : typeof mExprLines === 'string'
          ? mExprLines
          : '';

        // Extract Base64 JSON rows embedded via Binary.FromText("...", BinaryEncoding.Base64)
        const b64Match = mScript.match(
          /Binary\.FromText\(\s*"([A-Za-z0-9+/=]+)"\s*,\s*BinaryEncoding\.Base64\s*\)/
        );

        let records: DataRecord[] = [];
        const sourceCols = tmslCols.filter((c) => c.type !== 'calculated');
        const colNames = sourceCols.map((c) => String(c.sourceColumn || c.name));

        if (b64Match && b64Match[1] && !mScript.includes('Binary.Decompress')) {
          try {
            const decodedJson = base64ToUtf8(b64Match[1]);
            const rawRows = JSON.parse(decodedJson);
            if (Array.isArray(rawRows)) {
              records = rawRows.map((rowArr: unknown) => {
                const obj: DataRecord = {};
                const arr = Array.isArray(rowArr) ? rowArr : [];
                colNames.forEach((colName, idx) => {
                  const colDef = sourceCols[idx];
                  const rawVal = arr[idx];
                  if (rawVal === null || rawVal === undefined || rawVal === '') {
                    obj[colName] = null;
                  } else if (colDef?.dataType === 'double' || colDef?.dataType === 'int64') {
                    const n = Number(rawVal);
                    obj[colName] = Number.isFinite(n) ? n : String(rawVal);
                  } else if (colDef?.dataType === 'boolean') {
                    obj[colName] = String(rawVal).toLowerCase() === 'true';
                  } else {
                    obj[colName] = String(rawVal);
                  }
                });
                return obj;
              });
            }
          } catch {
            // Fall back to empty rows if M script uses custom external source
          }
        }

        const inferred =
          records.length > 0
            ? inferColumns(records)
            : colNames.map((name, idx) => {
                const dt = sourceCols[idx]?.dataType;
                const type: ColumnMeta['type'] =
                  dt === 'double' || dt === 'int64' || dt === 'decimal'
                    ? 'number'
                    : dt === 'dateTime'
                    ? 'date'
                    : dt === 'boolean'
                    ? 'boolean'
                    : 'string';
                return {
                  key: name,
                  label: name,
                  type,
                };
              });

        inferred.forEach((c) => pbiNameToKey.set(c.label, c.key));

        dataset = {
          id: `pbit_${Date.now()}`,
          name: tableName,
          category: 'Power BI Import',
          description: `Imported from ${fileName}`,
          records,
          columns: inferred,
          calculatedFields: [],
          defaultDateColumn: inferred.find((c) => c.type === 'date')?.key,
          defaultMetricColumn: inferred.find((c) => c.type === 'number')?.key,
          defaultDimensionColumn: inferred.find((c) => c.type === 'string')?.key,
        };
      }
    }

    // Reconstruct Report Pages & Visuals from Report/Layout
    const pages: ReportPage[] = [];
    const layoutEntry = zip.file('Report/Layout');
    if (layoutEntry) {
      const layoutBytes = await layoutEntry.async('uint8array');
      const layoutText = decodePowerBIText(layoutBytes);
      const layoutJson = JSON.parse(layoutText);
      const sections: any[] = layoutJson?.sections || [];

      sections.forEach((sec, secIdx) => {
        const widgets: WidgetConfig[] = [];
        const containers: any[] = sec?.visualContainers || [];

        containers.forEach((vc, vcIdx) => {
          try {
            const cfg =
              typeof vc.config === 'string' ? JSON.parse(vc.config) : vc.config;
            const sv = cfg?.singleVisual;
            if (!sv) return;

            const chartType = reverseMapPowerBIVisualType(sv.visualType);
            const selects: any[] = sv?.prototypeQuery?.Select || [];

            let dimKey = dataset?.defaultDimensionColumn || '';
            let secDimKey: string | undefined;
            let metricKey = dataset?.defaultMetricColumn || '__count__';
            let aggregation: AggregationType = 'sum';

            for (const sel of selects) {
              if (sel.Column?.Property) {
                const prop = String(sel.Column.Property);
                const resolved = pbiNameToKey.get(prop) || prop;
                if (!dimKey || dimKey === dataset?.defaultDimensionColumn) {
                  dimKey = resolved;
                } else if (!secDimKey) {
                  secDimKey = resolved;
                }
              } else if (sel.Aggregation?.Expression?.Column?.Property) {
                const prop = String(sel.Aggregation.Expression.Column.Property);
                metricKey = pbiNameToKey.get(prop) || prop;
                aggregation = reverseMapPowerBIAgg(sel.Aggregation.Function);
              }
            }

            const rawTitleExpr =
              sv?.vcObjects?.title?.[0]?.properties?.text?.expr?.Literal?.Value;
            const title =
              typeof rawTitleExpr === 'string'
                ? rawTitleExpr.replace(/^'|'$/g, '').replace(/''/g, "'")
                : `Visual ${vcIdx + 1}`;

            const wX = Number(vc.x);
            const wY = Number(vc.y);
            const wWidth = Number(vc.width) || 600;
            const wHeight = Number(vc.height) || (chartType === 'kpi' ? 128 : 300);
            const wZ = Number(vc.z);
            const colSpan: 4 | 6 | 8 | 12 =
              wWidth >= 1000 ? 12 : wWidth >= 760 ? 8 : wWidth >= 480 ? 6 : 4;

            widgets.push({
              id: `widget_${Date.now()}_${secIdx}_${vcIdx}`,
              title,
              chartType,
              colSpan,
              x: Number.isFinite(wX) ? Math.max(0, Math.round(wX - 16)) : undefined,
              y: Number.isFinite(wY) ? Math.max(0, Math.round(wY - 16)) : undefined,
              width: Math.max(168, Math.round(wWidth)),
              height: Math.max(104, Math.round(wHeight)),
              zIndex: Number.isFinite(wZ) ? Math.round(wZ / 1000) : vcIdx + 1,
              dimension: dimKey,
              secondaryDimension: secDimKey,
              metric: metricKey,
              aggregation,
              colorPalette: 'mavennet',
              limit: 10,
              sortBy: 'value_desc',
              showGrid: true,
              showLegend: true,
            });
          } catch {
            // Skip malformed visual container gracefully
          }
        });

        pages.push({
          id: `page_${Date.now()}_${secIdx}`,
          name: String(sec?.displayName || `Page ${secIdx + 1}`),
          widgets,
        });
      });
    }

    return {
      projectName: baseName,
      dataset,
      pages:
        pages.length > 0 ? pages : [{ id: 'page_1', name: 'Page 1', widgets: [] }],
    };
  } catch (err) {
    console.error('Failed to parse .pbit file:', err);
    return null;
  }
}
