import * as XLSX from 'xlsx';
import {
  ColumnMeta,
  ColumnType,
  DataRecord,
  GlobalFilterState,
  WidgetConfig,
  AggregatedDataPoint,
  AggregationType,
  DataCleaningOptions,
  DateGranularity,
  Measure,
} from '../types/dashboard';
import {
  evaluateMeasure,
  findMeasureByKey,
} from './measureEngine';

/**
 * Parses a numeric value cleanly from strings like "$1,250.50" or "12.5%".
 */
export function parseNumericCell(raw: unknown): number | null {
  if (typeof raw === 'number') return isFinite(raw) ? raw : null;
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (str === '') return null;
  // Avoid mistaking ISO dates like 2026-01-14 for numbers
  if (/^\d{4}[-/]\d{1,2}([-/]\d{1,2})?/.test(str)) return null;
  const cleaned = str.replace(/[$,€£%\s,]/g, '').trim();
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const num = Number(cleaned);
  return isFinite(num) ? num : null;
}

/**
 * Automatically inspects records and infers column types, ranges, and formatting hints.
 */
export function inferColumns(records: DataRecord[], existingOverrides?: ColumnMeta[]): ColumnMeta[] {
  if (!records || records.length === 0) return [];

  const overrideMap = new Map<string, ColumnMeta>();
  existingOverrides?.forEach((col) => overrideMap.set(col.key, col));

  const keySet = new Set<string>();
  records.forEach((row) => {
    Object.keys(row).forEach((k) => keySet.add(k));
  });

  const columns: ColumnMeta[] = [];

  keySet.forEach((key) => {
    let numberCount = 0;
    let dateCount = 0;
    let booleanCount = 0;
    let currencySignCount = 0;
    let percentSignCount = 0;
    let validSampleCount = 0;

    let min = Infinity;
    let max = -Infinity;
    const uniqueValuesSet = new Set<string>();

    const sampleSize = Math.min(records.length, 500);

    for (let i = 0; i < sampleSize; i++) {
      const val = records[i][key];
      if (val === undefined || val === null || val === '') continue;

      validSampleCount++;
      const strVal = String(val).trim();

      if (/^[$€£]/.test(strVal)) currencySignCount++;
      if (/%$/.test(strVal)) percentSignCount++;

      // Check Boolean
      if (
        strVal.toLowerCase() === 'true' ||
        strVal.toLowerCase() === 'false' ||
        typeof val === 'boolean'
      ) {
        booleanCount++;
      }

      // Check Number
      const numVal = parseNumericCell(val);
      if (numVal !== null) {
        numberCount++;
        if (numVal < min) min = numVal;
        if (numVal > max) max = numVal;
      } else {
        // Check Date
        const parsedDate = Date.parse(strVal);
        if (
          !isNaN(parsedDate) &&
          (strVal.includes('-') || strVal.includes('/') || /\b20\d{2}\b|\b19\d{2}\b/.test(strVal)) &&
          strVal.length >= 6
        ) {
          dateCount++;
        }
      }

      if (uniqueValuesSet.size < 60) {
        uniqueValuesSet.add(strVal);
      }
    }

    const existing = overrideMap.get(key);

    let type: ColumnType = 'string';
    if (existing) {
      type = existing.type;
    } else if (validSampleCount > 0) {
      if (numberCount / validSampleCount > 0.8) {
        type = 'number';
      } else if (dateCount / validSampleCount > 0.7) {
        type = 'date';
      } else if (booleanCount / validSampleCount > 0.8) {
        type = 'boolean';
      }
    }

    // Recompute numeric min/max across all records if type is number
    if (type === 'number') {
      min = Infinity;
      max = -Infinity;
      for (let i = 0; i < records.length; i++) {
        const n = parseNumericCell(records[i][key]);
        if (n !== null) {
          if (n < min) min = n;
          if (n > max) max = n;
        }
      }
    }

    const lowerKey = key.toLowerCase();
    const inferredCurrency =
      type === 'number' &&
      (currencySignCount > 0 ||
        lowerKey.includes('price') ||
        lowerKey.includes('revenue') ||
        lowerKey.includes('cost') ||
        lowerKey.includes('sales') ||
        lowerKey.includes('profit') ||
        lowerKey.includes('spend') ||
        lowerKey.includes('budget') ||
        lowerKey.includes('mrr') ||
        lowerKey.includes('arr') ||
        lowerKey.includes('amount') ||
        lowerKey.includes('ltv') ||
        lowerKey.includes('cac') ||
        lowerKey.includes('cpa'));

    const inferredPercentage =
      type === 'number' &&
      (percentSignCount > 0 ||
        lowerKey.includes('pct') ||
        lowerKey.includes('rate') ||
        lowerKey.includes('percent') ||
        lowerKey.includes('margin') ||
        lowerKey.includes('ratio') ||
        lowerKey.includes('share') ||
        lowerKey.includes('ctr'));

    const label =
      existing?.label ||
      key
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    columns.push({
      key,
      label,
      type,
      uniqueValues: Array.from(uniqueValuesSet),
      min: min !== Infinity ? Math.round(min * 100) / 100 : undefined,
      max: max !== -Infinity ? Math.round(max * 100) / 100 : undefined,
      isCurrency: existing ? existing.isCurrency : inferredCurrency,
      isPercentage: existing ? existing.isPercentage : inferredPercentage,
      isCalculated: existing?.isCalculated,
      formula: existing?.formula,
      isHidden: existing?.isHidden,
      defaultAggregation: existing?.defaultAggregation,
    });
  });

  return columns;
}

