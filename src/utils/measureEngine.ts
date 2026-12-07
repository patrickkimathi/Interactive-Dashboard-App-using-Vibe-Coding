import { ColumnMeta, DataRecord, Measure } from '../types/dashboard';

export const MEASURE_PREFIX = 'measure:';

export function isMeasureKey(metricKey: string | undefined): boolean {
  return Boolean(metricKey && metricKey.startsWith(MEASURE_PREFIX));
}

export function makeMeasureKey(name: string, existingKeys?: Set<string>): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  let key = `${MEASURE_PREFIX}${slug || 'measure'}`;
  if (existingKeys) {
    let i = 2;
    while (existingKeys.has(key)) {
      key = `${MEASURE_PREFIX}${slug || 'measure'}_${i++}`;
    }
  }
  return key;
}

export function findMeasureByKey(
  measures: Measure[] | undefined,
  metricKey: string | undefined
): Measure | undefined {
  if (!measures || !metricKey) return undefined;
  return measures.find((m) => m.key === metricKey);
}

function toNum(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  if (/^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(s)) return null;
  const cleaned = s.replace(/[$,€£%\s,]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function resolveColumnKey(
  rawRef: string,
  columns: ColumnMeta[],
  sampleRow?: DataRecord
): string {
  const trimmed = rawRef.trim();
  const exact = columns.find((c) => c.key === trimmed);
  if (exact) return exact.key;
  const byLabel = columns.find(
    (c) => c.label.toLowerCase() === trimmed.toLowerCase()
  );
  if (byLabel) return byLabel.key;
  const byKeyLower = columns.find(
    (c) => c.key.toLowerCase() === trimmed.toLowerCase()
  );
  if (byKeyLower) return byKeyLower.key;
  if (sampleRow && trimmed in sampleRow) return trimmed;
  return trimmed;
}

function getNumericValues(
  records: DataRecord[],
  colRef: string,
  columns: ColumnMeta[]
): number[] {
  const key = resolveColumnKey(colRef, columns, records[0]);
  const out: number[] = [];
  for (const row of records) {
    const n = toNum(row[key]);
    if (n !== null) out.push(n);
  }
  return out;
}

function aggSum(vals: number[]): number {
  return vals.reduce((a, b) => a + b, 0);
}

function aggAvg(vals: number[]): number {
  return vals.length > 0 ? aggSum(vals) / vals.length : 0;
}

function aggMin(vals: number[]): number {
  return vals.length > 0 ? Math.min(...vals) : 0;
}

function aggMax(vals: number[]): number {
  return vals.length > 0 ? Math.max(...vals) : 0;
}

function aggMedian(vals: number[]): number {
  if (vals.length === 0) return 0;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function aggDistinctCount(
  records: DataRecord[],
  colRef: string,
  columns: ColumnMeta[]
): number {
  const key = resolveColumnKey(colRef, columns, records[0]);
  const set = new Set<string>();
  for (const row of records) {
    const v = row[key];
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      set.add(String(v));
    }
  }
  return set.size;
}

function aggCountNonBlank(
  records: DataRecord[],
  colRef: string,
  columns: ColumnMeta[]
): number {
  const key = resolveColumnKey(colRef, columns, records[0]);
  let count = 0;
  for (const row of records) {
    const v = row[key];
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      count++;
    }
  }
  return count;
}

/**
 * Splits top-level comma-separated arguments inside a function call, respecting quotes & nested parens.
 */
function splitTopLevelArgs(argStr: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  let inQuotes: '"' | "'" | null = null;

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (inQuotes) {
      cur += ch;
      if (ch === inQuotes && argStr[i - 1] !== '\\') {
        inQuotes = null;
      }
    } else if (ch === '"' || ch === "'") {
      inQuotes = ch;
      cur += ch;
    } else if (ch === '(' || ch === '[') {
      depth++;
      cur += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      cur += ch;
    } else if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/**
 * Finds the matching closing parenthesis index for an opening '(' at openIdx.
 */
function findMatchingParen(expr: string, openIdx: number): number {
  let depth = 0;
  let inQuotes: '"' | "'" | null = null;
  for (let i = openIdx; i < expr.length; i++) {
    const ch = expr[i];
    if (inQuotes) {
      if (ch === inQuotes && expr[i - 1] !== '\\') inQuotes = null;
    } else if (ch === '"' || ch === "'") {
      inQuotes = ch;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Filters records by a simple DAX filter predicate such as:
 * [Region] = "West", [Sales] > 1000, [Status] <> "Cancelled"
 */
function applyCalculateFilter(
  records: DataRecord[],
  predicate: string,
  columns: ColumnMeta[]
): DataRecord[] {
  const m = predicate.match(
    /^\s*(?:'[^']+'\s*)?\[([^\]]+)\]\s*(<=|>=|<>|!=|=|<|>)\s*(.+?)\s*$/
  );
  if (!m) return records;

  const colKey = resolveColumnKey(m[1], columns, records[0]);
  const op = m[2];
  let rawTarget = m[3].trim();
  const isQuoted =
    (rawTarget.startsWith('"') && rawTarget.endsWith('"')) ||
    (rawTarget.startsWith("'") && rawTarget.endsWith("'"));
  if (isQuoted) {
    rawTarget = rawTarget.slice(1, -1);
  }
  const targetNum = !isQuoted ? toNum(rawTarget) : null;

  return records.filter((row) => {
    const cell = row[colKey];
    if (targetNum !== null && ['<', '<=', '>', '>='].includes(op)) {
      const cellNum = toNum(cell);
      if (cellNum === null) return false;
      if (op === '<') return cellNum < targetNum;
      if (op === '<=') return cellNum <= targetNum;
      if (op === '>') return cellNum > targetNum;
      if (op === '>=') return cellNum >= targetNum;
    }
    if (targetNum !== null && (op === '=' || op === '!=' || op === '<>')) {
      const cellNum = toNum(cell);
      const eq =
        cellNum !== null
          ? cellNum === targetNum
          : String(cell ?? '').toLowerCase() === rawTarget.toLowerCase();
      return op === '=' ? eq : !eq;
    }
    const cellStr = String(cell ?? '').trim().toLowerCase();
    const tgtStr = rawTarget.trim().toLowerCase();
    if (op === '=') return cellStr === tgtStr;
    if (op === '!=' || op === '<>') return cellStr !== tgtStr;
    if (op === '<') return cellStr < tgtStr;
    if (op === '<=') return cellStr <= tgtStr;
    if (op === '>') return cellStr > tgtStr;
    if (op === '>=') return cellStr >= tgtStr;
    return true;
  });
}

/**
 * Evaluates a DAX-style measure expression dynamically over the active filter/group context.
 * Supports: SUM, AVERAGE/AVG, MIN, MAX, MEDIAN, COUNT, DISTINCTCOUNT, COUNTROWS,
 * ALL_SUM, ALL_AVERAGE, ALL_COUNTROWS, CALCULATE, DIVIDE, IF, ABS, ROUND, SQRT, POWER,
 * and measure-to-measure references ([Measure Name]).
 */
export function evaluateMeasure(
  formula: string,
  contextRecords: DataRecord[],
  allMeasures: Measure[] = [],
  columns: ColumnMeta[] = [],
  allRecords?: DataRecord[],
  visitedMeasures: Set<string> = new Set()
): number {
  if (!formula || !formula.trim()) return 0;
  const universe = allRecords && allRecords.length > 0 ? allRecords : contextRecords;

  let expr = formula.trim();

  // Strip optional leading "Measure Name =" if pasted from DAX formula bar
  if (/^[^=()]+\s*=\s*/.test(expr) && !expr.startsWith('(')) {
    const eqIdx = expr.indexOf('=');
    const leftSide = expr.slice(0, eqIdx);
    if (!/[<>!]/.test(leftSide) && !/\b(IF|CALCULATE|SUM|DIVIDE)\b/i.test(leftSide)) {
      expr = expr.slice(eqIdx + 1).trim();
    }
  }

  // 1. Resolve CALCULATE(innerExpr, filter1, filter2, ...)
  let calcSafety = 0;
  while (/\bCALCULATE\s*\(/i.test(expr) && calcSafety++ < 20) {
    const match = /\bCALCULATE\s*\(/i.exec(expr);
    if (!match) break;
    const openIdx = match.index + match[0].length - 1;
    const closeIdx = findMatchingParen(expr, openIdx);
    if (closeIdx === -1) break;

    const inner = expr.slice(openIdx + 1, closeIdx);
    const args = splitTopLevelArgs(inner);
    const targetExpr = args[0] || '0';
    let filtered = contextRecords;
    for (let i = 1; i < args.length; i++) {
      if (/^ALL\s*\(.*\)$/i.test(args[i])) {
        filtered = universe;
      } else {
        filtered = applyCalculateFilter(filtered, args[i], columns);
      }
    }

    const val = evaluateMeasure(
      targetExpr,
      filtered,
      allMeasures,
      columns,
      universe,
      visitedMeasures
    );
    expr = expr.slice(0, match.index) + `(${val})` + expr.slice(closeIdx + 1);
  }

  // 2. Resolve COUNTROWS() / ALL_COUNTROWS()
  expr = expr.replace(/\bALL_COUNTROWS\s*\(\s*[^)]*\)/gi, () => `(${universe.length})`);
  expr = expr.replace(/\bCOUNTROWS\s*\(\s*[^)]*\)/gi, () => `(${contextRecords.length})`);

  // 3. Resolve ALL_SUM([col]), ALL_AVERAGE([col]), SUM([col]), AVERAGE([col]), AVG([col]), MIN([col]), MAX([col]), MEDIAN([col]), COUNT([col]), DISTINCTCOUNT([col])
  const aggRegex =
    /\b(ALL_SUM|ALL_AVERAGE|ALL_AVG|SUM|AVERAGE|AVG|MIN|MAX|MEDIAN|COUNT|DISTINCTCOUNT)\s*\(\s*(?:'[^']+'\s*)?\[([^\]]+)\]\s*\)/gi;

  expr = expr.replace(aggRegex, (_m, fnRaw: string, colRef: string) => {
    const fn = fnRaw.toUpperCase();
    const targetRows = fn.startsWith('ALL_') ? universe : contextRecords;
    const baseFn = fn.replace(/^ALL_/, '');

    let res = 0;
    if (baseFn === 'SUM') {
      res = aggSum(getNumericValues(targetRows, colRef, columns));
    } else if (baseFn === 'AVERAGE' || baseFn === 'AVG') {
      res = aggAvg(getNumericValues(targetRows, colRef, columns));
    } else if (baseFn === 'MIN') {
      res = aggMin(getNumericValues(targetRows, colRef, columns));
    } else if (baseFn === 'MAX') {
      res = aggMax(getNumericValues(targetRows, colRef, columns));
    } else if (baseFn === 'MEDIAN') {
      res = aggMedian(getNumericValues(targetRows, colRef, columns));
    } else if (baseFn === 'COUNT') {
      res = aggCountNonBlank(targetRows, colRef, columns);
    } else if (baseFn === 'DISTINCTCOUNT') {
      res = aggDistinctCount(targetRows, colRef, columns);
    }
    return `(${Number.isFinite(res) ? res : 0})`;
  });

  // 4. Resolve Measure-to-Measure references like [Total Profit] or [Revenue Margin]
  expr = expr.replace(/\[([^\]]+)\]/g, (_m, refName: string) => {
    const cleanRef = refName.trim();
    const matchedMeasure = allMeasures.find(
      (m) =>
        m.name.toLowerCase() === cleanRef.toLowerCase() ||
        m.key.toLowerCase() === cleanRef.toLowerCase() ||
        m.key.toLowerCase() === `${MEASURE_PREFIX}${cleanRef.toLowerCase()}`
    );
    if (matchedMeasure && !visitedMeasures.has(matchedMeasure.key)) {
      const nextVisited = new Set(visitedMeasures);
      nextVisited.add(matchedMeasure.key);
      const val = evaluateMeasure(
        matchedMeasure.formula,
        contextRecords,
        allMeasures,
        columns,
        universe,
        nextVisited
      );
      return `(${Number.isFinite(val) ? val : 0})`;
    }
    // If user wrote bare [ColumnName] outside an aggregate, default to SUM([ColumnName])
    const fallbackSum = aggSum(getNumericValues(contextRecords, cleanRef, columns));
    return `(${Number.isFinite(fallbackSum) ? fallbackSum : 0})`;
  });

  // 5. Safe JS arithmetic & helper evaluation (DIVIDE, IF, ABS, ROUND, SQRT, POWER, MIN, MAX, COALESCE)
  const DIVIDE = (num: number, den: number, alt = 0) => {
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return alt;
    return num / den;
  };
  const IF = (cond: unknown, a: number, b: number) => (cond ? a : b);
  const ABS = (x: number) => Math.abs(x);
  const ROUND = (x: number, d = 0) => {
    const factor = Math.pow(10, d);
    return Math.round(x * factor) / factor;
  };
  const SQRT = (x: number) => (x >= 0 ? Math.sqrt(x) : 0);
  const POWER = (x: number, y: number) => Math.pow(x, y);
  const MIN = (...args: number[]) => Math.min(...args);
  const MAX = (...args: number[]) => Math.max(...args);
  const COALESCE = (...args: number[]) =>
    args.find((a) => a !== null && a !== undefined && Number.isFinite(a)) ?? 0;

  // Normalize DAX equality '=' to '==' when not part of <=, >=, !=, ==
  const jsExpr = expr
    .replace(/<>/g, '!=')
    .replace(/(?<![<>!=])=(?!=)/g, '==')
    .replace(/\bDIVIDE\b/gi, 'DIVIDE')
    .replace(/\bIF\b/gi, 'IF')
    .replace(/\bABS\b/gi, 'ABS')
    .replace(/\bROUND\b/gi, 'ROUND')
    .replace(/\bSQRT\b/gi, 'SQRT')
    .replace(/\bPOWER\b/gi, 'POWER')
    .replace(/\bCOALESCE\b/gi, 'COALESCE')
    .replace(/\bAND\b/gi, '&&')
    .replace(/\bOR\b/gi, '||');

  try {
    const fn = new Function(
      'DIVIDE',
      'IF',
      'ABS',
      'ROUND',
      'SQRT',
      'POWER',
      'MIN',
      'MAX',
      'COALESCE',
      `"use strict"; return (${jsExpr});`
    );
    const raw = Number(fn(DIVIDE, IF, ABS, ROUND, SQRT, POWER, MIN, MAX, COALESCE));
    return Number.isFinite(raw) ? raw : 0;
  } catch {
    return 0;
  }
}

export function validateMeasureFormula(
  formula: string,
  records: DataRecord[],
  allMeasures: Measure[],
  columns: ColumnMeta[]
): { valid: boolean; previewValue: number | null; error?: string } {
  const trimmed = formula.trim();
  if (!trimmed) {
    return { valid: false, previewValue: null, error: 'Enter a DAX measure formula.' };
  }

  // Check balanced parentheses
  let depth = 0;
  for (const ch of trimmed) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth < 0) {
      return { valid: false, previewValue: null, error: 'Unmatched closing parenthesis ).' };
    }
  }
  if (depth !== 0) {
    return { valid: false, previewValue: null, error: 'Unclosed parenthesis (.' };
  }

  // Check balanced brackets
  let bDepth = 0;
  for (const ch of trimmed) {
    if (ch === '[') bDepth++;
    if (ch === ']') bDepth--;
    if (bDepth < 0) {
      return { valid: false, previewValue: null, error: 'Unmatched closing bracket ].' };
    }
  }
  if (bDepth !== 0) {
    return { valid: false, previewValue: null, error: 'Unclosed column/measure bracket [.' };
  }

  try {
    const val = evaluateMeasure(trimmed, records, allMeasures, columns, records);
    return { valid: true, previewValue: Math.round(val * 100) / 100 };
  } catch (err: any) {
    return {
      valid: false,
      previewValue: null,
      error: err?.message || 'Could not evaluate DAX expression.',
    };
  }
}

export type QuickMeasureTemplateId =
  | 'ratio_margin'
  | 'variance_pct'
  | 'pct_of_grand_total'
  | 'filtered_value'
  | 'weighted_average'
  | 'distinct_count'
  | 'row_count'
  | 'net_difference';

export interface QuickMeasureTemplate {
  id: QuickMeasureTemplateId;
  category: 'Mathematical' | 'Totals & Share' | 'Filters' | 'Aggregations';
  name: string;
  description: string;
  needsSecondMetric?: boolean;
  needsFilter?: boolean;
  needsAnyColumn?: boolean;
  defaultFormat: 'number' | 'currency' | 'percentage';
}

export const QUICK_MEASURE_TEMPLATES: QuickMeasureTemplate[] = [
  {
    id: 'ratio_margin',
    category: 'Mathematical',
    name: 'Ratio / Margin % (A / B)',
    description: 'True weighted ratio such as Profit Margin % = SUM(Profit) / SUM(Revenue)',
    needsSecondMetric: true,
    defaultFormat: 'percentage',
  },
  {
    id: 'variance_pct',
    category: 'Mathematical',
    name: 'Percentage Difference ((A - B) / B)',
    description: 'Percentage variance between actuals and target or prior metric',
    needsSecondMetric: true,
    defaultFormat: 'percentage',
  },
  {
    id: 'net_difference',
    category: 'Mathematical',
    name: 'Subtraction (SUM A - SUM B)',
    description: 'Net total difference between two numeric columns (e.g., Revenue - Cost)',
    needsSecondMetric: true,
    defaultFormat: 'currency',
  },
  {
    id: 'pct_of_grand_total',
    category: 'Totals & Share',
    name: 'Percent of Grand Total',
    description: 'Share of the entire filtered dataset total for each chart category',
    defaultFormat: 'percentage',
  },
  {
    id: 'filtered_value',
    category: 'Filters',
    name: 'Filtered Value (CALCULATE)',
    description: 'Total of a metric filtered to a specific category value (e.g., West Region Sales)',
    needsFilter: true,
    defaultFormat: 'currency',
  },
  {
    id: 'weighted_average',
    category: 'Aggregations',
    name: 'Average per Unit (SUM A / SUM B)',
    description: 'Weighted unit metric like Average Selling Price = SUM(Revenue) / SUM(Quantity)',
    needsSecondMetric: true,
    defaultFormat: 'currency',
  },
  {
    id: 'distinct_count',
    category: 'Aggregations',
    name: 'Distinct Count of Values',
    description: 'Counts unique customers, orders, products, or categories dynamically',
    needsAnyColumn: true,
    defaultFormat: 'number',
  },
  {
    id: 'row_count',
    category: 'Aggregations',
    name: 'Total Record Count',
    description: 'Dynamic count of rows in the current filter context (COUNTROWS)',
    defaultFormat: 'number',
  },
];

export function buildQuickMeasureSpec(params: {
  templateId: QuickMeasureTemplateId;
  primaryCol: string;
  secondaryCol?: string;
  filterCol?: string;
  filterValue?: string;
  columns: ColumnMeta[];
}): { name: string; formula: string; format: 'number' | 'currency' | 'percentage' } {
  const { templateId, primaryCol, secondaryCol, filterCol, filterValue, columns } = params;
  const colALabel = columns.find((c) => c.key === primaryCol)?.label || primaryCol;
  const colBLabel = columns.find((c) => c.key === secondaryCol)?.label || secondaryCol || '';
  const filterColLabel = columns.find((c) => c.key === filterCol)?.label || filterCol || '';

  switch (templateId) {
    case 'ratio_margin':
      return {
        name: `${colALabel} % of ${colBLabel}`,
        formula: `DIVIDE(SUM([${primaryCol}]), SUM([${secondaryCol || primaryCol}]), 0) * 100`,
        format: 'percentage',
      };
    case 'variance_pct':
      return {
        name: `${colALabel} vs ${colBLabel} %`,
        formula: `DIVIDE(SUM([${primaryCol}]) - SUM([${secondaryCol || primaryCol}]), SUM([${secondaryCol || primaryCol}]), 0) * 100`,
        format: 'percentage',
      };
    case 'net_difference':
      return {
        name: `Net ${colALabel} - ${colBLabel}`,
        formula: `SUM([${primaryCol}]) - SUM([${secondaryCol || primaryCol}])`,
        format: 'currency',
      };
    case 'pct_of_grand_total':
      return {
        name: `${colALabel} % of Total`,
        formula: `DIVIDE(SUM([${primaryCol}]), ALL_SUM([${primaryCol}]), 0) * 100`,
        format: 'percentage',
      };
    case 'filtered_value':
      return {
        name: `${colALabel} (${filterValue || filterColLabel})`,
        formula: `CALCULATE(SUM([${primaryCol}]), [${filterCol}] = "${(filterValue || '').replace(/"/g, '')}")`,
        format: 'currency',
      };
    case 'weighted_average':
      return {
        name: `Avg ${colALabel} per ${colBLabel}`,
        formula: `DIVIDE(SUM([${primaryCol}]), SUM([${secondaryCol || primaryCol}]), 0)`,
        format: 'currency',
      };
    case 'distinct_count':
      return {
        name: `Unique ${colALabel}`,
        formula: `DISTINCTCOUNT([${primaryCol}])`,
        format: 'number',
      };
    case 'row_count':
    default:
      return {
        name: 'Total Records',
        formula: 'COUNTROWS()',
        format: 'number',
      };
  }
}
