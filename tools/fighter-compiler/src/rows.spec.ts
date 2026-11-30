import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import { FighterCsvError, readFighterRows } from './rows';
import { CSV_HEADER, CSV_VALID_ROW } from '../test/helpers';

const read = (...lines: string[]) => readFighterRows(parseCsv(lines.join('\n')));

function withField(column: string, value: string): string {
  const columns = CSV_HEADER.split(',');
  const cells = CSV_VALID_ROW.split(',');
  cells[columns.indexOf(column)] = value;
  return cells.join(',');
}

describe('readFighterRows', () => {
  it('converts a valid record', () => {
    const [row] = read(CSV_HEADER, CSV_VALID_ROW);
    expect(row).toMatchObject({
      row: 2,
      sourceId: 'a-1',
      name: 'Alpha',
      stance: 'Orthodox',
      slpm: 3.5,
      kd: 2,
      fightMinutes: 100,
      sigGround: 5,
    });
  });

  it('accepts columns in any order and ignores extra columns', () => {
    const header = ['extra', ...CSV_HEADER.split(',').reverse()].join(',');
    const record = ['x', ...CSV_VALID_ROW.split(',').reverse()].join(',');
    expect(read(header, record)[0]).toMatchObject({ sourceId: 'a-1', slpm: 3.5, strAcc: 45 });
  });

  it('numbers records so the header is row 1', () => {
    const rows = read(CSV_HEADER, CSV_VALID_ROW, CSV_VALID_ROW.replace('a-1', 'a-2'));
    expect(rows.map((r) => r.row)).toEqual([2, 3]);
  });

  it('rejects an empty file', () => {
    expect(() => readFighterRows([])).toThrow(/missing header/);
  });

  it('rejects a missing column', () => {
    const header = CSV_HEADER.replace(',strDef', '');
    const record = CSV_VALID_ROW.replace(',55', '');
    expect(() => read(header, record)).toThrow(/missing column "strDef"/);
  });

  it('rejects a duplicate header column', () => {
    expect(() => read(`${CSV_HEADER},slpm`, `${CSV_VALID_ROW},1`)).toThrow(
      /duplicate column "slpm"/,
    );
  });

  it('rejects a record with the wrong number of fields and names the row', () => {
    expect(() => read(CSV_HEADER, CSV_VALID_ROW, 'a-2,Beta')).toThrow(
      /row 3: expected 17 fields, got 2/,
    );
  });

  it.each(['abc', '', '1,5', 'NaN', 'Infinity', '0x10'])(
    'rejects unparsable number "%s"',
    (bad) => {
      const record = withField('slpm', bad === '1,5' ? '"1,5"' : bad);
      expect(() => read(CSV_HEADER, record)).toThrow(/row 2: column "slpm" is not a number/);
    },
  );

  it.each([
    ['slpm', '-0.1'],
    ['sapm', '-1'],
    ['strAcc', '100.5'],
    ['strAcc', '-1'],
    ['strDef', '101'],
    ['fightMinutes', '0'],
    ['fightMinutes', '-5'],
    ['kd', '-1'],
    ['wins', '-1'],
    ['sigHead', '-3'],
    ['sigClinch', '-3'],
  ])('rejects %s = %s as out of range', (column, value) => {
    expect(() => read(CSV_HEADER, withField(column, value))).toThrow(
      new RegExp(`row 2: column "${column}" must be`),
    );
  });

  it.each(['kd', 'wins', 'winsKo'])('rejects a non-integer %s', (column) => {
    expect(() => read(CSV_HEADER, withField(column, '2.5'))).toThrow(
      new RegExp(`column "${column}" must be an integer`),
    );
  });

  it('accepts boundary values', () => {
    const record = withField('strAcc', '100').replace('Orthodox', 'Switch');
    expect(read(CSV_HEADER, record)[0]).toMatchObject({ strAcc: 100, stance: 'Switch' });
  });

  it('rejects winsKo greater than wins', () => {
    expect(() => read(CSV_HEADER, withField('winsKo', '11'))).toThrow(
      /row 2: winsKo \(11\) cannot exceed wins \(10\)/,
    );
  });

  it('rejects an unknown stance', () => {
    expect(() => read(CSV_HEADER, withField('stance', 'Open Stance'))).toThrow(
      /row 2: column "stance"/,
    );
  });

  it('rejects an empty sourceId', () => {
    expect(() => read(CSV_HEADER, withField('sourceId', ''))).toThrow(/column "sourceId" is empty/);
  });

  it('rejects a duplicate sourceId and names the second row', () => {
    expect(() => read(CSV_HEADER, CSV_VALID_ROW, CSV_VALID_ROW)).toThrow(
      /row 3: duplicate sourceId "a-1"/,
    );
  });

  it('throws FighterCsvError', () => {
    expect(() => read(CSV_HEADER, withField('slpm', 'x'))).toThrow(FighterCsvError);
  });
});
