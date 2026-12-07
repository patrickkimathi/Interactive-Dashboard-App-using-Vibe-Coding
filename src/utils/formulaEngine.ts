import { CalculatedField, ColumnMeta, DataRecord } from '../types/dashboard';

type TokenType = 'NUMBER' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA';

interface Token {
  type: TokenType;
  value: string;
}

const SUPPORTED_FUNCTIONS = new Set(['abs', 'round', 'min', 'max', 'floor', 'ceil']);

/**
 * Tokenizes an arithmetic formula string safely without eval().
 * Supports numeric literals, +, -, *, /, parentheses, functions,
 * bare identifiers (e.g. sales), and bracketed column names (e.g. [Gross Sales]).
 */
function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Bracketed column identifier: [Column Name]
    if (ch === '[') {
      let end = input.indexOf(']', i + 1);
      if (end === -1) {
        throw new Error('Unclosed bracket "[" in column reference.');
      }
      const colName = input.slice(i + 1, end).trim();
      if (!colName) {
        throw new Error('Empty column reference "[]".');
      }
      tokens.push({ type: 'IDENT', value: colName });
      i = end + 1;
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      let start = i;
      let hasDot = ch === '.';
      i++;
      while (i < input.length) {
        if (/[0-9]/.test(input[i])) {
          i++;
        } else if (input[i] === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, i) });
      continue;
    }

    // Bare identifier or function name
    if (/[a-zA-Z_]/.test(ch)) {
      let start = i;
      i++;
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        i++;
      }
      tokens.push({ type: 'IDENT', value: input.slice(start, i) });
      continue;
    }

    // Operators
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'OP', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" in formula.`);
  }

  return tokens;
}

/**
 * Resolves a column reference (by exact key, case-insensitive key, or label)
 */
function resolveColumnKey(ref: string, columns: ColumnMeta[]): string | null {
  const exact = columns.find((c) => c.key === ref);
  if (exact) return exact.key;

  const lower = ref.toLowerCase();
  const byLowerKey = columns.find((c) => c.key.toLowerCase() === lower);
  if (byLowerKey) return byLowerKey.key;

  const byLabel = columns.find((c) => c.label.toLowerCase() === lower);
  if (byLabel) return byLabel.key;

  return null;
}

/**
 * Parses a numeric value from a record cell safely
 */
function toNumericValue(raw: unknown): number {
  if (typeof raw === 'number') return isFinite(raw) ? raw : 0;
  if (raw === null || raw === undefined || raw === '') return 0;
  const cleaned = String(raw).replace(/[$,€£%\s,]/g, '').trim();
  const parsed = Number(cleaned);
  return isFinite(parsed) ? parsed : 0;
}

/**
 * Recursive descent parser and evaluator for arithmetic expressions.
 * Grammar:
 *   expr   := term (('+' | '-') term)*
 *   term   := unary (('*' | '/') unary)*
 *   unary  := ('+' | '-') unary | primary
 *   primary:= NUMBER | IDENT '(' args ')' | IDENT | '(' expr ')'
 */
class ExpressionEvaluator {
  private pos = 0;
  private tokens: Token[];
  private resolver: (ident: string) => number;