/**
 * Auto-detects the delimiter (comma, tab, or semicolon) from header + sample lines.
 */
export function detectDelimiter(text: string): ',' | '\t' | ';' {
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .slice(0, 5)
    .filter((l) => l.trim().length > 0);

  if (sampleLines.length === 0) return ',';

  const candidates: (',' | '\t' | ';')[] = [',', '\t', ';'];
  let bestDelimiter: ',' | '\t' | ';' = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => parseDelimitedLine(line, delim).length);
    const first = counts[0];
    if (first <= 1) continue;
    const consistent = counts.every((c) => c === first);
    const score = first * (consistent ? 10 : 1);
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

/**
 * Parses a single delimited line respecting quoted values and escaped double-quotes ("").
 */
function parseDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

/**
 * Parses CSV, TSV (Excel/Google Sheets copy-paste), or semicolon-delimited text into DataRecords.
 */
export function parseCSV(rawText: string): DataRecord[] {
  const cleanText = rawText.replace(/^\uFEFF/, '').trim();
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(cleanText);
  const rawHeaders = parseDelimitedLine(lines[0], delimiter).map((h, idx) => {
    const cleaned = h.trim().replace(/^["']|["']$/g, '');
    return cleaned || `column_${idx + 1}`;
  });

  // Ensure unique header names
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) || 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const records: DataRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (!rawLine) continue;

    const values = parseDelimitedLine(rawLine, delimiter);
    const record: DataRecord = {};

    headers.forEach((header, index) => {
      const val = values[index] !== undefined ? values[index].trim() : '';
      const num = parseNumericCell(val);
      if (num !== null) {
        record[header] = num;
      } else if (val.toLowerCase() === 'true') {
        record[header] = true;
      } else if (val.toLowerCase() === 'false') {
        record[header] = false;
      } else {
        record[header] = val;
      }
    });

    records.push(record);
  }

  return records;
}

/**
 * Parses JSON into an array of DataRecords.
 */
export function parseJSON(jsonText: string): DataRecord[] {
  try {
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed)) {
      return parsed.filter((item) => item && typeof item === 'object');
    }
    if (parsed && typeof parsed === 'object') {
      for (const val of Object.values(parsed)) {
        if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
          return val as DataRecord[];
        }
      }
      return [parsed as DataRecord];
    }
    return [];
  } catch (err) {
    console.error('Invalid JSON provided:', err);
    throw new Error('Failed to parse JSON. Please verify the syntax.');
  }
}

/**
 * Parses an Excel (.xlsx / .xls) workbook ArrayBuffer into sheets of DataRecords.
 */
