import type { FighterRow } from '../src/rows';

let counter = 0;

/** A valid, unremarkable row; override only what a test cares about. */
export function makeRow(overrides: Partial<FighterRow> = {}): FighterRow {
  counter += 1;
  return {
    row: counter + 1,
    sourceId: `t-${counter}`,
    name: `Test ${counter}`,
    stance: 'Orthodox',
    slpm: 3,
    strAcc: 45,
    sapm: 3,
    strDef: 55,
    kd: 1,
    fightMinutes: 100,
    wins: 10,
    winsKo: 3,
    sigHead: 60,
    sigBody: 30,
    sigLeg: 10,
    sigDistance: 90,
    sigClinch: 5,
    sigGround: 5,
    ...overrides,
  };
}

export const CSV_HEADER =
  'sourceId,name,stance,slpm,strAcc,sapm,strDef,kd,fightMinutes,wins,winsKo,sigHead,sigBody,sigLeg,sigDistance,sigClinch,sigGround';

export const CSV_VALID_ROW = 'a-1,Alpha,Orthodox,3.5,45,3,55,2,100,10,4,60,30,10,90,5,5';
