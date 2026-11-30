import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFighterLibrary } from '@shadowboxing/game-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCompileCli, type CompileOutput } from './compile';

const fixture = (name: string): string =>
  fileURLToPath(new URL(`../test/fixtures/${name}`, import.meta.url));

function capture(): CompileOutput & { logs: string[]; errors: string[] } {
  const logs: string[] = [];
  const errors: string[] = [];
  return { logs, errors, log: (m) => logs.push(m), error: (m) => errors.push(m) };
}

describe('runCompileCli', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'fighter-compiler-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const args = (out: string, extra: string[] = []) => [
    '--input',
    fixture('sample.csv'),
    '--aliases',
    fixture('aliases.sample.json'),
    '--out',
    out,
    ...extra,
  ];

  it('writes a valid library and prints a summary', async () => {
    const out = join(dir, 'nested', 'fighters.v1.json');
    const output = capture();
    expect(await runCompileCli(args(out), output)).toBe(0);

    const library = parseFighterLibrary(JSON.parse(await readFile(out, 'utf8')));
    expect(library.fighters).toHaveLength(9);

    const text = output.logs.join('\n');
    expect(text).toContain('Fighters: 9');
    expect(text).toMatch(/Archetypes: power \d, volume \d, pressure \d, counter \d, technician \d/);
    expect(text).toContain('Skipped: 4');
    expect(text).toContain('fx-010');
    expect(text).toContain('no alias');
    expect(output.errors).toEqual([]);
  });

  it('writes identical files on two runs', async () => {
    const first = join(dir, 'first.json');
    const second = join(dir, 'second.json');
    await runCompileCli(args(first), capture());
    await runCompileCli(args(second), capture());
    expect(await readFile(first, 'utf8')).toBe(await readFile(second, 'utf8'));
  });

  it('fails with a non-zero code on a missing input file', async () => {
    const output = capture();
    const code = await runCompileCli(
      ['--input', join(dir, 'missing.csv'), '--out', join(dir, 'o.json')],
      output,
    );
    expect(code).toBe(1);
    expect(output.errors.join('\n')).toContain('Cannot read input');
  });

  it('fails on an empty library, lists skipped fighters and writes nothing', async () => {
    const out = join(dir, 'empty.json');
    const aliases = join(dir, 'aliases.json');
    await writeFile(aliases, '{}');
    const output = capture();
    const code = await runCompileCli(
      ['--input', fixture('sample.csv'), '--aliases', aliases, '--out', out],
      output,
    );
    expect(code).toBe(1);
    expect(output.errors.join('\n')).toContain('No fighters left');
    expect(output.errors.join('\n')).toContain('fx-001');
    await expect(readFile(out, 'utf8')).rejects.toThrow();
  });

  it('fails on invalid CSV with the row number', async () => {
    const csv = join(dir, 'bad.csv');
    const good = await readFile(fixture('sample.csv'), 'utf8');
    await writeFile(csv, good.replace('3.40,48', 'abc,48'));
    const output = capture();
    const code = await runCompileCli(
      ['--input', csv, '--aliases', fixture('aliases.sample.json'), '--out', join(dir, 'o.json')],
      output,
    );
    expect(code).toBe(1);
    expect(output.errors.join('\n')).toMatch(/row 2: column "slpm"/);
  });

  it('fails on invalid aliases JSON', async () => {
    const aliases = join(dir, 'aliases.json');
    await writeFile(aliases, '{ nope');
    const output = capture();
    const code = await runCompileCli(
      ['--input', fixture('sample.csv'), '--aliases', aliases, '--out', join(dir, 'o.json')],
      output,
    );
    expect(code).toBe(1);
    expect(output.errors.join('\n')).toContain('Invalid JSON');
  });

  it('returns 2 and prints usage for unknown options', async () => {
    const output = capture();
    expect(await runCompileCli(['--bogus'], output)).toBe(2);
    expect(output.errors.join('\n')).toContain('Usage: pnpm fighters:compile');
  });
});
