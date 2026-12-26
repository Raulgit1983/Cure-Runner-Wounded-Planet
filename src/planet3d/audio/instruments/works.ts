import type { InstrumentKit } from './kit';
import { createBar, type Bar } from './mallets';
import type { Hit } from './percussion';
import { alike, bump, finish, ring, seeded, toBuffer } from './seeded';

/**
 * The inside of a musical box: the comb that sings, the small pinned tines that
 * answer, and the works that turn them. The works are only things one could
 * count with a finger: an escapement that says tick and tock, a lever that falls
 * on its bed, and the key that winds the spring. No pitch that could be taken
 * for a note of the song: brass, steel and wood that are over in a moment.
 */

/**
 * A long tine of a comb, plucked by a pin. A lead weight under it brings its
 * second mode down to 5.4 times the note; the neighbours say a little of the
 * octave and the twelfth. Nobody stops it: whoever plays a written value lays a
 * finger on it, and a tine that is let go rings for seconds.
 */
export const comb: Bar = {
  range: [48, 88],
  centre: 60,
  halves: 40,
  ring: { ratio: 1, level: 1, partials: [1, 0.03], twin: 0.05, seconds: 3.4, attack: 0.002 },
  modes: [
    // Two of them begin the other way round: the same colour, and more than a decibel less of a peak.
    { ratio: 2, level: -0.34, seconds: 0.36 },
    { ratio: 3, level: 0.15, seconds: 0.3 },
    { ratio: 4, level: 0.14, seconds: 0.28 },
    { ratio: 5.4, level: -0.46, seconds: 0.21 },
    { ratio: 5.44, level: 0.1, seconds: 0.18 },
    { ratio: 15.2, level: 0.36, seconds: 0.05 }
  ],
  contact: 0.0005,
  dulls: 9000,
  knock: { hz: 3900, q: 0.8, level: 0.26, seconds: 0.008 },
  case: [{ hz: 540, level: 0.07, seconds: 0.06 }, { hz: 1180, level: 0.05, seconds: 0.035 }],
  touch: [0.4, 1.2],
  table: 0.3,
  step: 1
};

/**
 * A short tine and its tick, by an engineer's ear: a round body that is over in
 * a quarter of a second, a point of metal at 4.07 times the note that dies
 * sooner, and the touch of the pin, a grain of noise around 2650 Hz.
 */
export const pin: Bar = {
  range: [55, 96],
  centre: 72,
  halves: 400,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0, seconds: 0.27, attack: 0.005 },
  modes: [{ ratio: 4.07, level: 0.17, seconds: 0.105 }],
  contact: 0.0009,
  dulls: 14000,
  knock: { hz: 2650, q: 1.15, level: 0.17, seconds: 0.042 },
  case: [],
  touch: [0.7, 1.3],
  table: 0.12,
  step: 1
};
export const createComb = (kit: InstrumentKit) => createBar(kit, comb);
export const createPin = (kit: InstrumentKit) => createBar(kit, pin);

const samplesOf = (seconds: number, rate: number) => Math.round(seconds * rate);
/** Modes of a small thing that is hit: Hz, strength, seconds to a third. */
type Modes = ReadonlyArray<readonly [hertz: number, level: number, decay: number]>;
const hit = (table: Float32Array, rate: number, from: number, size: number, modes: Modes, pitch = 1) => {
  for (const [hertz, level, decay] of modes) {
    if (hertz * pitch < rate * 0.45) ring(table, rate, { from, hertz: hertz * pitch, level: level * size, decay, touch: 0.0002 });
  }
};

/** The anchor of the escapement: a plate of brass with a tooth on it, and the wood it is screwed to. */
const BRASS: Modes = [[2350, 0.5, 0.0055], [3720, 0.8, 0.006], [5480, 0.8, 0.005], [7900, 0.55, 0.0035]];
const PLATE: Modes = [[610, 0.55, 0.011], [1190, 0.4, 0.007]];
/** The tooth lands, the wheel leans on it, the anchor settles: three touches in a hundredth of a second. */
const LANDS = [[0, 1], [0.0052, 0.42], [0.0121, 0.2]] as const;
/** `tock`: the other arm of the anchor, longer and duller. */
export const tickTable = (rate: number, tock: boolean, sister: number) => {
  const table = new Float32Array(samplesOf(0.055, rate));
  const next = seeded(0x71c4 + sister * 6151 + (tock ? 97 : 0));
  for (const [at, size] of LANDS) {
    const from = samplesOf(at * (1 + 0.08 * next()), rate);
    hit(table, rate, from, size * (tock ? 0.7 : 1), BRASS, (tock ? 0.83 : 1) * (1 + 0.008 * next()));
    hit(table, rate, from, size * (tock ? 1.25 : 0.8), PLATE, tock ? 0.8 : 1);
    bump(table, rate, next, from, 6500, 0.9 * size, 0.0012);
  }
  return finish(table, 1, samplesOf(0.012, rate));
};

