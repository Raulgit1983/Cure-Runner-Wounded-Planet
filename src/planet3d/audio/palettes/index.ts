import type { ChapterId } from '../../contracts';
import type { Palette } from '../palette';
import { chomper } from './chomper';
import { forest } from './forest';
import { moon } from './moon';
import { planetA } from './planet-a';
import { planetB } from './planet-b';
import { planetC } from './planet-c';

/** The one that is heard when nobody says otherwise. */
export const DEFAULT_VARIANT = 'a';
/** Three bands for the same planet, to choose from by ear. A player only ever carries the chosen one. */
export const planets: Readonly<Record<string, Palette>> = import.meta.env.DEV
  ? { a: planetA, b: planetB, c: planetC }
  : { [DEFAULT_VARIANT]: planetA };
/** While the game is being made, `?banda=b` puts another band on the planet. */
const asked = () =>
  import.meta.env.DEV && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('banda') : null;

export const paletteOf = (id: ChapterId, variant?: string): Palette => {
  switch (id) {
    case 'wounded-planet': return planets[variant ?? asked() ?? DEFAULT_VARIANT] ?? planets[DEFAULT_VARIANT];
    case 'moonlight-mountain': return moon;
    case 'black-forest': return forest;
    case 'chomper': return chomper;
  }
};
