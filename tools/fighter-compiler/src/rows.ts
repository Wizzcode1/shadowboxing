export type SourceStance = 'Orthodox' | 'Southpaw' | 'Switch';

/** One validated record of the input CSV (docs/mvp2-spec.md §5.1). */
export interface FighterRow {
  /** 1-based CSV record number (the header is record 1). */
  row: number;
  sourceId: string;
  name: string;
  stance: SourceStance;
  slpm: number;
  strAcc: number;
  sapm: number;
  strDef: number;
  kd: number;
  fightMinutes: number;
  wins: number;
  winsKo: number;
  sigHead: number;
  sigBody: number;
  sigLeg: number;
  sigDistance: number;
  sigClinch: number;
  sigGround: number;
}

export class FighterCsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FighterCsvError';
  }
}

const STANCES: readonly SourceStance[] = ['Orthodox', 'Southpaw', 'Switch'];
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

type NumericColumn = Exclude<keyof FighterRow, 'row' | 'sourceId' | 'name' | 'stance'>;

interface NumericRule {
  integer?: boolean;
  min: number;
  /** Lower bound is exclusive (`fightMinutes > 0`). */
  exclusiveMin?: boolean;
  max?: number;
}

const NUMERIC_RULES: Record<NumericColumn, NumericRule> = {
  slpm: { min: 0 },
  strAcc: { min: 0, max: 100 },
  sapm: { min: 0 },
  strDef: { min: 0, max: 100 },
  kd: { min: 0, integer: true },
  fightMinutes: { min: 0, exclusiveMin: true },
  wins: { min: 0, integer: true },
  winsKo: { min: 0, integer: true },
  sigHead: { min: 0 },
  sigBody: { min: 0 },
  sigLeg: { min: 0 },
  sigDistance: { min: 0 },
  sigClinch: { min: 0 },
  sigGround: { min: 0 },
};

const NUMERIC_COLUMNS = Object.keys(NUMERIC_RULES) as NumericColumn[];
const REQUIRED_COLUMNS = ['sourceId', 'name', 'stance', ...NUMERIC_COLUMNS];

function parseNumber(raw: string, column: NumericColumn, where: string): number {
  const text = raw.trim();
  if (!NUMBER_PATTERN.test(text)) {
    throw new FighterCsvError(`${where}: column "${column}" is not a number ("${raw}")`);
  }
  const value = Number(text);
  const rule = NUMERIC_RULES[column];
  if (rule.integer && !Number.isInteger(value)) {
    throw new FighterCsvError(`${where}: column "${column}" must be an integer (got ${value})`);
  }
  const belowMin = rule.exclusiveMin ? value <= rule.min : value < rule.min;
  if (belowMin || (rule.max !== undefined && value > rule.max)) {
    const range =
      rule.max === undefined
        ? `${rule.exclusiveMin ? '>' : '≥'} ${rule.min}`
        : `between ${rule.min} and ${rule.max}`;
    throw new FighterCsvError(`${where}: column "${column}" must be ${range} (got ${value})`);
  }
  return value;
}

/**
 * Validates parsed CSV records (header first) and converts them to {@link FighterRow}s.
 * Throws {@link FighterCsvError} naming the first offending record.
 */
export function readFighterRows(records: readonly (readonly string[])[]): FighterRow[] {
  const header = records[0]?.map((cell) => cell.trim());
  if (!header) {
    throw new FighterCsvError('CSV is empty (missing header)');
  }
  const columnIndex = new Map<string, number>();
  header.forEach((name, index) => {
    if (columnIndex.has(name)) {
      throw new FighterCsvError(`duplicate column "${name}" in header`);
    }
    columnIndex.set(name, index);
  });
  for (const column of REQUIRED_COLUMNS) {
    if (!columnIndex.has(column)) {
      throw new FighterCsvError(`missing column "${column}"`);
    }
  }

  const seenSourceIds = new Set<string>();
  return records.slice(1).map((record, offset) => {
    const row = offset + 2;
    const where = `row ${row}`;
    if (record.length !== header.length) {
      throw new FighterCsvError(`${where}: expected ${header.length} fields, got ${record.length}`);
    }
    const cell = (column: string): string => record[columnIndex.get(column)!]!;

    const sourceId = cell('sourceId').trim();
    if (sourceId === '') {
      throw new FighterCsvError(`${where}: column "sourceId" is empty`);
    }
    if (seenSourceIds.has(sourceId)) {
      throw new FighterCsvError(`${where}: duplicate sourceId "${sourceId}"`);
    }
    seenSourceIds.add(sourceId);

    const stance = STANCES.find((candidate) => candidate === cell('stance').trim());
    if (!stance) {
      throw new FighterCsvError(
        `${where}: column "stance" must be one of ${STANCES.join(', ')} ("${cell('stance')}")`,
      );
    }

    const numbers = Object.fromEntries(
      NUMERIC_COLUMNS.map((column) => [column, parseNumber(cell(column), column, where)]),
    ) as Record<NumericColumn, number>;
    if (numbers.winsKo > numbers.wins) {
      throw new FighterCsvError(
        `${where}: winsKo (${numbers.winsKo}) cannot exceed wins (${numbers.wins})`,
      );
    }

    return { row, sourceId, name: cell('name').trim(), stance, ...numbers };
  });
}
