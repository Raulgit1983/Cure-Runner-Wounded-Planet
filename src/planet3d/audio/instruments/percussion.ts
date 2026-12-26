import type { InstrumentKit } from './kit';
import { alike, bandpass, bump, finish, onePole, ring, seeded, toBuffer } from './seeded';

/**
 * The soft hands of the band: felt on a frame drum, seeds in a gourd, a brush,
 * two knuckles on wood, a breath before a beat, and the two small accidents of
 * the game. Everything is a table computed once; a hit costs one source and one
 * gain. `level` is the peak of the sound, as in every other instrument.
 */
export type Hit = (to: AudioNode, at: number, level: number) => void;
/** The low sweep moves the floor; the skin is what a phone can say. */
export type DrumPart = 'all' | 'low' | 'skin';
export type Table = DrumPart | 'shake' | 'brush' | 'knock' | 'swell' | 'stumble' | 'shield';
export interface Percussion {
  /**
   * A felt beater on a frame drum; `part` is all of it, its low sweep, or its skin.
   * `force`: from 0.75 on it is struck firmly, below that softly. Its loudness is `level` alone.
   */
  heart(to: AudioNode, at: number, level: number, force?: number, part?: DrumPart): void;
  /** Seeds in a gourd, never twice the same. */
  shake: Hit;
  /** A wire brush across a snare head. */
  brush: Hit;
  /** Two knuckles on a wooden box, for the backbeat. */
  knock: Hit;
  /**
   * A breath in that is over on the beat `at`. Ask for it at least its own
   * `seconds` ahead (a beat or two): asked for later it is shorter, and with
   * less than a fifth of a second left it does not sound.
   */
  swell(to: AudioNode, at: number, level: number, seconds?: number): void;
  /** He trips: something of wood and felt hops three times and lies still. */
  stumble: Hit;
  /** The shield takes a knock: a bubble of two tones, `midi` and its fifth. */
  shield(to: AudioNode, at: number, level: number, midi?: number): void;
  /** Computes the tables of one of its sounds, a few milliseconds each: one after another, or one in each picture. */
  readonly steps: Readonly<Record<Table, () => void>>;
  /** All of them now, so that the first bar never waits. */
  prepare(): void;
}

const samplesOf = (seconds: number, rate: number) => Math.round(seconds * rate);

/** Skin of a frame drum: the tones of a round membrane, in multiples of its lowest one. Some begin by going down. */
const SKIN: ReadonlyArray<readonly [ratio: number, level: number, decay: number]> = [
  [1.59, 0.62, 0.085], [2.14, -0.56, 0.07], [2.3, 0.36, 0.066], [2.65, 0.5, 0.06], [2.92, -0.46, 0.054],
  [3.5, 0.52, 0.046], [4.06, -0.46, 0.04], [4.83, 0.36, 0.032], [5.65, -0.22, 0.024], [6.7, 0.12, 0.017]
];
export const SKIN_HERTZ = 94;

/** Not yet as tall as 1, so that its two parts can be weighed against the whole. */
const drum = (rate: number, firm: number, part: DrumPart) => {
  const table = new Float32Array(samplesOf(part === 'skin' ? 0.36 : 0.46, rate));
  if (part !== 'skin') ring(table, rate, { hertz: 55, level: 0.8, decay: 0.095, bend: 1.15 });
  if (part === 'low') return table;
  SKIN.forEach(([ratio, level, decay], index) => {
    // The skin gives way under the beater and tightens back: every tone falls a little.
    ring(table, rate, {
      hertz: SKIN_HERTZ * ratio, level: level * (0.62 + 0.38 * firm) * firm ** (index * 0.12), decay, bend: 0.09
    });
  });
  bump(table, rate, seeded(0x51a7 + Math.round(firm * 100)), 0, 420 + 380 * firm, 5 + 6 * firm, 0.007);
  return table;
};
/** `firm` 0..1: how much of the skin, and of the felt itself, is heard over the thud. */
export const heartTable = (rate: number, firm: number, part: DrumPart = 'all') =>
  finish(drum(rate, firm, part), samplesOf(0.003, rate), samplesOf(0.09, rate));
