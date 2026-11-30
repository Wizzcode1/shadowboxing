import { describe, expect, it } from 'vitest';
import { CsvParseError, parseCsv } from './csv';

describe('parseCsv', () => {
  it('parses a header and records with LF line breaks', () => {
    expect(parseCsv('a,b\n1,2\n3,4\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('handles CRLF and a missing trailing newline', () => {
    expect(parseCsv('a,b\r\n1,2\r\n3,4')).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4'],
    ]);
  });

  it('parses quoted fields with commas, escaped quotes and embedded newlines', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n"line1\nline2",z\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['line1\nline2', 'z'],
    ]);
  });

  it('keeps empty fields and distinguishes an empty quoted field from a blank line', () => {
    expect(parseCsv('a,b,c\n1,,3\n\n"",x,y\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
      ['', 'x', 'y'],
    ]);
  });

  it('strips a UTF-8 byte order mark', () => {
    expect(parseCsv('\uFEFFa,b\n1,2')[0]).toEqual(['a', 'b']);
  });

  it('returns no records for empty input', () => {
    expect(parseCsv('')).toEqual([]);
  });

  it.each([
    ['unterminated quote', 'a\n"open'],
    ['quote inside an unquoted field', 'a\nab"c"'],
    ['text after a closing quote', 'a\n"x"y'],
  ])('rejects %s', (_name, text) => {
    expect(() => parseCsv(text)).toThrow(CsvParseError);
  });
});