  constructor(tokens: Token[], resolver: (ident: string) => number) {
    this.tokens = tokens;
    this.resolver = resolver;
  }

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error('Formula cannot be empty.');
    }
    const result = this.parseExpr();
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token "${this.tokens[this.pos].value}".`);
    }
    return result;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private parseExpr(): number {
    let left = this.parseTerm();
    while (this.peek()?.type === 'OP' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const op = this.consume().value;
      const right = this.parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parseUnary();
    while (this.peek()?.type === 'OP' && (this.peek()!.value === '*' || this.peek()!.value === '/')) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '*') {
        left = left * right;
      } else {
        left = right === 0 ? 0 : left / right;
      }
    }
    return left;
  }

  private parseUnary(): number {
    if (this.peek()?.type === 'OP' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const op = this.consume().value;
      const val = this.parseUnary();
      return op === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) {
      throw new Error('Unexpected end of formula.');
    }

    if (tok.type === 'NUMBER') {
      this.consume();
      return parseFloat(tok.value);
    }

    if (tok.type === 'IDENT') {
      this.consume();
      // Check for function call
      if (this.peek()?.type === 'LPAREN') {
        const fnName = tok.value.toLowerCase();
        if (!SUPPORTED_FUNCTIONS.has(fnName)) {
          throw new Error(`Unsupported function "${tok.value}". Supported: abs, round, floor, ceil, min, max.`);
        }
        this.consume(); // '('
        const args: number[] = [];
        if (this.peek()?.type !== 'RPAREN') {
          args.push(this.parseExpr());
          while (this.peek()?.type === 'COMMA') {
            this.consume();
            args.push(this.parseExpr());
          }
        }
        if (this.peek()?.type !== 'RPAREN') {
          throw new Error(`Missing closing parenthesis ")" for function "${tok.value}".`);
        }
        this.consume(); // ')'

        if (args.length === 0) {
          throw new Error(`Function "${tok.value}" requires at least 1 argument.`);
        }
        switch (fnName) {
          case 'abs':
            return Math.abs(args[0]);
          case 'round':
            return Math.round(args[0] * 100) / 100;
          case 'floor':
            return Math.floor(args[0]);
          case 'ceil':
            return Math.ceil(args[0]);
          case 'min':
            return Math.min(...args);
          case 'max':
            return Math.max(...args);
          default:
            return args[0];
        }
      }

      return this.resolver(tok.value);
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      const val = this.parseExpr();
      if (this.peek()?.type !== 'RPAREN') {
        throw new Error('Missing closing parenthesis ")".');
      }
      this.consume();
      return val;
    }

    throw new Error(`Unexpected token "${tok.value}".`);
  }
}

/**
 * Validates a formula against available columns without executing unsafe code.
 */
export function validateFormula(
  formula: string,
  columns: ColumnMeta[]
): { valid: boolean; error?: string; referencedKeys: string[] } {
  if (!formula || !formula.trim()) {
    return { valid: false, error: 'Enter a formula expression (e.g. profit / sales * 100).', referencedKeys: [] };
  }

  try {
    const tokens = tokenize(formula);
    const referencedKeys = new Set<string>();

    const evaluator = new ExpressionEvaluator(tokens, (ident) => {
      const colKey = resolveColumnKey(ident, columns);
      if (!colKey) {
        throw new Error(`Unknown column "${ident}". Use an existing column key or wrap in [brackets].`);
      }
      referencedKeys.add(colKey);
      return 1; // dummy value for syntax & column validation
    });

    evaluator.parse();
    return { valid: true, referencedKeys: Array.from(referencedKeys) };
  } catch (err: any) {
    return { valid: false, error: err.message || 'Invalid formula syntax.', referencedKeys: [] };
  }
}

/**
 * Evaluates a validated formula against a single DataRecord.
 */
export function evaluateFormula(
  formula: string,
  record: DataRecord,
  columns: ColumnMeta[]
): number {
  try {
    const tokens = tokenize(formula);
    const evaluator = new ExpressionEvaluator(tokens, (ident) => {
      const colKey = resolveColumnKey(ident, columns);
      if (!colKey) return 0;
      return toNumericValue(record[colKey]);
    });
    const value = evaluator.parse();
    if (!isFinite(value) || isNaN(value)) return 0;
    return Math.round(value * 100) / 100;
  } catch {
    return 0;
  }
}

/**
 * Computes all calculated fields across records and returns enriched records + updated columns.
 */
export function applyCalculatedFields(
  records: DataRecord[],
  baseColumns: ColumnMeta[],
  calculatedFields: CalculatedField[]
): { records: DataRecord[]; columns: ColumnMeta[] } {
  // Strip any previously computed calculated column metas from baseColumns
  const pureBaseColumns = baseColumns.filter((c) => !c.isCalculated);

  if (!calculatedFields || calculatedFields.length === 0) {
    return { records, columns: pureBaseColumns };
  }

  // Evaluate sequentially so later calculated fields can reference earlier ones!
  const activeColumns: ColumnMeta[] = [...pureBaseColumns];
  const enrichedRecords: DataRecord[] = records.map((row) => ({ ...row }));

  for (const field of calculatedFields) {
    let min = Infinity;
    let max = -Infinity;

    for (let i = 0; i < enrichedRecords.length; i++) {
      const val = evaluateFormula(field.formula, enrichedRecords[i], activeColumns);
      enrichedRecords[i][field.key] = val;
      if (val < min) min = val;
      if (val > max) max = val;
    }

    activeColumns.push({
      key: field.key,
      label: field.label,
      type: 'number',
      min: min !== Infinity ? min : 0,
      max: max !== -Infinity ? max : 0,
      isCurrency: field.isCurrency,
      isPercentage: field.isPercentage,
      isCalculated: true,
      formula: field.formula,
    });
  }

  return { records: enrichedRecords, columns: activeColumns };
}

/**
 * Generates helpful formula suggestions based on columns present in the dataset.
 */
export function suggestFormulas(columns: ColumnMeta[]): { label: string; formula: string; isCurrency?: boolean; isPercentage?: boolean }[] {
  const numCols = columns.filter((c) => c.type === 'number');
  const keys = new Set(numCols.map((c) => c.key.toLowerCase()));
  const findKey = (candidates: string[]) =>
    numCols.find((c) => candidates.some((cand) => c.key.toLowerCase().includes(cand)))?.key;

  const suggestions: { label: string; formula: string; isCurrency?: boolean; isPercentage?: boolean }[] = [];

  const profitKey = findKey(['profit']);
  const salesKey = findKey(['sales', 'revenue']);
  if (profitKey && salesKey) {
    suggestions.push({
      label: 'Profit Margin %',
      formula: `(${profitKey} / ${salesKey}) * 100`,
      isPercentage: true,
    });
  }

  const qtyKey = findKey(['quantity', 'units']);
  if (salesKey && qtyKey) {
    suggestions.push({
      label: 'Unit Price',
      formula: `${salesKey} / ${qtyKey}`,
      isCurrency: true,
    });
  }

  const ltvKey = findKey(['ltv']);
  const cacKey = findKey(['cac']);
  if (ltvKey && cacKey) {
    suggestions.push({
      label: 'LTV : CAC Ratio',
      formula: `${ltvKey} / ${cacKey}`,
    });
  }

  const clicksKey = findKey(['clicks']);
  const impKey = findKey(['impressions']);
  if (clicksKey && impKey) {
    suggestions.push({
      label: 'Click-Through Rate (CTR %)',
      formula: `(${clicksKey} / ${impKey}) * 100`,
      isPercentage: true,
    });
  }

  const convKey = findKey(['conversions']);
  if (convKey && clicksKey) {
    suggestions.push({
      label: 'Conversion Rate %',
      formula: `(${convKey} / ${clicksKey}) * 100`,
      isPercentage: true,
    });
  }

  const spendKey = findKey(['spend', 'cost']);
  if (spendKey && clicksKey && !keys.has('cpc')) {
    suggestions.push({
      label: 'Cost Per Click (CPC)',
      formula: `${spendKey} / ${clicksKey}`,
      isCurrency: true,
    });
  }

  // Fallback generic suggestion if dataset has >= 2 numeric columns and no domain matches
  if (suggestions.length === 0 && numCols.length >= 2) {
    suggestions.push({
      label: `${numCols[0].label} / ${numCols[1].label} Ratio`,
      formula: `[${numCols[0].key}] / [${numCols[1].key}]`,
    });
  }

  return suggestions;
}
