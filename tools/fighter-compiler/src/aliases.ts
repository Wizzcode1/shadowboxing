export interface AliasEntry {
  name: string;
}

/** `sourceId` → alias (the changed name, ADR-0008). */
export type AliasMap = Record<string, AliasEntry>;

export interface ResolvedAlias {
  id: string;
  name: string;
}

export class AliasError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AliasError';
  }
}

/** Lowercase `a-z0-9-` slug without diacritics; may be empty for names without letters. */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Validates the parsed aliases JSON. */
export function parseAliases(json: unknown): AliasMap {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new AliasError('aliases must be an object mapping sourceId to { "name": "..." }');
  }
  const aliases: AliasMap = {};
  for (const [sourceId, entry] of Object.entries(json)) {
    const name = (entry as { name?: unknown } | null)?.name;
    if (typeof name !== 'string' || name.trim() === '') {
      throw new AliasError(`alias for "${sourceId}" needs a non-empty "name"`);
    }
    aliases[sourceId] = { name: name.trim() };
  }
  return aliases;
}

/** Resolves `sourceId` → `{ id, name }`; throws on duplicate alias names or ids. */
export function resolveAliases(aliases: AliasMap): Map<string, ResolvedAlias> {
  const resolved = new Map<string, ResolvedAlias>();
  const sourceByName = new Map<string, string>();
  const sourceById = new Map<string, string>();
  for (const [sourceId, { name }] of Object.entries(aliases)) {
    const id = slugify(name);
    if (id === '') {
      throw new AliasError(`alias "${name}" (sourceId "${sourceId}") has no letters or digits`);
    }
    const sameName = sourceByName.get(name);
    if (sameName !== undefined) {
      throw new AliasError(
        `duplicate alias "${name}" for sourceIds "${sameName}" and "${sourceId}"`,
      );
    }
    const sameId = sourceById.get(id);
    if (sameId !== undefined) {
      throw new AliasError(
        `duplicate id "${id}" from aliases of sourceIds "${sameId}" and "${sourceId}"`,
      );
    }
    sourceByName.set(name, sourceId);
    sourceById.set(id, sourceId);
    resolved.set(sourceId, { id, name });
  }
  return resolved;
}
