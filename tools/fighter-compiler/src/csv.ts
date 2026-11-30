export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvParseError';
  }
}

const BOM = 0xfeff;

/**
 * Minimal RFC 4180 parser: `,` separator, quoted fields (with `""` escapes and embedded
 * newlines), `\r\n` and `\n` line breaks. Blank lines are skipped. Returns all records,
 * the header included.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let afterQuote = false;
  let rowQuoted = false;

  const endField = (): void => {
    row.push(field);
    field = '';
    afterQuote = false;
  };
  const endRow = (): void => {
    endField();
    const blank = row.length === 1 && row[0] === '' && !rowQuoted;
    if (!blank) {
      rows.push(row);
    }
    row = [];
    rowQuoted = false;
  };
  const fail = (message: string): never => {
    throw new CsvParseError(`CSV record ${rows.length + 1}: ${message}`);
  };

  let i = text.charCodeAt(0) === BOM ? 1 : 0;
  while (i < text.length) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        afterQuote = true;
      } else {
        field += char;
      }
      i += 1;
      continue;
    }

    if (char === '"') {
      if (field !== '' || afterQuote) {
        fail('unexpected quote inside a field');
      }
      inQuotes = true;
      rowQuoted = true;
    } else if (char === ',') {
      endField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      endRow();
    } else if (afterQuote) {
      fail('unexpected text after a closing quote');
    } else {
      field += char;
    }
    i += 1;
  }

  if (inQuotes) {
    fail('unterminated quoted field');
  }
  if (field !== '' || row.length > 0 || rowQuoted) {
    endRow();
  }
  return rows;
}
