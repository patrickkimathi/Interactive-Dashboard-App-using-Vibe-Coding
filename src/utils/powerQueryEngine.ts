import {
  DataRecord,
  ColumnMeta,
  ColumnType,
  QueryStep,
} from '../types/dashboard';
import { inferColumns, parseNumericCell } from './dataEngine';
import { evaluateFormula } from './formulaEngine';

export interface ColumnProfile {
  key: string;
  total: number;
  validCount: number;
  emptyCount: number;
  validPct: number;
  emptyPct: number;
  distinctCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  avg?: number;
}

export interface QueryExecutionResult {
  records: DataRecord[];
  columns: ColumnMeta[];
  columnOrder: string[];
  error?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || String(v).trim() === '';
}

function getColumnOrder(records: DataRecord[]): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const row of records) {
    for (const k of Object.keys(row)) {
      if (!seen.has(k)) {
        seen.add(k);
        order.push(k);
      }
    }
  }
  return order;
}

function makeUniqueColName(desired: string, existing: string[]): string {
  const base = desired.trim() || 'Column';
  if (!existing.includes(base)) return base;
  let i = 2;
  while (existing.includes(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

function evaluateCondition(
  cellValue: unknown,
  operator: string,
  compareValue: string
): boolean {
  if (operator === 'is_empty') return isBlank(cellValue);
  if (operator === 'is_not_empty') return !isBlank(cellValue);

  const cellStr = isBlank(cellValue) ? '' : String(cellValue);
  const cellLower = cellStr.toLowerCase();
  const cmpLower = compareValue.toLowerCase();

  switch (operator) {
    case 'equals': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      if (nCell !== null && nCmp !== null) return nCell === nCmp;
      return cellLower === cmpLower;
    }
    case 'not_equals': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      if (nCell !== null && nCmp !== null) return nCell !== nCmp;
      return cellLower !== cmpLower;
    }
    case 'contains':
      return cellLower.includes(cmpLower);
    case 'not_contains':
      return !cellLower.includes(cmpLower);
    case 'starts_with':
      return cellLower.startsWith(cmpLower);
    case 'ends_with':
      return cellLower.endsWith(cmpLower);
    case 'gt': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      return nCell !== null && nCmp !== null ? nCell > nCmp : cellStr > compareValue;
    }
    case 'gte': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      return nCell !== null && nCmp !== null ? nCell >= nCmp : cellStr >= compareValue;
    }
    case 'lt': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      return nCell !== null && nCmp !== null ? nCell < nCmp : cellStr < compareValue;
    }
    case 'lte': {
      const nCell = parseNumericCell(cellValue);
      const nCmp = parseNumericCell(compareValue);
      return nCell !== null && nCmp !== null ? nCell <= nCmp : cellStr <= compareValue;
    }
    default:
      return true;
  }
}

function coerceValue(val: unknown, targetType: ColumnType): string | number | boolean | null {
  if (isBlank(val)) return null;
  if (targetType === 'number') {
    const n = parseNumericCell(val);
    return n !== null ? n : null;
  }
  if (targetType === 'boolean') {
    if (typeof val === 'boolean') return val;
    const s = String(val).trim().toLowerCase();
    if (['true', '1', 'yes', 'y'].includes(s)) return true;
    if (['false', '0', 'no', 'n'].includes(s)) return false;
    return Boolean(val);
  }
  if (targetType === 'date') {
    const parsed = Date.parse(String(val));
    if (!isNaN(parsed)) {
      return new Date(parsed).toISOString().split('T')[0];
    }
    return String(val);
  }
  return String(val);
}

/**
 * Applies a single Power Query step immutably to a table of DataRecords.
 */
