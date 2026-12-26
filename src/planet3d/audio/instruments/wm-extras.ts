import type { InstrumentKit } from './kit';
import { createBar, type Bar } from './mallets';

/**
 * The glass of the mountain: a bar of glass on two threads, hollowed out
 * underneath until its first overtone is two octaves up, struck with something
 * small and hard and damped with a finger.
 *
 * What makes it glass and not metal is how it dies. A bar of metal loses little
 * and goes on in all its partials; glass loses the same share in every wave, so
 * whatever is higher is over sooner, and in proportion: an octave up, half the
 * time (`halves` 12, where metal has 30 to 48). The overtone is a little flat,
 * 3.98 and not 4, because a thick bar gives way at the threads. And the stick
 * makes no noise of its own to speak of: the attack is the glass itself.
 */
export const glass: Bar = {
  range: [48, 91],
  centre: 72,
  halves: 12,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0.05, seconds: 1.9, attack: 0.0015 },
  modes: [
    // It speaks for a tenth of a second and leaves the note alone.
    { ratio: 3.98, level: 0.55, seconds: 0.28 },
    { ratio: 9.4, level: 0.45, seconds: 0.11 },
    { ratio: 16.7, level: 0.16, seconds: 0.05 }
  ],
  contact: 0.0003,
  dulls: 5000,
  knock: { hz: 5200, q: 1.2, level: 0.012, seconds: 0.004 },
  case: [],
  touch: [0.4, 1.2],
  table: 0.45,
  step: 2
};

export const createGlass = (kit: InstrumentKit) => createBar(kit, glass);
