import type { InstrumentKit } from './kit';
import { createBar, type Bar } from './mallets';

/**
 * Two woods of the forest, played by the same hands as the other bars.
 *
 * A marimba is cut so that its second partial is two octaves up; these are not
 * marimbas. The first is an old xylophone, cut to the twelfth, over a hollow
 * log. The second is only the log: a slit block, struck at its lip.
 */

/**
 * A bar of hard wood over a hollow log. Its second partial is the twelfth (3 to
 * 1), the one a reed is strongest in: played with a clarinet the two become one
 * colour, wood that goes on breathing. Wood swallows its own sound, the high
 * partials first, so it is short and dry and nothing of it rings into the next
 * semicorchea.
 */
export const woodBar: Bar = {
  range: [50, 88],
  centre: 62,
  halves: 26,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0, seconds: 0.82, longest: 1.2, attack: 0.0015, waves: 0.8 },
  modes: [
    { ratio: 3, level: 0.6, seconds: 0.3 },
    { ratio: [6.2, 5.9], level: 0.24, seconds: 0.11 },
    { ratio: [10.4, 9.8], level: 0.09, seconds: 0.05 }
  ],
  contact: 0.0007,
  dulls: 5200,
  knock: { hz: 1250, q: 0.8, level: 0.42, seconds: 0.013 },
  // The log answers at its own two pitches, whatever the bar says.
  case: [{ hz: 212, level: 0.1, seconds: 0.07 }, { hz: 545, level: 0.09, seconds: 0.045 }],
  touch: [0.4, 1.2],
  table: 0.32,
  step: 4
};

/**
 * A small block with a slit, struck with something hard. The partials agree with
 * nothing and are over before anybody could sing them: more a place in the wood
 * than a note.
 */
export const slitBlock: Bar = {
  range: [55, 91],
  centre: 72,
  halves: 40,
  ring: { ratio: 1, level: 0.8, partials: [1], twin: 0, seconds: 0.17, attack: 0.001, waves: 0.6 },
  modes: [
    { ratio: 1.47, level: 0.34, seconds: 0.1 },
    { ratio: 2.63, level: 0.46, seconds: 0.07 },
    { ratio: 4.4, level: 0.2, seconds: 0.035 }
  ],
  contact: 0.0004,
  dulls: 5600,
  knock: { hz: 1900, q: 0.9, level: 0.5, seconds: 0.012 },
  case: [{ hz: 380, level: 0.08, seconds: 0.04 }],
  touch: [0.4, 1.2],
  table: 0.14,
  step: 4
};

export const createWoodBar = (kit: InstrumentKit) => createBar(kit, woodBar);
export const createSlitBlock = (kit: InstrumentKit) => createBar(kit, slitBlock);