export function parseExcelWorkbook(buffer: ArrayBuffer): {
  sheetNames: string[];
  sheets: Record<string, DataRecord[]>;
} {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = workbook.SheetNames;
  const sheets: Record<string, DataRecord[]> = {};

  for (const name of sheetNames) {
    const worksheet = workbook.Sheets[name];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
      defval: '',
      raw: false,
    });

    sheets[name] = rawRows.map((row) => {
      const normalized: DataRecord = {};
      Object.entries(row).forEach(([k, v]) => {
        const cleanKey = k.trim();
        if (v instanceof Date) {
          normalized[cleanKey] = v.toISOString().split('T')[0];
        } else {
          const num = parseNumericCell(v);
          if (num !== null) {
            normalized[cleanKey] = num;
          } else if (String(v).toLowerCase() === 'true') {
            normalized[cleanKey] = true;
          } else if (String(v).toLowerCase() === 'false') {
            normalized[cleanKey] = false;
          } else {
            normalized[cleanKey] = v !== undefined && v !== null ? String(v) : '';
          }
        }
      });
      return normalized;
    });
  }

  return { sheetNames, sheets };
}

/**
 * Applies data cleaning rules and enforces manual column type overrides.
 */
export function cleanAndCoerceRecords(
  records: DataRecord[],
  columns: ColumnMeta[],
  cleaning: DataCleaningOptions
): {
  records: DataRecord[];
  columns: ColumnMeta[];
  duplicatesRemoved: number;
  emptyCellsFilled: number;
} {
  let emptyCellsFilled = 0;

  let processed: DataRecord[] = records.map((row) => {
    const next: DataRecord = {};

    columns.forEach((col) => {
      let val = row[col.key];

      if (cleaning.trimWhitespace && typeof val === 'string') {
        val = val.trim();
      }

      if (col.type === 'number') {
        const parsed = parseNumericCell(val);
        if (parsed !== null) {
          next[col.key] = parsed;
        } else if (cleaning.fillEmptyNumbersWithZero) {
          next[col.key] = 0;
          emptyCellsFilled++;
        } else {
          next[col.key] = null;
        }
      } else if (col.type === 'boolean') {
        if (typeof val === 'boolean') {
          next[col.key] = val;
        } else {
          const s = String(val ?? '').toLowerCase().trim();
          next[col.key] = s === 'true' || s === 'yes' || s === '1';
        }
      } else if (col.type === 'date') {
        const s = String(val ?? '').trim();
        next[col.key] = s;
      } else {
        // Explicit string / category coercion (important for ZIP codes / numeric IDs)
        next[col.key] = val !== undefined && val !== null ? String(val) : '';
      }
    });

    return next;
  });

  let duplicatesRemoved = 0;
  if (cleaning.removeDuplicates) {
    const seen = new Set<string>();
    const deduped: DataRecord[] = [];
    for (const row of processed) {
      const signature = JSON.stringify(row);
      if (!seen.has(signature)) {
        seen.add(signature);
        deduped.push(row);
      } else {
        duplicatesRemoved++;
      }
    }
    processed = deduped;
  }

  const updatedColumns = inferColumns(processed, columns);

  return {
    records: processed,
    columns: updatedColumns,
    duplicatesRemoved,
    emptyCellsFilled,
  };
}

/**
 * Buckets a raw date string into Daily, Weekly, Monthly, Quarterly, or Yearly labels
 * with a lexicographically sortable sortKey.
 */