const BED: Modes = [[395, 0.6, 0.02], [835, 1, 0.014], [1310, 0.5, 0.009]];
const LOOSE: Modes = [[3050, 0.5, 0.006], [4650, 0.4, 0.004]];
/** The lever the wheel lifts falls on its bed of wood, and its loose end rattles twice. */
export const leverTable = (rate: number, sister: number) => {
  const table = new Float32Array(samplesOf(0.11, rate));
  const next = seeded(0x52b9 + sister * 3571);
  const size = 1 + 0.02 * next();
  hit(table, rate, 0, 1, BED, size);
  bump(table, rate, next, 0, 2400, 1, 0.003);
  for (const [at, level] of [[0.0165, 0.34], [0.0285, 0.17]]) {
    const from = samplesOf(at * (1 + 0.07 * next()), rate);
    hit(table, rate, from, level, LOOSE, size);
    hit(table, rate, from, level * 0.6, BED, size * 1.02);
  }
  return finish(table, samplesOf(0.0004, rate), samplesOf(0.03, rate));
};

/** Teeth that go by in one turn of the key, and how long that turn is. */
const TEETH = 12;
export const TURN_SECONDS = 0.43;
const PAWL: Modes = [[1650, 0.6, 0.0045], [2900, 0.8, 0.0045], [4600, 0.5, 0.003]];
const SPRING: Modes = [[720, 0.5, 0.012]];
/** Where each tooth falls: the hand gathers speed, and slows down before it lets go. */
export const teethOf = () => {
  const gaps = Array.from({ length: TEETH - 1 }, (_, i) => 1 + 0.75 * ((2 * i) / (TEETH - 2) - 1) ** 2);
  const all = gaps.reduce((sum, gap) => sum + gap, 0);
  let at = 0;
  return [0, ...gaps.map((gap) => (at += (gap / all) * (TURN_SECONDS - 0.045)))];
};
/** One turn of the key: a pawl over the teeth of its wheel. The second turn is a little tighter. */
export const turnTable = (rate: number, second: boolean) => {
  const table = new Float32Array(samplesOf(TURN_SECONDS, rate));
  const next = seeded(second ? 0x6d13 : 0x1f35);
  teethOf().forEach((at, index) => {
    const from = samplesOf(at + (index ? 0.0012 * next() : 0), rate);
    const size = (0.45 + 0.55 * Math.sin((Math.PI * (index + 1)) / (TEETH + 1))) * (1 + 0.12 * next());
    const pitch = (second ? 1.05 : 1) * (1 + 0.02 * (index / TEETH) + 0.01 * next());
    hit(table, rate, from, size, PAWL, pitch);
    hit(table, rate, from, size, SPRING, pitch);
    bump(table, rate, next, from, 4200, 0.5 * size, 0.0016);
  });
  return finish(table, samplesOf(0.0003, rate), samplesOf(0.03, rate));
};

export type Work = 'tick' | 'lever' | 'key';
export interface Works {
  /** Tick, and the next time tock. */
  tick: Hit;
  lever: Hit;
  /** The key goes round twice, over by the beat `at`: ask for it `seconds` before, as for a breath. */
  key(to: AudioNode, at: number, level: number, seconds?: number): void;
  readonly steps: Readonly<Record<Work, () => void>>;
}
const SISTERS = 3;
/** A turn that has less time than this is not begun. */
const LEAST_TURN = 0.2;

export const createWorks = (kit: InstrumentKit): Works => {
  const { context } = kit;
  const { sampleRate: rate } = context;
  const kept = (make: () => Float32Array[]) => {
    let buffers: AudioBuffer[] | null = null;
    return () => (buffers ??= make().map((table) => toBuffer(context, [table])));
  };
  const ticks = kept(() =>
    alike(Array.from({ length: SISTERS * 2 }, (_, index) => tickTable(rate, index % 2 === 1, index >> 1)))
  );
  const levers = kept(() => alike(Array.from({ length: SISTERS }, (_, sister) => leverTable(rate, sister))));
  const turns = kept(() => [turnTable(rate, false), turnTable(rate, true)]);
  const play = (to: AudioNode, start: number, level: number, table: AudioBuffer, speed = 1) => {
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = table;
    source.playbackRate.value = speed;
    volume.gain.value = level;
    source.connect(volume).connect(to);
    kit.run(source, start, start + table.duration / speed, [volume]);
  };
  let swing = 0;
  let fall = 0;
  return {
    // The same three teeth come round again and again: a machine, not a hand.
    tick(to, at, level) {
      play(to, kit.soon(at), level, ticks()[(swing = (swing + 1) % (SISTERS * 2))]);
    },
    lever(to, at, level) {
      play(to, kit.soon(at), level, levers()[(fall = (fall + 1) % SISTERS)]);
    },
    key(to, at, level, seconds = 1) {
      const long = seconds / 2;
      turns().forEach((table, index) => {
        const begins = at - seconds + index * long;
        const start = kit.soon(begins);
        // Asked for late, a turn is left out: half a turn would be a stumble of the machine.
        if (start - begins > 0.03 || long < LEAST_TURN) return;
        play(to, start, level * (index ? 1 : 0.6), table, Math.max(1, table.duration / (long * 0.9)));
      });
    },
    steps: { tick: ticks, lever: levers, key: turns }
  };
};
