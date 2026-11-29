import { keyToLabel } from './recorder-hotkeys';

describe('keyToLabel', () => {
  it.each([
    ['ArrowLeft', 'DODGE_LEFT'],
    ['ArrowRight', 'DODGE_RIGHT'],
    ['ArrowDown', 'DUCK'],
    [' ', 'NEUTRAL'],
  ])('maps %j to %s', (key, label) => {
    expect(keyToLabel(key)).toBe(label);
  });

  it('ignores other keys', () => {
    expect(keyToLabel('ArrowUp')).toBeNull();
    expect(keyToLabel('a')).toBeNull();
    expect(keyToLabel('toString')).toBeNull();
  });
});
