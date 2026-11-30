import type { CalibrationFailureReason, CalibrationWarning } from '@shadowboxing/pose-core';

export const FAILURE_TEXT: Record<CalibrationFailureReason, string> = {
  NOT_ENOUGH_FRAMES:
    'Zebrano za mało klatek. Sprawdź, czy kamera działa płynnie, i spróbuj ponownie.',
  LOW_VISIBILITY:
    'Nie widać wyraźnie barków i głowy. Cofnij się tak, by w kadrze była głowa i barki, i popraw oświetlenie.',
  TOO_MUCH_MOVEMENT: 'Za dużo ruchu. Stój nieruchomo w gardzie przez cały czas kalibracji.',
};

export const WARNING_TEXT: Record<CalibrationWarning, string> = {
  TOO_CLOSE: 'Stoisz za blisko kamery — cofnij się.',
  TOO_FAR: 'Stoisz za daleko od kamery — podejdź bliżej.',
};