export function bucketDateValue(
  rawDate: string,
  granularity: DateGranularity = 'raw'
): { label: string; sortKey: string } {
  if (!rawDate || granularity === 'raw') {
    return { label: rawDate || 'Uncategorized', sortKey: rawDate || '' };
  }

  // Handle YYYY-MM directly without timezone shift
  const ymMatch = /^(\d{4})-(\d{2})$/.exec(rawDate.trim());
  let year: number;
  let month: number; // 0-11
  let day: number;

  if (ymMatch) {
    year = parseInt(ymMatch[1], 10);
    month = parseInt(ymMatch[2], 10) - 1;
    day = 1;
  } else {
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(rawDate.trim());
    if (ymdMatch) {
      year = parseInt(ymdMatch[1], 10);
      month = parseInt(ymdMatch[2], 10) - 1;
      day = parseInt(ymdMatch[3], 10);
    } else {
      const parsed = new Date(rawDate);
      if (isNaN(parsed.getTime())) {
        return { label: rawDate, sortKey: rawDate };
      }
      year = parsed.getFullYear();
      month = parsed.getMonth();
      day = parsed.getDate();
    }
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');

  switch (granularity) {
    case 'day':
      return {
        label: `${monthNames[month]} ${day}, ${year}`,
        sortKey: `${year}-${mm}-${dd}`,
      };
    case 'week': {
      // Compute ISO week number
      const d = new Date(Date.UTC(year, month, day));
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
      const wk = String(weekNo).padStart(2, '0');
      return {
        label: `W${wk} ${d.getUTCFullYear()}`,
        sortKey: `${d.getUTCFullYear()}-W${wk}`,
      };
    }
    case 'month':
      return {
        label: `${monthNames[month]} ${year}`,
        sortKey: `${year}-${mm}`,
      };
    case 'quarter': {
      const q = Math.floor(month / 3) + 1;
      return {
        label: `Q${q} ${year}`,
        sortKey: `${year}-Q${q}`,
      };
    }
    case 'year':
      return {
        label: `${year}`,
        sortKey: `${year}`,
      };
    default:
      return { label: rawDate, sortKey: rawDate };
  }
}

/**
 * Applies real-time global filters (search, date range, categorical multi-select, numeric ranges).
 */
export function filterRecords(
  records: DataRecord[],
  filters: GlobalFilterState,
  columns: ColumnMeta[],
  dateColumnKey?: string
): DataRecord[] {
  if (!records || records.length === 0) return [];

  const dateCol = dateColumnKey || columns.find((c) => c.type === 'date')?.key;

  // Determine latest date in dataset for relative presets (30d / 90d / ytd) so historical datasets work intuitively
  let referenceDate = new Date();
  if (dateCol && filters.dateRange.preset !== 'all' && filters.dateRange.preset !== 'custom') {
    let maxTs = -Infinity;
    for (const r of records) {
      const ts = Date.parse(String(r[dateCol] ?? ''));
      if (!isNaN(ts) && ts > maxTs) maxTs = ts;
    }
    if (maxTs > -Infinity) {
      referenceDate = new Date(maxTs);
    }
  }

  return records.filter((row) => {
    // 1. Search query across all keys
    if (filters.searchQuery && filters.searchQuery.trim() !== '') {
      const q = filters.searchQuery.toLowerCase().trim();
      const matchesSearch = Object.values(row).some((val) => {
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      });
      if (!matchesSearch) return false;
    }

    // 2. Date Filter
    if (dateCol && row[dateCol] && filters.dateRange.preset !== 'all') {
      const rowDateVal = String(row[dateCol]);
      const rowTimestamp = Date.parse(rowDateVal);

      if (!isNaN(rowTimestamp)) {
        if (filters.dateRange.preset === '30d') {
          const past30 = referenceDate.getTime() - 30 * 24 * 60 * 60 * 1000;
          if (rowTimestamp < past30) return false;
        } else if (filters.dateRange.preset === '90d') {
          const past90 = referenceDate.getTime() - 90 * 24 * 60 * 60 * 1000;
          if (rowTimestamp < past90) return false;
        } else if (filters.dateRange.preset === 'ytd') {
          const startOfYear = new Date(referenceDate.getFullYear(), 0, 1).getTime();
          if (rowTimestamp < startOfYear) return false;
        } else if (filters.dateRange.preset === 'custom') {
          if (filters.dateRange.startDate) {
            const startLimit = Date.parse(filters.dateRange.startDate);
            if (!isNaN(startLimit) && rowTimestamp < startLimit) return false;
          }
          if (filters.dateRange.endDate) {
            const endLimit = Date.parse(filters.dateRange.endDate) + 24 * 60 * 60 * 1000;
            if (!isNaN(endLimit) && rowTimestamp > endLimit) return false;
          }
        }
      }
    }

    // 3. Categorical Filters
    for (const [colKey, selectedVals] of Object.entries(filters.categorical)) {
      if (selectedVals && selectedVals.length > 0) {
        const rowVal = String(row[colKey] ?? '');
        if (!selectedVals.includes(rowVal)) {
          return false;
        }
      }
    }

    // 4. Numeric Range Thresholds (supports multiple numeric columns simultaneously)
    if (filters.metricRanges) {
      for (const [colKey, range] of Object.entries(filters.metricRanges)) {
        if (range.min === undefined && range.max === undefined) continue;
        const num = parseNumericCell(row[colKey]);
        if (num === null) return false;
        if (range.min !== undefined && num < range.min) return false;
        if (range.max !== undefined && num > range.max) return false;
      }
    }

    return true;
  });
}

function computeAgg(vals: number[], agg: AggregationType): number {
  if (!vals || vals.length === 0) return 0;
  if (agg === 'count') return vals.length;
  if (agg === 'sum') return vals.reduce((a, b) => a + b, 0);
  if (agg === 'avg') return vals.reduce((a, b) => a + b, 0) / vals.length;
  if (agg === 'max') return Math.max(...vals);
  if (agg === 'min') return Math.min(...vals);
  if (agg === 'median') {
    const sorted = [...vals].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return vals.reduce((a, b) => a + b, 0);
}

/**
 * Aggregates records for a specific widget configuration.
 * Supports date granularity bucketing, secondaryDimension multi-series,
 * and 2-metric (+ bubble Z) scatter plotting.
 */
export function aggregateWidgetData(
  records: DataRecord[],
  widget: WidgetConfig,
  measures: Measure[] = [],
  columns: ColumnMeta[] = []
): AggregatedDataPoint[] {
  if (!records || records.length === 0) return [];

  const {
    dimension,
    secondaryDimension,
    metric,
    xMetric,
    zMetric,
    dateGranularity,
    aggregation,
    sortBy,
    limit,
    chartType,
  } = widget;

  const activeMeasure = findMeasureByKey(measures, metric);
  const xMeasure = findMeasureByKey(measures, xMetric);
  const zMeasure = findMeasureByKey(measures, zMetric);

  // Special case: Raw row-level scatter plot when dimension === '__raw__'
  if (chartType === 'scatter' && dimension === '__raw__') {
    const points: AggregatedDataPoint[] = records.slice(0, limit || 100).map((row, idx) => {
      const yVal = activeMeasure
        ? evaluateMeasure(activeMeasure.formula, [row], measures, columns, records)
        : metric === '__count__'
        ? 1
        : parseNumericCell(row[metric]) ?? 0;
      const xVal = xMeasure
        ? evaluateMeasure(xMeasure.formula, [row], measures, columns, records)
        : xMetric
        ? parseNumericCell(row[xMetric]) ?? idx + 1
        : idx + 1;
      const zVal = zMeasure
        ? evaluateMeasure(zMeasure.formula, [row], measures, columns, records)
        : zMetric
        ? parseNumericCell(row[zMetric]) ?? 1
        : undefined;
      const firstStrKey = Object.keys(row).find((k) => typeof row[k] === 'string');
      return {
        label: firstStrKey ? String(row[firstStrKey]) : `Row ${idx + 1}`,
        value: Math.round(yVal * 100) / 100,
        xValue: Math.round(xVal * 100) / 100,
        zValue: zVal !== undefined ? Math.round(zVal * 100) / 100 : undefined,
        count: 1,
        rawRecords: [row],
      };
    });
    return points;
  }

  // Group by primary dimension (with optional date granularity bucketing)
  const groups = new Map<
    string,
    {
      label: string;
      sortKey: string;
      values: number[];
      xValues: number[];
      zValues: number[];
      records: DataRecord[];
      subMap?: Map<string, number[]>;
      subRecMap?: Map<string, DataRecord[]>;
    }
  >();

  const allSeriesKeys = new Set<string>();

  records.forEach((row) => {
    const rawDim = row[dimension];
    const rawStr =
      rawDim !== null && rawDim !== undefined && String(rawDim).trim() !== ''
        ? String(rawDim)
        : 'Uncategorized';

    const { label: dimLabel, sortKey } =
      dateGranularity && dateGranularity !== 'raw'
        ? bucketDateValue(rawStr, dateGranularity)
        : { label: rawStr, sortKey: rawStr };

    let metricVal = 1;
    if (!activeMeasure && metric && metric !== '__count__') {
      metricVal = parseNumericCell(row[metric]) ?? 0;
    }

    const xVal = !xMeasure && xMetric && xMetric !== '__count__' ? (parseNumericCell(row[xMetric]) ?? 0) : 1;
    const zVal = !zMeasure && zMetric && zMetric !== '__count__' ? (parseNumericCell(row[zMetric]) ?? 0) : 1;

    if (!groups.has(dimLabel)) {
      groups.set(dimLabel, {
        label: dimLabel,
        sortKey,
        values: [],
        xValues: [],
        zValues: [],
        records: [],
        subMap: secondaryDimension ? new Map<string, number[]>() : undefined,
        subRecMap: secondaryDimension && activeMeasure ? new Map<string, DataRecord[]>() : undefined,
      });
    }

    const group = groups.get(dimLabel)!;
    group.values.push(metricVal);
    if (xMetric) group.xValues.push(xVal);
    if (zMetric) group.zValues.push(zVal);
    group.records.push(row);

    if (secondaryDimension && group.subMap) {
      const rawSec = row[secondaryDimension];
      const secLabel =
        rawSec !== null && rawSec !== undefined && String(rawSec).trim() !== ''
          ? String(rawSec)
          : 'Other';

      allSeriesKeys.add(secLabel);
      if (!group.subMap.has(secLabel)) {
        group.subMap.set(secLabel, []);
      }
      group.subMap.get(secLabel)!.push(metricVal);

      if (group.subRecMap) {
        if (!group.subRecMap.has(secLabel)) {
          group.subRecMap.set(secLabel, []);
        }
        group.subRecMap.get(secLabel)!.push(row);
      }
    }
  });

  const points: AggregatedDataPoint[] = [];

  groups.forEach((data) => {
    const value = activeMeasure
      ? evaluateMeasure(activeMeasure.formula, data.records, measures, columns, records)
      : computeAgg(data.values, aggregation);

    const computedX = xMeasure
      ? evaluateMeasure(xMeasure.formula, data.records, measures, columns, records)
      : xMetric
      ? computeAgg(data.xValues, aggregation)
      : data.values.length;

    const computedZ = zMeasure
      ? evaluateMeasure(zMeasure.formula, data.records, measures, columns, records)
      : zMetric
      ? computeAgg(data.zValues, aggregation)
      : undefined;

    const point: AggregatedDataPoint = {
      label: data.label,
      sortKey: data.sortKey,
      value: Math.round(value * 100) / 100,
      xValue: Math.round(computedX * 100) / 100,
      zValue: computedZ !== undefined ? Math.round(computedZ * 100) / 100 : undefined,
      count: data.records.length,
      rawRecords: data.records,
    };

    if (secondaryDimension && data.subMap) {
      allSeriesKeys.forEach((sKey) => {
        if (activeMeasure && data.subRecMap) {
          const subRows = data.subRecMap.get(sKey) || [];
          const mVal =
            subRows.length > 0
              ? evaluateMeasure(activeMeasure.formula, subRows, measures, columns, records)
              : 0;
          point[sKey] = Math.round(mVal * 100) / 100;
        } else {
          const subVals = data.subMap!.get(sKey);
          point[sKey] = subVals ? Math.round(computeAgg(subVals, aggregation) * 100) / 100 : 0;
        }
      });
    }

    points.push(point);
  });

  // Sort points
  if (sortBy === 'value_desc') {
    points.sort((a, b) => b.value - a.value);
  } else if (sortBy === 'value_asc') {
    points.sort((a, b) => a.value - b.value);
  } else if (sortBy === 'label_asc') {
    points.sort((a, b) =>
      (a.sortKey || a.label).localeCompare(b.sortKey || b.label, undefined, { numeric: true })
    );
  } else {
    points.sort((a, b) => b.value - a.value);
  }

  // Apply limit
  if (limit && limit > 0 && points.length > limit) {
    return points.slice(0, limit);
  }

  return points;
}

const RESERVED_POINT_KEYS = new Set([
  'label',
  'sortKey',
  'value',
  'xValue',
  'zValue',
  'secondaryLabel',
  'count',
  'rawRecords',
]);

/**
 * Extracts multi-series keys (from secondaryDimension) present on aggregated data points.
 */
export function extractSeriesKeys(data: AggregatedDataPoint[]): string[] {
  if (!data || data.length === 0) return [];
  const totals = new Map<string, number>();
  data.forEach((pt) => {
    Object.keys(pt).forEach((k) => {
      if (!RESERVED_POINT_KEYS.has(k) && typeof pt[k] === 'number') {
        totals.set(k, (totals.get(k) || 0) + pt[k]);
      }
    });
  });
  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([k]) => k);
}

/**
 * Calculates a single KPI metric value with min/max/avg summary.
 */
export function calculateKpi(
  records: DataRecord[],
  metricKey: string,
  aggregation: AggregationType,
  measures: Measure[] = [],
  columns: ColumnMeta[] = []
): { value: number; count: number; min: number; max: number; avg: number } {
  if (!records || records.length === 0) {
    return { value: 0, count: 0, min: 0, max: 0, avg: 0 };
  }

  const activeMeasure = findMeasureByKey(measures, metricKey);
  if (activeMeasure) {
    const val = evaluateMeasure(activeMeasure.formula, records, measures, columns, records);
    const rounded = Math.round(val * 100) / 100;
    return {
      value: rounded,
      count: records.length,
      min: rounded,
      max: rounded,
      avg: rounded,
    };
  }

  const values: number[] = [];
  records.forEach((row) => {
    if (metricKey === '__count__') {
      values.push(1);
    } else {
      const parsed = parseNumericCell(row[metricKey]);
      if (parsed !== null) values.push(parsed);
    }
  });

  if (values.length === 0) {
    return { value: 0, count: 0, min: 0, max: 0, avg: 0 };
  }

  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);

  const finalValue = computeAgg(values, aggregation);

  return {
    value: Math.round(finalValue * 100) / 100,
    count: values.length,
    min: Math.round(min * 100) / 100,
    max: Math.round(max * 100) / 100,
    avg: Math.round(avg * 100) / 100,
  };
}