/** How tall a part stands in the whole drum: multiply its level by this to have the drum as it was. */
export const heartShare = (rate: number, firm: number, part: DrumPart) => {
  const tall = (table: Float32Array) => table.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
  return tall(drum(rate, firm, part)) / tall(drum(rate, firm, 'all'));
};

/** Seeds hitting the wall of a gourd: each one starts a short hiss, fewer and fewer of them. */
export const shakerTable = (rate: number, sister: number) => {
  const next = seeded(0x9e37 + sister * 7919);
  const seconds = 0.046 + 0.004 * (sister % 4);
  const table = new Float32Array(samplesOf(seconds, rate));
  const wall = bandpass(5400 + 130 * (sister % 3), 2.6, rate);
  const rim = bandpass(7100 + 150 * (sister % 5), 2.6, rate);
  // Nothing sharp above the seeds.
  const dry = onePole(8500, rate);
  let soft = 0;
  const fade = Math.exp(-1 / (0.0016 * rate));
  let seeds = 0;
  for (let i = 0; i < table.length; i += 1) {
    const t = i / rate;
    const motion = t < 0.007 ? (t / 0.007) ** 1.5 : Math.exp(-(t - 0.007) / 0.0125);
    if ((next() + 1) / 2 < 2600 / rate) seeds += motion * (0.5 + 0.5 * Math.abs(next()));
    seeds *= fade;
    const hiss = next() * (seeds + 0.25 * motion);
    soft += (wall(hiss) + 0.8 * rim(hiss) - soft) * dry;
    table[i] = soft;
  }
  return finish(table, samplesOf(0.001, rate), samplesOf(0.012, rate));
};

/** Wires dragged over a skin: a hiss that grows, passes and leaves, rough like the skin. */
export const brushTable = (rate: number, sister: number) => {
  const next = seeded(0x3c6e + sister * 104729);
  const seconds = 0.105 + 0.007 * (sister % 3);
  const table = new Float32Array(samplesOf(seconds, rate));
  const wires = bandpass(2700 + 160 * (sister % 3), 0.95, rate);
  const tips = bandpass(4300 + 200 * (sister % 2), 1.3, rate);
  const grain = onePole(420, rate);
  let rough = 0;
  for (let i = 0; i < table.length; i += 1) {
    const t = i / rate;
    const pass = t < 0.014 ? Math.sin((t / 0.014) * (Math.PI / 2)) ** 2 : Math.exp(-(t - 0.014) / 0.034);
    rough += (next() - rough) * grain;
    const hiss = next() * pass * Math.max(0.15, 1 + 4.2 * rough);
    table[i] = wires(hiss) + 0.8 * tips(hiss) + 0.035 * Math.sin(2 * Math.PI * 196 * t) * pass;
  }
  return finish(table, samplesOf(0.002, rate), samplesOf(0.03, rate));
};

export const KNOCK_HERTZ = [905, 1410] as const;
/** Two knuckles on a box, the second a moment after the first and softer. */
export const knockTable = (rate: number, sister: number) => {
  const next = seeded(0x7f4a + sister * 15485863);
  const table = new Float32Array(samplesOf(0.1, rate));
  const size = 1 + 0.016 * ((sister % 4) - 1.5);
  const [low, high] = KNOCK_HERTZ;
  const wood = [[430, 0.3, 0.017], [low, 1, 0.015], [high, 0.62, 0.0105], [2380, 0.14, 0.0045]] as const;
  for (const [from, share] of [[0, 1], [samplesOf(0.0105 + 0.0009 * sister, rate), 0.36]]) {
    for (const [hertz, level, decay] of wood) {
      ring(table, rate, { from, hertz: hertz * size, level: level * share, decay, touch: 0.0009 });
    }
    bump(table, rate, next, from, 2400, 1.1 * share, 0.003);
  }
  return finish(table, samplesOf(0.0005, rate), samplesOf(0.03, rate));
};

