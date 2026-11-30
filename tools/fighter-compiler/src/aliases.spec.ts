import { describe, expect, it } from 'vitest';
import { AliasError, parseAliases, resolveAliases, slugify } from './aliases';

describe('slugify', () => {
  it('lowercases and joins words with hyphens', () => {
    expect(slugify('Connie McGroger')).toBe('connie-mcgroger');
  });

  it('strips diacritics and punctuation', () => {
    expect(slugify("Zoë  O'Brien-Lukas!")).toBe('zoe-o-brien-lukas');
  });

  it('returns an empty string for names without letters or digits', () => {
    expect(slugify('***')).toBe('');
  });
});

describe('parseAliases', () => {
  it('accepts an empty object and trims names', () => {
    expect(parseAliases({})).toEqual({});
    expect(parseAliases({ a: { name: '  Bob Fist ' } })).toEqual({ a: { name: 'Bob Fist' } });
  });

  it.each([null, [], 'x', 5])('rejects a non-object root (%j)', (json) => {
    expect(() => parseAliases(json)).toThrow(AliasError);
  });

  it.each([{ a: {} }, { a: { name: '' } }, { a: { name: 5 } }, { a: null }])(
    'rejects an entry without a name (%j)',
    (json) => {
      expect(() => parseAliases(json)).toThrow(/needs a non-empty "name"/);
    },
  );
});

describe('resolveAliases', () => {
  it('maps sourceId to id and name', () => {
    const resolved = resolveAliases({ a: { name: 'Bob Fist' }, b: { name: 'Al Jab' } });
    expect(resolved.get('a')).toEqual({ id: 'bob-fist', name: 'Bob Fist' });
    expect(resolved.get('b')).toEqual({ id: 'al-jab', name: 'Al Jab' });
  });

  it('rejects the same alias used twice', () => {
    expect(() => resolveAliases({ a: { name: 'Bob Fist' }, b: { name: 'Bob Fist' } })).toThrow(
      /duplicate alias "Bob Fist"/,
    );
  });

  it('rejects different aliases producing the same id', () => {
    expect(() => resolveAliases({ a: { name: 'Bob Fist' }, b: { name: 'bob-fist' } })).toThrow(
      /duplicate id "bob-fist"/,
    );
  });

  it('rejects an alias that yields no id', () => {
    expect(() => resolveAliases({ a: { name: '---' } })).toThrow(/no letters or digits/);
  });
});