/**
 * Generates Cross-Tabulation Matrix for Heatmap.
 */
export function generateCrossTabMatrix(
  records: DataRecord[],
  rowDimension: string,
  colDimension: string,
  metric: string,
  aggregation: AggregationType,
  measures: Measure[] = [],
  columns: ColumnMeta[] = []
): {
  rows: string[];
  cols: string[];
  matrix: { row: string; col: string; value: number; count: number }[];
  maxValue: number;
} {
  const activeMeasure = findMeasureByKey(measures, metric);
  const rowSet = new Set<string>();
  const colSet = new Set<string>();
  const cellMap = new Map<string, number[]>();
  const cellRecMap = new Map<string, DataRecord[]>();

  records.forEach((r) => {
    const rowKey = String(r[rowDimension] ?? 'Uncategorized');
    const colKey = String(r[colDimension] ?? 'Uncategorized');
    rowSet.add(rowKey);
    colSet.add(colKey);

    const cellKey = `${rowKey}:::${colKey}`;
    if (activeMeasure) {
      if (!cellRecMap.has(cellKey)) cellRecMap.set(cellKey, []);
      cellRecMap.get(cellKey)!.push(r);
    } else {
      let val = 1;
      if (metric && metric !== '__count__') {
        val = parseNumericCell(r[metric]) ?? 0;
      }
      if (!cellMap.has(cellKey)) {
        cellMap.set(cellKey, []);
      }
      cellMap.get(cellKey)!.push(val);
    }
  });

  const rows = Array.from(rowSet).slice(0, 10);
  const cols = Array.from(colSet).slice(0, 10);

  let maxValue = 0;
  const matrix: { row: string; col: string; value: number; count: number }[] = [];

  rows.forEach((row) => {
    cols.forEach((col) => {
      const cellKey = `${row}:::${col}`;
      let val = 0;
      let count = 0;
      if (activeMeasure) {
        const cellRows = cellRecMap.get(cellKey) || [];
        count = cellRows.length;
        val =
          cellRows.length > 0
            ? evaluateMeasure(activeMeasure.formula, cellRows, measures, columns, records)
            : 0;
      } else {
        const vals = cellMap.get(cellKey) || [];
        count = vals.length;
        val = vals.length > 0 ? computeAgg(vals, aggregation) : 0;
      }
      val = Math.round(val * 10) / 10;
      if (val > maxValue) maxValue = val;
      matrix.push({ row, col, value: val, count });
    });
  });

  return { rows, cols, matrix, maxValue };
}

