export type Door = '3d' | '2d';

/** Which game "Jugar" opens. Raúl's call: change this one word, nothing else. */
export const PRIMARY_DOOR: Door = '3d';

/** The main button opens one game and the quick action always opens the other. */
export const doorsFor = (primary: Door): { main: Door; quick: Door } => ({
  main: primary,
  quick: primary === '3d' ? '2d' : '3d'
});