/** Seconds of the last moment of a swell, when the breath is held. */
const HOLD = 0.035;
/** A breath in, left and right a little different: it grows, brightens and is gone at its last sample. */
export const swellTable = (rate: number, seconds: number): [Float32Array, Float32Array] => {
  const length = samplesOf(seconds, rate);
  const middle = seeded(0x1b87);
  const sides = [seeded(0x2c1b), seeded(0x5bd1)];
  const shared = new Float32Array(length);
  for (let i = 0; i < length; i += 1) shared[i] = middle();
  const channels = sides.map((next) => {
    const table = new Float32Array(length);
    // Three places of a mouth that opens: the breath moves from the first to the last.
    const throat = bandpass(640, 1.5, rate);
    const mouth = bandpass(1500, 1.5, rate);
    const lips = bandpass(3100, 1.2, rate);
    for (let i = 0; i < length; i += 1) {
      const way = i / length;
      const air = 0.75 * shared[i] + 0.65 * next();
      const grows = way * way * Math.sqrt(way);
      const stops = Math.min(1, (length - 1 - i) / (HOLD * rate));
      table[i] = (throat(air) * (1 - 0.45 * way) + mouth(air) * (0.3 + 0.7 * way) + lips(air) * 0.6 * way * way) * grows * stops * stops;
    }
    return table;
  }) as [Float32Array, Float32Array];
  const most = Math.max(...channels.map((table) => table.reduce((top, value) => Math.max(top, Math.abs(value)), 0)));
  for (const table of channels) for (let i = 0; i < length; i += 1) table[i] /= most;
  return channels;
};

/** Three hops, closer and softer, of something wooden wrapped in felt: D, A, G going down. */
export const STUMBLE_HOPS: ReadonlyArray<readonly [at: number, hertz: number, level: number]> = [
  [0, 293.66, 1], [0.125, 220, 0.6], [0.215, 196, 0.34]
];
export const stumbleTable = (rate: number) => {
  const table = new Float32Array(samplesOf(0.62, rate));
  const next = seeded(0x4d2b);
  for (const [at, hertz, level] of STUMBLE_HOPS) {
    const from = samplesOf(at, rate);
    // It gives a little, like a loose floorboard: a smile more than a bump.
    for (const [ratio, share, decay] of [[1, 1, 0.078], [2, 0.42, 0.045], [3.93, 0.14, 0.02]]) {
      ring(table, rate, { from, hertz: hertz * ratio, level: level * share, decay, bend: 0.05, settles: 0.04, touch: 0.005 });
    }
    bump(table, rate, next, from, 520, 1.5 * level, 0.014);
  }
  return finish(table, samplesOf(0.002, rate), samplesOf(0.12, rate));
};

export const SHIELD_MIDI = 74;
/** A bubble that takes a touch: a tone and its fifth slide up into place and shimmer away. */
export const shieldTable = (rate: number) => {
  const table = new Float32Array(samplesOf(1.05, rate));
  const home = 440 * 2 ** ((SHIELD_MIDI - 69) / 12);
  for (const [at, hertz, level] of [[0, home, 1], [0.07, home * 1.5, 0.62]]) {
    const from = samplesOf(at, rate);
    const tone = { from, bend: -0.1, settles: 0.035, touch: 0.012 };
    // Two skins of the bubble, 4 Hz apart, and a little glass.
    ring(table, rate, { ...tone, hertz, level: 0.55 * level, decay: 0.2 });
    ring(table, rate, { ...tone, hertz: hertz + 4, level: 0.45 * level, decay: 0.2 });
    ring(table, rate, { ...tone, hertz: hertz * 2.005, level: 0.2 * level, decay: 0.075 });
    ring(table, rate, { ...tone, hertz: hertz * 3.01, level: 0.08 * level, decay: 0.04 });
  }
  const next = seeded(0x6a09);
  const breath = bandpass(2600, 1.3, rate);
  const fade = Math.exp(-1 / (0.09 * rate));
  const grow = onePole(1 / (2 * Math.PI * 0.03), rate);
  let size = 0.5;
  let there = 0;
  for (let i = 0; i < table.length && size > 1e-4; i += 1) {
    table[i] += size * there * breath(next());
    there += (1 - there) * grow;
    size *= fade;
  }
  return finish(table, samplesOf(0.002, rate), samplesOf(0.2, rate));
};

