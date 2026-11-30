import {
  FIGHTER_LIBRARY_FORMAT,
  FIGHTER_LIBRARY_VERSION,
  PUNCH_TYPES,
  type FighterLibrary,
} from '@shadowboxing/game-core';
import { roundShare } from './stats';

/**
 * Canonical text of the library (docs/mvp2-spec.md §5.6): fighters sorted by `id`, fixed key
 * order, numbers rounded to 3 places, 2-space indent, trailing `\n`, no timestamps.
 */
export function serializeLibrary(library: FighterLibrary): string {
  const fighters = [...library.fighters]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((fighter) => ({
      id: fighter.id,
      name: fighter.name,
      stance: fighter.stance,
      archetype: fighter.archetype,
      params: {
        tempo: roundShare(fighter.params.tempo),
        accuracy: roundShare(fighter.params.accuracy),
        power: roundShare(fighter.params.power),
        defense: roundShare(fighter.params.defense),
        aggression: roundShare(fighter.params.aggression),
      },
      targets: {
        head: roundShare(fighter.targets.head),
        body: roundShare(fighter.targets.body),
        legs: roundShare(fighter.targets.legs),
      },
      punchMix: Object.fromEntries(
        PUNCH_TYPES.map((type) => [type, roundShare(fighter.punchMix[type])]),
      ),
    }));
  const document = { format: FIGHTER_LIBRARY_FORMAT, v: FIGHTER_LIBRARY_VERSION, fighters };
  return `${JSON.stringify(document, null, 2)}\n`;
}