/**
 * Format metric value with currency, compact number or percentage.
 */
export function formatMetric(
  val: number | undefined | null,
  options?: { isCurrency?: boolean; isPercentage?: boolean; prefix?: string; suffix?: string; compact?: boolean }
): string {
  if (val === undefined || val === null || isNaN(val)) return '0';

  const { isCurrency, isPercentage, prefix = '', suffix = '', compact = false } = options || {};

  let formatted = '';
  if (compact && Math.abs(val) >= 1_000_000) {
    formatted = (val / 1_000_000).toFixed(1) + 'M';
  } else if (compact && Math.abs(val) >= 1_000) {
    formatted = (val / 1_000).toFixed(1) + 'K';
  } else {
    formatted = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: val % 1 === 0 ? 0 : 2,
      minimumFractionDigits: 0,
    }).format(val);
  }

  if (isCurrency || prefix === '$') {
    return `$${formatted}`;
  }
  if (isPercentage || suffix === '%') {
    return `${formatted}%`;
  }

  return `${prefix}${formatted}${suffix ? ' ' + suffix : ''}`;
}

/**
 * Palette color scales for charts (distinct multi-series hues first, then tonal variations).
 */
export const PALETTES: Record<string, string[]> = {
  mavennet: ['#E05E10', '#1D4ED8', '#0D9488', '#F59E0B', '#DC2626', '#7C3AED', '#F28540', '#3B82F6'],
  indigo: ['#1D4ED8', '#E05E10', '#10b981', '#06b6d4', '#f43f5e', '#a855f7', '#3b82f6', '#34d399'],
  emerald: ['#10b981', '#06b6d4', '#1D4ED8', '#E05E10', '#34d399', '#14b8a6', '#84cc16', '#22d3ee'],
  amber: ['#E05E10', '#f59e0b', '#1D4ED8', '#10b981', '#fb923c', '#eab308', '#fbbf24', '#06b6d4'],
  rose: ['#f43f5e', '#E05E10', '#1D4ED8', '#06b6d4', '#ec4899', '#fb7185', '#a855f7', '#10b981'],
  cyan: ['#06b6d4', '#1D4ED8', '#E05E10', '#10b981', '#38bdf8', '#22d3ee', '#818cf8', '#f43f5e'],
  monochrome: ['#252423', '#605E5C', '#8A8886', '#A19F9D', '#484644', '#C8C6C4', '#323130', '#E1DFDD'],
};

