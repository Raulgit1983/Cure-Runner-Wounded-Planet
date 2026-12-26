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
/** Three bands for the same planet and the same song, to choose from by playing. */
export const planets: Readonly<Record<string, Palette>> = { a: planetA, b: planetB, c: planetC };

/**
 * The band that the address of the page asks for: `?banda=b`. In the published
 * game too, for whoever is given that address; nothing on screen says so and
 * nothing is stored. Whatever is not one of the three is the usual one.
 */
export const bandAsked = (address = typeof window === 'undefined' ? '' : window.location.search): string => {
  const asked = new URLSearchParams(address).get('banda') ?? '';
  return Object.keys(planets).includes(asked) ? asked : DEFAULT_VARIANT;
};

export const paletteOf = (id: ChapterId, variant = bandAsked()): Palette => {
  switch (id) {
    case 'wounded-planet': return planets[variant] ?? planets[DEFAULT_VARIANT];
    case 'moonlight-mountain': return moon;
    case 'black-forest': return forest;
    case 'chomper': return chomper;
  }
};
