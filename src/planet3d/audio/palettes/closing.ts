import type { ChapterId } from '../../contracts';
import { isHeld, isStruck, volumeOf, type Exit, type Layer, type PadLayer, type Palette } from '../palette';
import { bandAsked, paletteOf } from './index';

/**
 * Who plays the song that closes the journey. It goes through the four worlds
 * and comes home, and every part is played by the band of its own world, read
 * from its palette at that moment: whatever a world sounds like tomorrow, it
 * sounds like that here, and the first planet with the band that was asked for.
 *
 * This is the one place to touch when the colours of the worlds have changed:
 * how loud and how lit each part is, and who comes to the last one.
 */

/** A world on its way through, or all of them together for the last tune. */
export type ClosingPart = 'passes' | 'gathers';

interface Visit {
  /** As if the world had this much light: from a bare beginning to all of it. */
  light: number;
  /** dB, so that no world is louder than the one before it. */
  trim: number;
  /** dB for its bells: in a phrase of two bars there is no long note to leave them alone in. */
  bells: number;
  /** Who stays at home. */
  without?: ReadonlyArray<'figure' | 'bell' | 'shake' | 'knock'>;
}
export const VISITS: Readonly<Record<ChapterId, Visit>> = {
  // Lit enough for whoever joins its tune an octave above: the reed alone, in the dark, is too near the forest's.
  'wounded-planet': { light: 0.72, trim: 0, bells: -4, without: ['shake', 'knock'] },
  // Its highest glass is kept for the last part.
  'moonlight-mountain': { light: 0.45, trim: 0.3, bells: -2 },
  'black-forest': { light: 0.7, trim: -0.7, bells: -6 },
  chomper: { light: 1, trim: -3.3, bells: 0 }
};
/**
 * dB for one of the three bands of the planet alone, on the way and at home, so
 * that the song is as loud with any of them; and for its bells on the way.
 */
const BANDS: Readonly<Record<string, Readonly<Record<ClosingPart | 'bells', number>>>> = {
  b: { passes: -0.3, gathers: 0.8, bells: -6 },
  c: { passes: -0.7, gathers: 0.3, bells: -3 }
};
/**
 * The last tune is the planet's. Under it the creature sings with its own low
 * voice, the wood of the forest runs in the gaps, and the glass of the moon
 * answers. `dB`: on top of how loud each of them is in its own world.
 */
export const HOME: { light: number; trim: number; guests: Readonly<Record<'memory' | 'figure' | 'bell', readonly [world: ChapterId, dB: number]>> } = {
  light: 1,
  trim: 0.4,
  guests: { memory: ['chomper', -1.4], figure: ['black-forest', 0], bell: ['moonlight-mountain', -11] }
};

/** What holds the chords on the way, for every world alike: it costs no tables. A bow joins it for the last part. */
const ROAD: readonly PadLayer[] = [
  { plays: 'analogue', level: 0.17, opens: 145, closes: 20, tone: [240, 900, 1.3], eq: [[170, -3, 0.8], [350, -4, 0.8]], seats: [0, 0.9, -0.9, 0.4] }
];
const ARRIVAL: readonly PadLayer[] = [
  { ...ROAD[0], level: 0.175, tone: [240, 950, 1.3] },
  { plays: 'cello', voices: [0], level: 0.055, pan: -0.25, force: 0.3, dark: 900, body: { rest: 0.75, settle: 250, attack: 140 }, send: { room: 0.1 } }
];
/** Everybody stops with the last note, and the rim of a glass, which had grown under it, is still turning in a big room. */
const EXIT: Exit = {
  layer: {
    plays: 'organ', level: 0.03, octave: 1, pan: 0.1, partials: [1, 0.05], breath: false,
    body: { rest: 0.4, settle: 1400, attack: 1500, trembles: false }, send: { hall: 0.4 }
  },
  after: 1800,
  cuts: true
};

/** A phone is drawing three worlds while this plays: the first players of each role, and not the whole band. */
const SEATS = { lead: 4, memory: 1, bass: 2, figure: 1, bell: 1, heart: 2, shake: 1, knock: 1, swell: 1 } as const;
/** ms: what a visitor strikes does not stand in the way of the next one. */
const RINGS = 900;
/** Nobody is asked for these when the encounter is over. */
const NOBODY = { jump: [], stumble: [], shield: [], found: [], beds: [] } as const;

/** Of all who blow, only the tune is close enough for its breath to be heard. */
const first = (layers: readonly Layer[], seats: number, close = 0): Layer[] =>
  layers.slice(0, seats).map((layer, index) => (isHeld(layer) && layer.breath !== false && index >= close ? { ...layer, breath: false } : layer));
/** The song always sings under a tune here, and never alone. */
const shadowOf = ({ memory }: Palette) => first(memory.filter(({ only }) => only !== 'alone'), SEATS.memory);
/** The same loudness in another band. */
const louder = <T extends { level: number }>(layers: readonly T[], share: number) => layers.map((layer) => ({ ...layer, level: layer.level * share }));

export const closingPaletteOf = (id: ChapterId, part: ClosingPart, variant = bandAsked()): Palette => {
  const world = paletteOf(id, variant);
  const { trim, bells, without = [] }: Omit<Visit, 'light'> = part === 'gathers' ? { trim: HOME.trim, bells: 0 } : VISITS[id];
  const seated = Object.fromEntries(
    (Object.keys(SEATS) as Array<keyof typeof SEATS>).map((role) => [
      role, role === 'memory' ? shadowOf(world) : (without as readonly string[]).includes(role) ? [] : first(world[role], SEATS[role], role === 'lead' ? 1 : 0)
    ])
  ) as unknown as Pick<Palette, keyof typeof SEATS>;
  const own = id === 'wounded-planet' ? BANDS[variant] : undefined;
  const band: Palette = {
    ...world,
    ...seated,
    ...NOBODY,
    bell: louder(seated.bell, 10 ** ((bells + (own?.bells ?? 0)) / 20)),
    trim: (world.trim ?? 0) + trim + (own?.[part] ?? 0),
    space: { ...world.space, room: 'walls' },
    pad: louder(ROAD, 1 / volumeOf(world)),
    answer: undefined,
    exit: undefined
  };
  if (part === 'passes') return band;
  /** Whoever comes is as loud as ever, whatever the band of the house is corrected by. */
  const here = 1 / volumeOf({ ...world, trim: (world.trim ?? 0) + (own?.gathers ?? 0) });
  const visitor = (role: keyof typeof HOME.guests): readonly Layer[] => {
    const [from, dB] = HOME.guests[role];
    const theirs = paletteOf(from, variant);
    const layers = role === 'memory' ? shadowOf(theirs) : first(theirs[role], SEATS[role]);
    return louder(layers, volumeOf(theirs) * here * 10 ** (dB / 20))
      .map((layer) => (isStruck(layer) ? { ...layer, rings: Math.min(layer.rings ?? RINGS, RINGS) } : layer));
  };
  return {
    ...band,
    memory: visitor('memory'),
    figure: visitor('figure'),
    bell: visitor('bell'),
    pad: louder(ARRIVAL, here),
    exit: { ...EXIT, layer: louder([EXIT.layer], here)[0] }
  };
};

export const closingLightOf = (id: ChapterId, part: ClosingPart) =>
  part === 'gathers' ? HOME.light : VISITS[id].light;