export function applySingleQueryStep(
  records: DataRecord[],
  step: QueryStep,
  typeOverrides: Record<string, ColumnType>
): { records: DataRecord[]; typeOverrides: Record<string, ColumnType> } {
  if (step.disabled) return { records, typeOverrides };
  const p = step.params || {};
  const nextOverrides = { ...typeOverrides };

  switch (step.type) {
    case 'use_first_row_as_headers': {
      if (records.length < 2) return { records, typeOverrides: nextOverrides };
      const oldKeys = getColumnOrder(records);
      const headerRow = records[0];
      const used: string[] = [];
      const keyMap: Record<string, string> = {};
      oldKeys.forEach((oldKey, idx) => {
        const raw = isBlank(headerRow[oldKey])
          ? `Column_${idx + 1}`
          : String(headerRow[oldKey]).trim();
        const unique = makeUniqueColName(raw, used);
        used.push(unique);
        keyMap[oldKey] = unique;
      });
      const promoted = records.slice(1).map((row) => {
        const nextRow: DataRecord = {};
        oldKeys.forEach((oldKey) => {
          const v = row[oldKey];
          const num = parseNumericCell(v);
          nextRow[keyMap[oldKey]] = num !== null ? num : v;
        });
        return nextRow;
      });
      return { records: promoted, typeOverrides: {} };
    }

    case 'keep_top_rows': {
      const count = Math.max(0, Number(p.count) || 0);
      return { records: records.slice(0, count), typeOverrides: nextOverrides };
    }

    case 'remove_top_rows': {
      const count = Math.max(0, Number(p.count) || 0);
      return { records: records.slice(count), typeOverrides: nextOverrides };
    }

    case 'remove_bottom_rows': {
      const count = Math.max(0, Number(p.count) || 0);
      if (count <= 0) return { records, typeOverrides: nextOverrides };
      return {
        records: records.slice(0, Math.max(0, records.length - count)),
        typeOverrides: nextOverrides,
      };
    }

    case 'remove_duplicates': {
      const cols: string[] =
        Array.isArray(p.columns) && p.columns.length > 0
          ? p.columns
          : getColumnOrder(records);
      const seen = new Set<string>();
      const deduped = records.filter((row) => {
        const sig = cols.map((c) => String(row[c] ?? '')).join('\u0001');
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
      return { records: deduped, typeOverrides: nextOverrides };
    }

    case 'remove_blank_rows': {
      const col: string | undefined = p.column;
      const filtered = records.filter((row) => {
        if (col) return !isBlank(row[col]);
        return Object.values(row).some((v) => !isBlank(v));
      });
      return { records: filtered, typeOverrides: nextOverrides };
    }

    case 'filter_rows': {
      const { column, operator, value = '' } = p;
      if (!column || !operator) return { records, typeOverrides: nextOverrides };
      const filtered = records.filter((row) =>
        evaluateCondition(row[column], operator, String(value))
      );
      return { records: filtered, typeOverrides: nextOverrides };
    }

    case 'sort_rows': {
      const { column, direction = 'asc' } = p;
      if (!column) return { records, typeOverrides: nextOverrides };
      const dir = direction === 'desc' ? -1 : 1;
      const sorted = [...records].sort((a, b) => {
        const va = a[column];
        const vb = b[column];
        if (isBlank(va) && isBlank(vb)) return 0;
        if (isBlank(va)) return 1;
        if (isBlank(vb)) return -1;
        const na = parseNumericCell(va);
        const nb = parseNumericCell(vb);
        if (na !== null && nb !== null) return (na - nb) * dir;
        return String(va).localeCompare(String(vb), undefined, { numeric: true }) * dir;
      });
      return { records: sorted, typeOverrides: nextOverrides };
    }

    case 'group_by': {
      const groupCols: string[] = Array.isArray(p.groupColumns) ? p.groupColumns : [];
      const aggregations: {
        newName: string;
        column: string;
        operation: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'distinct_count';
      }[] = Array.isArray(p.aggregations) ? p.aggregations : [];

      if (groupCols.length === 0 || aggregations.length === 0) {
        return { records, typeOverrides: nextOverrides };
      }

      const buckets = new Map<string, { keys: Record<string, any>; rows: DataRecord[] }>();
      for (const row of records) {
        const sig = groupCols.map((c) => String(row[c] ?? '(Blank)')).join('\u0001');
        if (!buckets.has(sig)) {
          const keys: Record<string, any> = {};
          groupCols.forEach((c) => {
            keys[c] = row[c] ?? '(Blank)';
          });
          buckets.set(sig, { keys, rows: [] });
        }
        buckets.get(sig)!.rows.push(row);
      }

      const grouped: DataRecord[] = [];
      buckets.forEach(({ keys, rows }) => {
        const outRow: DataRecord = { ...keys };
        aggregations.forEach((agg) => {
          const outName = agg.newName.trim() || `${agg.operation}_${agg.column}`;
          if (agg.operation === 'count') {
            outRow[outName] = rows.length;
          } else if (agg.operation === 'distinct_count') {
            const set = new Set(rows.map((r) => String(r[agg.column] ?? '')));
            outRow[outName] = set.size;
          } else {
            const nums = rows
              .map((r) => parseNumericCell(r[agg.column]))
              .filter((n): n is number => n !== null);
            if (nums.length === 0) {
              outRow[outName] = 0;
            } else if (agg.operation === 'sum') {
              outRow[outName] = Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
            } else if (agg.operation === 'avg') {
              outRow[outName] =
                Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
            } else if (agg.operation === 'min') {
              outRow[outName] = Math.min(...nums);
            } else if (agg.operation === 'max') {
              outRow[outName] = Math.max(...nums);
            }
          }
        });
        grouped.push(outRow);
      });

      return { records: grouped, typeOverrides: {} };
    }

    case 'remove_columns': {
      const toRemove = new Set<string>(Array.isArray(p.columns) ? p.columns : []);
      if (toRemove.size === 0) return { records, typeOverrides: nextOverrides };
      const allCols = getColumnOrder(records);
      const remaining = allCols.filter((c) => !toRemove.has(c));
      if (remaining.length === 0) return { records, typeOverrides: nextOverrides };
      const next = records.map((row) => {
        const out: DataRecord = {};
        remaining.forEach((c) => {
          out[c] = row[c];
        });
        return out;
      });
      toRemove.forEach((c) => delete nextOverrides[c]);
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'remove_other_columns': {
      const keepSet = new Set<string>(Array.isArray(p.columns) ? p.columns : []);
      if (keepSet.size === 0) return { records, typeOverrides: nextOverrides };
      const allCols = getColumnOrder(records).filter((c) => keepSet.has(c));
      if (allCols.length === 0) return { records, typeOverrides: nextOverrides };
      const next = records.map((row) => {
        const out: DataRecord = {};
        allCols.forEach((c) => {
          out[c] = row[c];
        });
        return out;
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'rename_column': {
      const { oldName, newName } = p;
      const trimmed = String(newName || '').trim();
      if (!oldName || !trimmed || oldName === trimmed) {
        return { records, typeOverrides: nextOverrides };
      }
      const order = getColumnOrder(records);
      if (!order.includes(oldName)) return { records, typeOverrides: nextOverrides };
      const finalName = order.includes(trimmed)
        ? makeUniqueColName(trimmed, order)
        : trimmed;
      const next = records.map((row) => {
        const out: DataRecord = {};
        order.forEach((k) => {
          out[k === oldName ? finalName : k] = row[k];
        });
        return out;
      });
      if (nextOverrides[oldName]) {
        nextOverrides[finalName] = nextOverrides[oldName];
        delete nextOverrides[oldName];
      }
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'reorder_column': {
      const { column, direction } = p as {
        column: string;
        direction: 'left' | 'right' | 'start' | 'end';
      };
      const order = getColumnOrder(records);
      const idx = order.indexOf(column);
      if (idx === -1) return { records, typeOverrides: nextOverrides };
      const nextOrder = [...order];
      nextOrder.splice(idx, 1);
      if (direction === 'start') nextOrder.unshift(column);
      else if (direction === 'end') nextOrder.push(column);
      else if (direction === 'left') nextOrder.splice(Math.max(0, idx - 1), 0, column);
      else if (direction === 'right') nextOrder.splice(Math.min(nextOrder.length, idx + 1), 0, column);

      const next = records.map((row) => {
        const out: DataRecord = {};
        nextOrder.forEach((k) => {
          out[k] = row[k];
        });
        return out;
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'change_type': {
      const { column, targetType } = p as { column: string; targetType: ColumnType };
      if (!column || !targetType) return { records, typeOverrides: nextOverrides };
      nextOverrides[column] = targetType;
      const next = records.map((row) => ({
        ...row,
        [column]: coerceValue(row[column], targetType),
      }));
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'replace_values': {
      const { column, findValue = '', replaceWith = '', matchEntireCell = false } = p;
      if (!column) return { records, typeOverrides: nextOverrides };
      const findStr = String(findValue);
      const repStr = String(replaceWith);
      const next = records.map((row) => {
        const raw = row[column];
        if (findStr === '' && isBlank(raw)) {
          const parsed = parseNumericCell(repStr);
          return { ...row, [column]: parsed !== null ? parsed : repStr };
        }
        if (isBlank(raw)) return row;
        const cellStr = String(raw);
        let updated: string;
        if (matchEntireCell) {
          updated = cellStr === findStr ? repStr : cellStr;
        } else {
          updated = findStr ? cellStr.split(findStr).join(repStr) : cellStr;
        }
        if (updated === cellStr) return row;
        const num = parseNumericCell(updated);
        return { ...row, [column]: num !== null ? num : updated };
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'fill_down': {
      const cols: string[] = Array.isArray(p.columns) ? p.columns : [];
      if (cols.length === 0) return { records, typeOverrides: nextOverrides };
      const lastSeen: Record<string, any> = {};
      const next = records.map((row) => {
        const copy = { ...row };
        cols.forEach((c) => {
          if (!isBlank(copy[c])) {
            lastSeen[c] = copy[c];
          } else if (lastSeen[c] !== undefined) {
            copy[c] = lastSeen[c];
          }
        });
        return copy;
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'fill_up': {
      const cols: string[] = Array.isArray(p.columns) ? p.columns : [];
      if (cols.length === 0) return { records, typeOverrides: nextOverrides };
      const nextSeen: Record<string, any> = {};
      const next = records.map((r) => ({ ...r }));
      for (let i = next.length - 1; i >= 0; i--) {
        cols.forEach((c) => {
          if (!isBlank(next[i][c])) {
            nextSeen[c] = next[i][c];
          } else if (nextSeen[c] !== undefined) {
            next[i][c] = nextSeen[c];
          }
        });
      }
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'text_transform': {
      const { column, operation, argument = '' } = p;
      if (!column || !operation) return { records, typeOverrides: nextOverrides };
      const arg = String(argument);
      const next = records.map((row) => {
        const raw = row[column];
        if (isBlank(raw)) return row;
        const s = String(raw);
        let res: string | number = s;
        switch (operation) {
          case 'trim':
            res = s.trim();
            break;
          case 'clean':
            res = s.replace(/[\x00-\x1F\x7F]/g, '').replace(/\s+/g, ' ').trim();
            break;
          case 'uppercase':
            res = s.toUpperCase();
            break;
          case 'lowercase':
            res = s.toLowerCase();
            break;
          case 'capitalize_each_word':
            res = s
              .toLowerCase()
              .replace(/\b\w/g, (ch) => ch.toUpperCase());
            break;
          case 'add_prefix':
            res = `${arg}${s}`;
            break;
          case 'add_suffix':
            res = `${s}${arg}`;
            break;
          case 'extract_length':
            res = s.length;
            break;
          case 'extract_before_delimiter': {
            const idx = arg ? s.indexOf(arg) : -1;
            res = idx >= 0 ? s.slice(0, idx) : s;
            break;
          }
          case 'extract_after_delimiter': {
            const idx = arg ? s.indexOf(arg) : -1;
            res = idx >= 0 ? s.slice(idx + arg.length) : '';
            break;
          }
        }
        return { ...row, [column]: res };
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'number_transform': {
      const { column, operation, argument = 0 } = p;
      if (!column || !operation) return { records, typeOverrides: nextOverrides };
      const argNum = Number(argument) || 0;
      let totalSum = 0;
      if (operation === 'percent_of_total') {
        totalSum = records.reduce((acc, r) => acc + (parseNumericCell(r[column]) || 0), 0);
      }
      const next = records.map((row) => {
        const n = parseNumericCell(row[column]);
        if (n === null) return row;
        let res = n;
        switch (operation) {
          case 'round': {
            const factor = Math.pow(10, Math.max(0, Math.min(6, Math.floor(argNum))));
            res = Math.round(n * factor) / factor;
            break;
          }
          case 'round_up':
            res = Math.ceil(n);
            break;
          case 'round_down':
            res = Math.floor(n);
            break;
          case 'abs':
            res = Math.abs(n);
            break;
          case 'multiply':
            res = Math.round(n * argNum * 10000) / 10000;
            break;
          case 'divide':
            res = argNum !== 0 ? Math.round((n / argNum) * 10000) / 10000 : 0;
            break;
          case 'add':
            res = Math.round((n + argNum) * 10000) / 10000;
            break;
          case 'subtract':
            res = Math.round((n - argNum) * 10000) / 10000;
            break;
          case 'percent_of_total':
            res = totalSum !== 0 ? Math.round((n / totalSum) * 10000) / 100 : 0;
            break;
        }
        return { ...row, [column]: res };
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'date_extract': {
      const { column, part, addAsNewColumn = true } = p;
      if (!column || !part) return { records, typeOverrides: nextOverrides };
      const order = getColumnOrder(records);
      const targetCol = addAsNewColumn
        ? makeUniqueColName(`${column}_${part}`, order)
        : column;

      const next = records.map((row) => {
        const raw = row[column];
        const ts = !isBlank(raw) ? Date.parse(String(raw)) : NaN;
        let extracted: string | number | null = null;
        if (!isNaN(ts)) {
          const d = new Date(ts);
          switch (part) {
            case 'year':
              extracted = d.getFullYear();
              break;
            case 'quarter':
              extracted = `Q${Math.floor(d.getMonth() / 3) + 1}`;
              break;
            case 'month_number':
              extracted = d.getMonth() + 1;
              break;
            case 'month_name':
              extracted = MONTH_NAMES[d.getMonth()];
              break;
            case 'day':
              extracted = d.getDate();
              break;
            case 'day_of_week':
              extracted = DAY_NAMES[d.getDay()];
              break;
            case 'year_month':
              extracted = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
              break;
          }
        }
        return { ...row, [targetCol]: extracted };
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'split_column': {
      const { column, delimiter = ',', keepOriginal = false } = p;
      if (!column || !delimiter) return { records, typeOverrides: nextOverrides };
      const order = getColumnOrder(records);
      let maxParts = 2;
      records.forEach((r) => {
        if (!isBlank(r[column])) {
          const parts = String(r[column]).split(delimiter);
          if (parts.length > maxParts) maxParts = Math.min(parts.length, 8);
        }
      });

      const newNames: string[] = [];
      const existingCheck = [...order];
      for (let i = 1; i <= maxParts; i++) {
        const name = makeUniqueColName(`${column}_${i}`, existingCheck);
        existingCheck.push(name);
        newNames.push(name);
      }

      const next = records.map((row) => {
        const out: DataRecord = {};
        const parts = !isBlank(row[column]) ? String(row[column]).split(delimiter) : [];
        order.forEach((k) => {
          if (k === column) {
            if (keepOriginal) out[k] = row[k];
            newNames.forEach((nm, idx) => {
              const rawPart = parts[idx] !== undefined ? parts[idx].trim() : '';
              const num = parseNumericCell(rawPart);
              out[nm] = num !== null ? num : rawPart;
            });
          } else {
            out[k] = row[k];
          }
        });
        return out;
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'merge_columns': {
      const {
        columns: cols = [],
        separator = ' ',
        newColumnName = 'Merged',
        keepOriginals = true,
      } = p;
      if (!Array.isArray(cols) || cols.length < 2) {
        return { records, typeOverrides: nextOverrides };
      }
      const order = getColumnOrder(records);
      const targetName = makeUniqueColName(String(newColumnName || 'Merged'), order);
      const colSet = new Set<string>(cols);

      const next = records.map((row) => {
        const mergedVal = cols
          .map((c) => (isBlank(row[c]) ? '' : String(row[c])))
          .filter((s) => s !== '')
          .join(separator);
        const out: DataRecord = {};
        order.forEach((k) => {
          if (keepOriginals || !colSet.has(k)) {
            out[k] = row[k];
          }
        });
        out[targetName] = mergedVal;
        return out;
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'unpivot_columns': {
      const {
        columns: unpivotCols = [],
        attributeName = 'Attribute',
        valueName = 'Value',
      } = p;
      if (!Array.isArray(unpivotCols) || unpivotCols.length === 0) {
        return { records, typeOverrides: nextOverrides };
      }
      const order = getColumnOrder(records);
      const unpivotSet = new Set<string>(unpivotCols);
      const idCols = order.filter((c) => !unpivotSet.has(c));
      const attrCol = makeUniqueColName(String(attributeName || 'Attribute'), idCols);
      const valCol = makeUniqueColName(String(valueName || 'Value'), [...idCols, attrCol]);

      const next: DataRecord[] = [];
      records.forEach((row) => {
        unpivotCols.forEach((col) => {
          const out: DataRecord = {};
          idCols.forEach((idC) => {
            out[idC] = row[idC];
          });
          out[attrCol] = col;
          out[valCol] = row[col];
          next.push(out);
        });
      });
      return { records: next, typeOverrides: {} };
    }

    case 'pivot_column': {
      const {
        indexColumn,
        pivotColumn,
        valueColumn,
        aggregation = 'sum',
      } = p as {
        indexColumn: string;
        pivotColumn: string;
        valueColumn: string;
        aggregation: 'sum' | 'avg' | 'count' | 'min' | 'max';
      };
      if (!indexColumn || !pivotColumn || !valueColumn) {
        return { records, typeOverrides: nextOverrides };
      }

      const pivotKeysSet = new Set<string>();
      const rowBuckets = new Map<string, Map<string, number[]>>();

      records.forEach((row) => {
        const idxVal = isBlank(row[indexColumn]) ? '(Blank)' : String(row[indexColumn]);
        const pivVal = isBlank(row[pivotColumn]) ? '(Blank)' : String(row[pivotColumn]);
        pivotKeysSet.add(pivVal);

        if (!rowBuckets.has(idxVal)) rowBuckets.set(idxVal, new Map());
        const pivMap = rowBuckets.get(idxVal)!;
        if (!pivMap.has(pivVal)) pivMap.set(pivVal, []);
        const num = parseNumericCell(row[valueColumn]);
        pivMap.get(pivVal)!.push(num !== null ? num : 1);
      });

      const pivotKeys = Array.from(pivotKeysSet).slice(0, 40);
      const next: DataRecord[] = [];

      rowBuckets.forEach((pivMap, idxVal) => {
        const out: DataRecord = { [indexColumn]: idxVal };
        pivotKeys.forEach((pk) => {
          const vals = pivMap.get(pk) || [];
          if (vals.length === 0) {
            out[pk] = 0;
          } else if (aggregation === 'count') {
            out[pk] = vals.length;
          } else if (aggregation === 'sum') {
            out[pk] = Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100;
          } else if (aggregation === 'avg') {
            out[pk] = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
          } else if (aggregation === 'min') {
            out[pk] = Math.min(...vals);
          } else if (aggregation === 'max') {
            out[pk] = Math.max(...vals);
          }
        });
        next.push(out);
      });

      return { records: next, typeOverrides: {} };
    }

    case 'transpose': {
      if (records.length === 0) return { records, typeOverrides: nextOverrides };
      const order = getColumnOrder(records);
      const cappedRows = records.slice(0, 50);
      const next: DataRecord[] = order.map((colKey) => {
        const out: DataRecord = { Column: colKey };
        cappedRows.forEach((row, idx) => {
          out[`Row_${idx + 1}`] = row[colKey];
        });
        return out;
      });
      return { records: next, typeOverrides: {} };
    }

    case 'add_conditional_column': {
      const {
        newColumnName = 'Conditional',
        rules = [],
        elseValue = '',
      } = p as {
        newColumnName: string;
        rules: { column: string; operator: string; value: string; output: string }[];
        elseValue: string;
      };
      const order = getColumnOrder(records);
      const colName = makeUniqueColName(String(newColumnName || 'Conditional'), order);
      const next = records.map((row) => {
        let matched = elseValue;
        for (const rule of rules) {
          if (rule.column && evaluateCondition(row[rule.column], rule.operator, rule.value)) {
            matched = rule.output;
            break;
          }
        }
        const num = parseNumericCell(matched);
        return { ...row, [colName]: num !== null ? num : matched };
      });
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'add_index_column': {
      const { startAt = 1, columnName = 'Index' } = p;
      const order = getColumnOrder(records);
      const colName = makeUniqueColName(String(columnName || 'Index'), order);
      const start = Number(startAt) || 0;
      const next = records.map((row, idx) => ({
        [colName]: start + idx,
        ...row,
      }));
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'duplicate_column': {
      const { column } = p;
      if (!column) return { records, typeOverrides: nextOverrides };
      const order = getColumnOrder(records);
      const copyName = makeUniqueColName(`${column}_Copy`, order);
      const next = records.map((row) => ({
        ...row,
        [copyName]: row[column],
      }));
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'add_custom_column': {
      const { newColumnName = 'Custom', formula = '' } = p;
      if (!formula.trim()) return { records, typeOverrides: nextOverrides };
      const order = getColumnOrder(records);
      const colName = makeUniqueColName(String(newColumnName || 'Custom'), order);
      const inferred = inferColumns(records);
      const next = records.map((row) => ({
        ...row,
        [colName]: evaluateFormula(formula, row, inferred),
      }));
      return { records: next, typeOverrides: nextOverrides };
    }

    case 'append_rows': {
      const appended: DataRecord[] = Array.isArray(p.rows) ? p.rows : [];
      if (appended.length === 0) return { records, typeOverrides: nextOverrides };
      const allCols = Array.from(
        new Set([...getColumnOrder(records), ...getColumnOrder(appended)])
      );
      const normalized = [...records, ...appended].map((row) => {
        const out: DataRecord = {};
        allCols.forEach((c) => {
          out[c] = row[c] !== undefined ? row[c] : null;
        });
        return out;
      });
      return { records: normalized, typeOverrides: nextOverrides };
    }

    case 'merge_lookup': {
      const {
        leftKey,
        rightKey,
        rightRows = [],
        columnsToInclude = [],
        prefix = '',
      } = p as {
        leftKey: string;
        rightKey: string;
        rightRows: DataRecord[];
        columnsToInclude: string[];
        prefix?: string;
      };
      if (!leftKey || !rightKey || rightRows.length === 0 || columnsToInclude.length === 0) {
        return { records, typeOverrides: nextOverrides };
      }

      const lookupMap = new Map<string, DataRecord>();
      rightRows.forEach((r) => {
        const k = String(r[rightKey] ?? '').trim().toLowerCase();
        if (k && !lookupMap.has(k)) lookupMap.set(k, r);
      });

      const order = getColumnOrder(records);
      const colMap: Record<string, string> = {};
      const used = [...order];
      columnsToInclude.forEach((c) => {
        const desired = prefix ? `${prefix}_${c}` : c;
        const unique = makeUniqueColName(desired, used);
        used.push(unique);
        colMap[c] = unique;
      });

      const next = records.map((row) => {
        const lk = String(row[leftKey] ?? '').trim().toLowerCase();
        const match = lookupMap.get(lk);
        const out: DataRecord = { ...row };
        columnsToInclude.forEach((c) => {
          out[colMap[c]] = match ? match[c] ?? null : null;
        });
        return out;
      });

      return { records: next, typeOverrides: nextOverrides };
    }

    default:
      return { records, typeOverrides: nextOverrides };
  }
}

/**
 * Executes an ordered pipeline of Power Query steps starting from raw sourceRecords.
 * Pass `upToStepIndex` (0-based, or -1 for raw Source) for Power Query time-travel preview.
 */
export function runQueryPipeline(
  sourceRecords: DataRecord[],
  steps: QueryStep[],
  upToStepIndex?: number
): QueryExecutionResult {
  try {
    let current = sourceRecords.map((r) => ({ ...r }));
    let typeOverrides: Record<string, ColumnType> = {};

    const limit =
      upToStepIndex === undefined ? steps.length - 1 : Math.min(upToStepIndex, steps.length - 1);

    for (let i = 0; i <= limit; i++) {
      const res = applySingleQueryStep(current, steps[i], typeOverrides);
      current = res.records;
      typeOverrides = res.typeOverrides;
    }

    const columnOrder = getColumnOrder(current);
    const inferred = inferColumns(current);
    const columns: ColumnMeta[] = inferred.map((col) =>
      typeOverrides[col.key] ? { ...col, type: typeOverrides[col.key] } : col
    );

    return { records: current, columns, columnOrder };
  } catch (err: any) {
    return {
      records: sourceRecords,
      columns: inferColumns(sourceRecords),
      columnOrder: getColumnOrder(sourceRecords),
      error: err?.message || 'Error applying transformation step.',
    };
  }
}

/**
 * Computes Power Query-style column quality & distribution metrics for each column.
 */
export function profileColumns(
  records: DataRecord[],
  columns: ColumnMeta[]
): Record<string, ColumnProfile> {
  const result: Record<string, ColumnProfile> = {};
  const total = records.length;

  for (const col of columns) {
    let validCount = 0;
    let emptyCount = 0;
    const freq = new Map<string, number>();
    let min = Infinity;
    let max = -Infinity;
    let sum = 0;
    let numCount = 0;

    for (const row of records) {
      const v = row[col.key];
      if (isBlank(v)) {
        emptyCount++;
      } else {
        validCount++;
        const s = String(v);
        freq.set(s, (freq.get(s) || 0) + 1);
        if (col.type === 'number') {
          const n = parseNumericCell(v);
          if (n !== null) {
            if (n < min) min = n;
            if (n > max) max = n;
            sum += n;
            numCount++;
          }
        }
      }
    }

    let uniqueCount = 0;
    freq.forEach((cnt) => {
      if (cnt === 1) uniqueCount++;
    });

    result[col.key] = {
      key: col.key,
      total,
      validCount,
      emptyCount,
      validPct: total > 0 ? Math.round((validCount / total) * 100) : 0,
      emptyPct: total > 0 ? Math.round((emptyCount / total) * 100) : 0,
      distinctCount: freq.size,
      uniqueCount,
      min: numCount > 0 ? Math.round(min * 100) / 100 : undefined,
      max: numCount > 0 ? Math.round(max * 100) / 100 : undefined,
      avg: numCount > 0 ? Math.round((sum / numCount) * 100) / 100 : undefined,
    };
  }

  return result;
}

/**
 * Generates a readable Power Query M-style formula representation for the active step.
 */
export function formatStepFormula(step: QueryStep | null): string {
  if (!step) return '= Source';
  const p = step.params || {};
  switch (step.type) {
    case 'use_first_row_as_headers':
      return '= Table.PromoteHeaders(PreviousStep, [PromoteAllScalars=true])';
    case 'keep_top_rows':
      return `= Table.FirstN(PreviousStep, ${p.count})`;
    case 'remove_top_rows':
      return `= Table.Skip(PreviousStep, ${p.count})`;
    case 'remove_bottom_rows':
      return `= Table.RemoveLastN(PreviousStep, ${p.count})`;
    case 'remove_duplicates':
      return `= Table.Distinct(PreviousStep${
        p.columns?.length ? `, {${p.columns.map((c: string) => `"${c}"`).join(', ')}}` : ''
      })`;
    case 'remove_blank_rows':
      return `= Table.SelectRows(PreviousStep, each ${
        p.column ? `[${p.column}] <> null and [${p.column}] <> ""` : 'not List.IsEmpty(List.RemoveMatchingItems(Record.FieldValues(_), {"", null}))'
      })`;
    case 'filter_rows':
      return `= Table.SelectRows(PreviousStep, each [${p.column}] ${p.operator} "${p.value ?? ''}")`;
    case 'sort_rows':
      return `= Table.Sort(PreviousStep, {{"${p.column}", Order.${p.direction === 'desc' ? 'Descending' : 'Ascending'}}})`;
    case 'group_by':
      return `= Table.Group(PreviousStep, {${(p.groupColumns || []).map((c: string) => `"${c}"`).join(', ')}}, {${(p.aggregations || []).map((a: any) => `{"${a.newName}", ${a.operation}([${a.column}])}`).join(', ')}})`;
    case 'remove_columns':
      return `= Table.RemoveColumns(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}})`;
    case 'remove_other_columns':
      return `= Table.SelectColumns(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}})`;
    case 'rename_column':
      return `= Table.RenameColumns(PreviousStep, {{"${p.oldName}", "${p.newName}"}})`;
    case 'reorder_column':
      return `= Table.ReorderColumns(PreviousStep, "${p.column}" -> ${p.direction})`;
    case 'change_type':
      return `= Table.TransformColumnTypes(PreviousStep, {{"${p.column}", type ${p.targetType}}})`;
    case 'replace_values':
      return `= Table.ReplaceValue(PreviousStep, "${p.findValue ?? ''}", "${p.replaceWith ?? ''}", Replacer.${p.matchEntireCell ? 'ReplaceValue' : 'ReplaceText'}, {"${p.column}"})`;
    case 'fill_down':
      return `= Table.FillDown(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}})`;
    case 'fill_up':
      return `= Table.FillUp(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}})`;
    case 'text_transform':
      return `= Table.TransformColumns(PreviousStep, {{"${p.column}", Text.${p.operation}${p.argument ? `("${p.argument}")` : ''}}})`;
    case 'number_transform':
      return `= Table.TransformColumns(PreviousStep, {{"${p.column}", Number.${p.operation}(${p.argument ?? ''})}})`;
    case 'date_extract':
      return `= Table.${p.addAsNewColumn ? 'AddColumn' : 'TransformColumns'}(PreviousStep, "${p.column}_${p.part}", each Date.${p.part}([${p.column}]))`;
    case 'split_column':
      return `= Table.SplitColumn(PreviousStep, "${p.column}", Splitter.SplitTextByDelimiter("${p.delimiter}"))`;
    case 'merge_columns':
      return `= Table.CombineColumns(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}}, Combiner.CombineTextByDelimiter("${p.separator}"), "${p.newColumnName}")`;
    case 'unpivot_columns':
      return `= Table.Unpivot(PreviousStep, {${(p.columns || []).map((c: string) => `"${c}"`).join(', ')}}, "${p.attributeName}", "${p.valueName}")`;
    case 'pivot_column':
      return `= Table.Pivot(PreviousStep, List.Distinct([${p.pivotColumn}]), "${p.pivotColumn}", "${p.valueColumn}", List.${p.aggregation})`;
    case 'transpose':
      return '= Table.Transpose(PreviousStep)';
    case 'add_conditional_column':
      return `= Table.AddColumn(PreviousStep, "${p.newColumnName}", each if [${p.rules?.[0]?.column}] ${p.rules?.[0]?.operator} "${p.rules?.[0]?.value}" then "${p.rules?.[0]?.output}" else "${p.elseValue ?? ''}")`;
    case 'add_index_column':
      return `= Table.AddIndexColumn(PreviousStep, "${p.columnName || 'Index'}", ${p.startAt ?? 1}, 1)`;
    case 'duplicate_column':
      return `= Table.DuplicateColumn(PreviousStep, "${p.column}", "${p.column}_Copy")`;
    case 'add_custom_column':
      return `= Table.AddColumn(PreviousStep, "${p.newColumnName}", each ${p.formula})`;
    case 'append_rows':
      return `= Table.Combine({PreviousStep, "${p.sourceName || 'AppendedTable'}" (${p.rows?.length || 0} rows)})`;
    case 'merge_lookup':
      return `= Table.NestedJoin(PreviousStep, {"${p.leftKey}"}, "${p.sourceName || 'LookupTable'}", {"${p.rightKey}"}, JoinKind.LeftOuter)`;
    default:
      return '= PreviousStep';
  }
}