export function getPaletteColors(palette: string): string[] {
  return PALETTES[palette] || PALETTES.mavennet;
}

function sanitizeExportFilename(rawName: string, ext: string): string {
  const withoutExt = rawName.replace(new RegExp(`\\.${ext}$`, 'i'), '');
  const clean = withoutExt
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${clean || 'mavennet_export'}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Triggers browser download of CSV (UTF-8 BOM prefixed for seamless Excel compatibility).
 */
export function downloadCSV(records: DataRecord[], filename = 'export.csv'): boolean {
  if (!records || records.length === 0) return false;
  const headers = Object.keys(records[0]);
  const rows = records.map((r) =>
    headers
      .map((h) => {
        const val = r[h] !== undefined && r[h] !== null ? String(r[h]) : '';
        return `"${val.replace(/"/g, '""')}"`;
      })
      .join(',')
  );
  const csvContent = '\uFEFF' + [headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, sanitizeExportFilename(filename, 'csv'));
  return true;
}

/**
 * Triggers browser download of an Excel Workbook (.xlsx).
 */
export function downloadExcel(
  records: DataRecord[],
  filename = 'export.xlsx',
  sheetName = 'Data'
): boolean {
  if (!records || records.length === 0) return false;
  const worksheet = XLSX.utils.json_to_sheet(records);
  const headers = Object.keys(records[0]);
  worksheet['!cols'] = headers.map((h) => {
    const maxLen = Math.min(
      40,
      Math.max(
        h.length,
        ...records.slice(0, 100).map((r) => String(r[h] ?? '').length)
      )
    );
    return { wch: maxLen + 3 };
  });
  const workbook = XLSX.utils.book_new();
  const safeSheet = sheetName.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Data';
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheet);
  const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, sanitizeExportFilename(filename, 'xlsx'));
  return true;
}

/**
 * Triggers browser download of JSON.
 */
export function downloadJSON(records: DataRecord[], filename = 'export.json'): boolean {
  const jsonContent = JSON.stringify(records, null, 2);
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  triggerBlobDownload(blob, sanitizeExportFilename(filename, 'json'));
  return true;
}
