import type { z } from 'zod';
import { fighterLibrarySchema, type FighterLibrary } from './schema';

const MAX_REPORTED_ISSUES = 5;

export class FighterLibraryParseError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid sbx-fighters library: ${issues.join('; ')}`);
    this.name = 'FighterLibraryParseError';
    this.issues = issues;
  }
}

/** Formats a Zod issue path as e.g. `fighters[3].punchMix`. */
export function formatIssuePath(path: readonly PropertyKey[]): string {
  if (path.length === 0) {
    return '(root)';
  }
  return path
    .map((segment, index) => {
      if (typeof segment === 'number') {
        return `[${segment}]`;
      }
      const key = String(segment);
      return index === 0 ? key : `.${key}`;
    })
    .join('');
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => `${formatIssuePath(issue.path)}: ${issue.message}`);
}

/**
 * Validates an already JSON-parsed sbx-fighters v1 library.
 * Throws {@link FighterLibraryParseError} listing the failing field paths.
 */
export function parseFighterLibrary(json: unknown): FighterLibrary {
  const result = fighterLibrarySchema.safeParse(json);
  if (!result.success) {
    throw new FighterLibraryParseError(describeIssues(result.error));
  }
  return result.data;
}