const SHAKERS = 7;
const BRUSHES = 5;
const KNOCKS = 4;
/** The two breaths that are kept, in seconds: every other length is one of them, a little faster or slower. */
const BREATHS = [0.54, 1.08] as const;
const LEAST_BREATH = 0.2;

export const createPercussion = (kit: InstrumentKit): Percussion => {
  const { context } = kit;
  const { sampleRate: rate } = context;
  const tables = new Map<string, AudioBuffer[]>();
  /** Computed the first time they are asked for, or by `prepare`. */
  const kept = (name: string, make: () => ReadonlyArray<readonly Float32Array[]>) => () => {
    let buffers = tables.get(name);
    if (!buffers) {
      buffers = make().map((channels) => toBuffer(context, channels));
      tables.set(name, buffers);
    }
    return buffers;
  };
  const sisters = (count: number, make: (rate: number, sister: number) => Float32Array) => () =>
    alike(Array.from({ length: count }, (_, sister) => make(rate, sister))).map((table) => [table]);

  const drumOf = (part: DrumPart) => kept(`heart ${part}`, () => [0.35, 1].map((firm) => [heartTable(rate, firm, part)]));
  // The low sweep is the same however firm the hand: one table is enough.
  const hearts = { all: drumOf('all'), low: kept('heart low', () => [[heartTable(rate, 1, 'low')]]), skin: drumOf('skin') };
  const shakers = kept('shake', sisters(SHAKERS, shakerTable));
  const brushes = kept('brush', sisters(BRUSHES, brushTable));
  const knocks = kept('knock', sisters(KNOCKS, knockTable));
  const breaths = kept('swell', () => BREATHS.map((seconds) => swellTable(rate, seconds)));
  const stumbles = kept('stumble', () => [[stumbleTable(rate)]]);
  const shields = kept('shield', () => [[shieldTable(rate)]]);
  const steps = { ...hearts, shake: shakers, brush: brushes, knock: knocks, swell: breaths, stumble: stumbles, shield: shields };

  const play = (to: AudioNode, start: number, level: number, table: AudioBuffer, speed = 1) => {
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = table;
    source.playbackRate.value = speed;
    volume.gain.value = level;
    source.connect(volume).connect(to);
    kit.run(source, start, start + table.duration / speed, [volume]);
  };

  /** A hand never does the same thing twice: another sister, a little faster or slower, louder or softer. */
  const byHand = (seed: number, all: () => AudioBuffer[], loose: number): Hit => {
    const next = seeded(seed);
    let last = -1;
    return (to, at, level) => {
      const buffers = all();
      const step = 1 + Math.floor(((next() + 1) / 2) * (buffers.length - 1.001));
      last = (last + step + buffers.length) % buffers.length;
      play(to, kit.soon(at), level * (1 - loose * (1 + next())), buffers[last], 1 + 0.03 * next());
    };
  };

  return {
    heart(to, at, level, force = 1, part = 'all') {
      const [soft, firm = soft] = hearts[part]();
      play(to, kit.soon(at), level, force > 0.75 ? firm : soft);
    },
    shake: byHand(0x2545, shakers, 0.09),
    brush: byHand(0x4f91, brushes, 0.07),
    knock: byHand(0x6c07, knocks, 0.05),
    swell(to, at, level, seconds = 1) {
      const start = kit.soon(at - seconds);
      const left = at - start;
      if (left < LEAST_BREATH) return;
      const [short, long] = breaths();
      const table = left < Math.sqrt(BREATHS[0] * BREATHS[1]) ? short : long;
      play(to, start, level, table, table.duration / left);
    },
    stumble(to, at, level) {
      play(to, kit.soon(at), level, stumbles()[0]);
    },
    shield(to, at, level, midi = SHIELD_MIDI) {
      play(to, kit.soon(at), level, shields()[0], 2 ** ((midi - SHIELD_MIDI) / 12));
    },
    steps,
    prepare() {
      for (const step of Object.values(steps)) step();
    }
  };
};
