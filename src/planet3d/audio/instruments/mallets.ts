import { midiToHz, type Instrument, type InstrumentKit, type Prepared } from './kit';

/**
 * The struck and plucked metal and wood of the band: kalimba, marimba,
 * vibraphone, music box, celesta, glockenspiel and the bell of the endings.
 *
 * All of them are the same thing seen from far away: something hits a bar, the
 * bar says many inharmonic partials for a moment, and one of them stays. So a
 * note is two sounds. The *strike* is a table with everything that dies soon
 * (upper partials, the knock of the hammer, the wooden case); the *ring* is a
 * small loop with what remains, and its fading is done by a gain. A harder
 * touch asks for more of the strike: louder is also brighter, as in the wood.
 * Two sources and two gains per note; a lid for the bell, and three more nodes
 * when the motor of the vibraphone turns.
 */

/** One partial of the strike. `seconds` is the time to fall 60 dB at `Bar.centre`. */
interface Mode {
  /** Of the note; a pair moves from the first to the second along the range of the bar. */
  ratio: number | readonly [number, number];
  level: number;
  seconds: number;
}
interface Noise {
  hz: number;
  /** Width of the band: low is wide. */
  q: number;
  level: number;
  /** Time to fall 60 dB. */
  seconds: number;
}
export interface Bar {
  /** Lowest and highest note it is meant for. It also plays outside. */
  range: readonly [number, number];
  /** The note the times are given for, and how many semitones up halve them. */
  centre: number;
  halves: number;
  ring: {
    /** Where it sounds: 1 is the note, 0.5 the hum of a bell. */
    ratio: number;
    level: number;
    /** Whole multiples that stay with it, itself first. */
    partials: readonly number[];
    /** A second tine or mode four cents higher: the ring breathes. */
    twin: number;
    seconds: number;
    /** Low bars of wood cannot ring longer than this. */
    longest?: number;
    /** Seconds until it speaks; a resonator needs some waves, so also in waves. */
    attack: number;
    waves?: number;
  };
  modes: readonly Mode[];
  /** How long the hammer touches the bar, and the pitch it starts to swallow. */
  contact: number;
  dulls: number;
  knock: Noise;
  /** The box, the frame, the key: it does not move with the note. */
  case: ReadonlyArray<{ hz: number; level: number; seconds: number }>;
  /** Rattles: noise once per wave, while the tine moves enough. */
  buzz?: Noise;
  /** How much of the strike is heard, from the softest touch to the hardest. */
  touch: readonly [number, number];
  /** Pitch of a soft note wavers by this share before it settles. */
  wow?: number;
  /** The longest strike, in seconds, and whether half the sample rate is enough. */
  table: number;
  half?: boolean;
  /**
   * A strike is computed every so many semitones; between them it is played a
   * little faster or slower. Bright bars need one per note: a table read at
   * another speed adds false tones to partials this high.
   */
  step: number;
  /** A lid on the strike, in multiples of the note, for bars whose strike rings long. */
  lid?: readonly [number, number];
}

export const kalimba: Bar = {
  range: [48, 84],
  centre: 60,
  halves: 30,
  ring: { ratio: 1, level: 1, partials: [1, 0.075, 0.035], twin: 0.03, seconds: 1.4, attack: 0.002 },
  modes: [
    { ratio: [5.4, 6.3], level: 0.3, seconds: 0.2 },
    { ratio: [14.6, 16.8], level: 0.06, seconds: 0.05 }
  ],
  contact: 0.0008,
  dulls: 5200,
  knock: { hz: 2300, q: 0.8, level: 0.2, seconds: 0.012 },
  case: [{ hz: 196, level: 0.12, seconds: 0.09 }, { hz: 430, level: 0.07, seconds: 0.06 }],
  buzz: { hz: 3300, q: 1.1, level: 0.38, seconds: 0.6 },
  touch: [0.4, 1.25],
  table: 0.5,
  step: 4
};

export const marimba: Bar = {
  range: [45, 96],
  centre: 60,
  halves: 16,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0.03, seconds: 1.3, longest: 2.1, attack: 0.0015, waves: 1.6 },
  modes: [
    { ratio: 4, level: 0.44, seconds: 0.26 },
    { ratio: [9.9, 9.2], level: 0.18, seconds: 0.1 },
    { ratio: [16.5, 15.2], level: 0.06, seconds: 0.05 }
  ],
  contact: 0.0009,
  dulls: 4200,
  knock: { hz: 1700, q: 0.7, level: 0.5, seconds: 0.014 },
  case: [{ hz: 235, level: 0.06, seconds: 0.06 }],
  touch: [0.35, 1.15],
  table: 0.5,
  step: 4
};

export const vibraphone: Bar = {
  range: [53, 89],
  centre: 60,
  halves: 48,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0.07, seconds: 7.2, attack: 0.003 },
  modes: [
    { ratio: 4, level: 0.3, seconds: 1.7 },
    { ratio: 4.012, level: 0.07, seconds: 1.4 },
    { ratio: 10, level: 0.13, seconds: 0.4 },
    { ratio: 18.2, level: 0.03, seconds: 0.12 }
  ],
  contact: 0.0014,
  dulls: 4000,
  knock: { hz: 950, q: 0.7, level: 0.2, seconds: 0.014 },
  case: [],
  touch: [0.35, 1.2],
  table: 1.3,
  step: 4
};

export const musicBox: Bar = {
  range: [67, 100],
  centre: 72,
  halves: 40,
  ring: { ratio: 1, level: 1, partials: [1, 0.05], twin: 0.24, seconds: 0.95, attack: 0.0005 },
  modes: [
    { ratio: 6.27, level: 0.42, seconds: 0.18 },
    { ratio: 6.31, level: 0.12, seconds: 0.14 },
    { ratio: 17.55, level: 0.2, seconds: 0.05 }
  ],
  contact: 0.0002,
  dulls: 11000,
  knock: { hz: 5200, q: 1, level: 0.34, seconds: 0.006 },
  case: [{ hz: 540, level: 0.1, seconds: 0.07 }, { hz: 1230, level: 0.06, seconds: 0.04 }],
  touch: [0.5, 1.2],
  wow: 0.0022,
  table: 0.3,
  step: 1
};

export const celesta: Bar = {
  range: [60, 100],
  centre: 72,
  halves: 30,
  ring: { ratio: 1, level: 1, partials: [1, 0.045, 0.02], twin: 0.06, seconds: 2.6, attack: 0.002 },
  modes: [
    { ratio: 2.76, level: 0.17, seconds: 0.7 },
    { ratio: 5.4, level: 0.09, seconds: 0.25 },
    { ratio: 8.93, level: 0.03, seconds: 0.1 }
  ],
  contact: 0.001,
  dulls: 5200,
  knock: { hz: 800, q: 0.7, level: 0.16, seconds: 0.016 },
  case: [{ hz: 150, level: 0.08, seconds: 0.09 }],
  touch: [0.4, 1.3],
  table: 0.8,
  step: 4
};

export const glockenspiel: Bar = {
  range: [72, 108],
  centre: 84,
  halves: 40,
  ring: { ratio: 1, level: 1, partials: [1], twin: 0.08, seconds: 4.6, attack: 0.0005 },
  modes: [
    { ratio: 2.76, level: 0.5, seconds: 1.5 },
    { ratio: 2.767, level: 0.1, seconds: 1.2 },
    { ratio: 5.4, level: 0.32, seconds: 0.6 },
    { ratio: 8.93, level: 0.2, seconds: 0.25 }
  ],
  contact: 0.0002,
  dulls: 13000,
  knock: { hz: 4600, q: 0.9, level: 0.24, seconds: 0.006 },
  case: [],
  touch: [0.35, 1.15],
  table: 0.9,
  step: 1
};

/** `tierce` 1.2 is the minor third every old bell has; 1.25 is a bell cast to agree with a major song. */
export const bellWith = (tierce = 1.2): Bar => ({
  range: [36, 79],
  centre: 60,
  halves: 36,
  ring: { ratio: 0.5, level: 0.5, partials: [1], twin: 0.14, seconds: 9, attack: 0.004, waves: 1 },
  modes: [
    { ratio: 1, level: 0.72, seconds: 4.4 },
    { ratio: 1.0028, level: 0.14, seconds: 4 },
    { ratio: tierce, level: 0.4, seconds: 3 },
    { ratio: 1.5, level: 0.13, seconds: 1.5 },
    { ratio: 2, level: 0.5, seconds: 2.2 },
    { ratio: 2.006, level: 0.12, seconds: 2 },
    { ratio: 2.67, level: 0.2, seconds: 1 },
    { ratio: 3, level: 0.26, seconds: 0.9 },
    { ratio: 4, level: 0.2, seconds: 0.55 },
    { ratio: 5.33, level: 0.1, seconds: 0.3 }
  ],
  contact: 0.0022,
  dulls: 2600,
  knock: { hz: 900, q: 0.7, level: 0.16, seconds: 0.025 },
  case: [],
  touch: [0.75, 1.05],
  table: 3.2,
  half: true,
  step: 4,
  lid: [3, 16]
});

const FALL = Math.log(1000);
/** Under this a partial is not heard any more (-63 dB). */
const FAINT = 0.0007;
/** The note whose table is played for this one. */
export const sampledAt = (bar: Bar, midi: number) => Math.round(midi / bar.step) * bar.step;

const shorter = (bar: Bar, midi: number) => 2 ** ((bar.centre - midi) / bar.halves);
/** Seconds the ring takes to fall 60 dB. */
export const ringSeconds = (bar: Bar, midi: number) =>
  Math.min(bar.ring.longest ?? Number.POSITIVE_INFINITY, bar.ring.seconds * shorter(bar, midi));
const ringAttack = (bar: Bar, midi: number) =>
  Math.min(0.016, Math.max(bar.ring.attack, (bar.ring.waves ?? 0) / (midiToHz(midi) * bar.ring.ratio)));
const ratioAt = (bar: Bar, midi: number, ratio: Mode['ratio']) => {
  if (typeof ratio === 'number') return ratio;
  const [low, high] = bar.range;
  return ratio[0] + (ratio[1] - ratio[0]) * Math.min(1, Math.max(0, (midi - low) / (high - low)));
};

/** Waves in one loop of the ring; its twin has one more, so the loop closes on both. */
const RING_WAVES = 440;
/** The steady part of a note: one second that closes on itself, so that it can be as long as it likes. */
export const ringTable = (bar: Bar, rate: number): Float32Array => {
  const table = new Float32Array(rate);
  const turn = (2 * Math.PI) / rate;
  const add = (waves: number, level: number) => {
    for (let i = 0; i < rate; i += 1) table[i] += level * Math.sin(turn * waves * i);
  };
  bar.ring.partials.forEach((level, index) => add(RING_WAVES * (index + 1), level));
  if (bar.ring.twin) add(RING_WAVES + 1, bar.ring.twin);
  return table;
};

/** Everything that dies soon, for one note, at full touch. Starts and ends in silence. */
export const strikeTable = (bar: Bar, midi: number, rate: number): Float32Array => {
  const pitch = midiToHz(midi);
  const scale = shorter(bar, midi);
  const sines: Array<{ hz: number; level: number; seconds: number }> = [];
  for (const mode of bar.modes) {
    const hz = pitch * ratioAt(bar, midi, mode.ratio);
    // Two semitones higher it must still fit under half the sample rate.
    if (hz > rate * 0.42) continue;
    sines.push({ hz, level: mode.level / (1 + (hz / bar.dulls) ** 2), seconds: mode.seconds * scale });
  }
  sines.push(...bar.case);
  const noises = bar.buzz ? [bar.knock, bar.buzz] : [bar.knock];
  const lasts = Math.max(...[...sines, ...noises].map(({ level, seconds }) => (seconds * Math.log(level / FAINT)) / FALL));
  const table = new Float32Array(Math.ceil(rate * Math.min(bar.table, lasts)));

  // A sine that fades is a number that turns and shrinks: two products per sample.
  for (const { hz, level, seconds } of sines) {
    const shrink = Math.exp(-FALL / (seconds * rate));
    const turn = (2 * Math.PI * hz) / rate;
    const next = 2 * shrink * Math.cos(turn);
    const last = shrink * shrink;
    let before = (-level * Math.sin(turn)) / shrink;
    let now = 0;
    for (let i = 0; i < table.length; i += 1) {
      table[i] += now;
      const after = next * now - last * before;
      before = now;
      now = after;
    }
  }
  // While the hammer still touches the bar, the bar is not free yet.
  const touching = Math.round(bar.contact * rate);
  for (let i = 0; i < touching && i < table.length; i += 1) table[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / touching);

  let seed = 0x1d872b41 + midi * 7919;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x7fffffff - 1;
  };
  /** Noise through a band; `every` seconds it is woken again, as a rattle is by each wave. */
  const noise = ({ hz, q, level, seconds }: Noise, every?: number) => {
    const turn = (2 * Math.PI * hz) / rate;
    const width = Math.sin(turn) / (2 * q);
    const [b, a1, a2] = [width / (1 + width), (-2 * Math.cos(turn)) / (1 + width), (1 - width) / (1 + width)];
    // A wide band lets more noise through: make up for it, so that `level` is near the peak.
    const size = (level * 0.8) / Math.sqrt(b);
    const shrink = Math.exp(-FALL / ((every ? 0.004 : seconds) * rate));
    let force = every ? 0 : size;
    let wakes = 0;
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    // A knock is over long before the table is.
    const until = every ? table.length : Math.min(table.length, Math.ceil(seconds * 2 * rate));
    for (let i = 0; i < until; i += 1) {
      if (every && i >= wakes) {
        force = size * Math.exp((-FALL * i) / (seconds * rate)) * (0.75 + 0.25 * random());
        wakes += every * rate;
      }
      const x = i ? random() * force : 0;
      const y = b * (x - x2) - a1 * y1 - a2 * y2;
      table[i] += y;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      force *= shrink;
    }
  };
  noise(bar.knock);
  if (bar.buzz) noise(bar.buzz, 1 / pitch);

  const closing = Math.round(table.length * 0.12);
  for (let i = 0; i < closing; i += 1) table[table.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / closing);
  return table;
};

/** The peak of strike and ring together, so that a level asked for is the level heard. */
export const peakOf = (bar: Bar, midi: number, strike: Float32Array, rate: number, share: number) => {
  const turn = (2 * Math.PI * midiToHz(midi) * bar.ring.ratio) / rate;
  const attack = ringAttack(bar, midi) * rate;
  const fall = FALL / (ringSeconds(bar, midi) * rate);
  let peak = 0;
  for (let i = 0; i < rate * 0.05; i += 1) {
    let ring = bar.ring.twin * Math.sin(turn * i);
    for (let k = 0; k < bar.ring.partials.length; k += 1) ring += bar.ring.partials[k] * Math.sin(turn * (k + 1) * i);
    const heard = bar.ring.level * Math.min(1, i / attack) * Math.exp(-fall * i) * ring + share * (strike[i] ?? 0);
    peak = Math.max(peak, Math.abs(heard));
  }
  return peak;
};

/** A written value is let go just before it ends: 12% of it, never more than this. */
const LET_GO = 0.045;
/** From here on it is worth turning the motor. */
const MOTOR_AFTER = 0.4;

interface Motor {
  /** Turns per second, 4 to 6. */
  hz: number;
  /** How much of the ring closes with each turn, 0..1. */
  depth: number;
}

/** Any bar that can be written as a `Bar`: a world may bring its own. */
export const createBar = (kit: InstrumentKit, bar: Bar, motor?: Motor): Prepared => {
  const { context } = kit;
  const { sampleRate } = context;
  // Some browsers refuse buffers under 22050.
  const halfRate = sampleRate >= 44100 ? Math.round(sampleRate / 2) : sampleRate;
  const strikeRate = bar.half ? halfRate : sampleRate;
  const bufferOf = (table: Float32Array, rate: number) => {
    const buffer = context.createBuffer(1, table.length, rate);
    buffer.getChannelData(0).set(table);
    return buffer;
  };
  let ring: AudioBuffer | null = null;
  const strikes = new Map<number, { buffer: AudioBuffer; soft: number; hard: number }>();
  const strikeFor = (midi: number) => {
    const sampled = sampledAt(bar, midi);
    let strike = strikes.get(sampled);
    if (!strike) {
      ring ??= bufferOf(ringTable(bar, halfRate), halfRate);
      const table = strikeTable(bar, sampled, strikeRate);
      const [soft, hard] = bar.touch.map((share) => peakOf(bar, sampled, table, strikeRate, share));
      strike = { buffer: bufferOf(table, strikeRate), soft, hard };
      strikes.set(sampled, strike);
    }
    return strike;
  };
  /** No hand strikes twice alike, but the same song has always the same hand. */
  let hand = 0x3a91;
  const uneven = () => {
    hand = (hand * 75 + 74) % 65537;
    return hand / 32768 - 1;
  };

  const play: Instrument = (to, { at, seconds, midi, level, accent, force }) => {
    const strike = strikeFor(midi);
    const touch = Math.min(1, Math.max(0, force ?? accent ?? level / 0.6));
    const start = kit.soon(at);
    const end = Math.max(start + 0.06, at + seconds);
    const release = Math.min(LET_GO, seconds * 0.12);
    const gone = end + release * 1.6;
    const size = level / (strike.soft + (strike.hard - strike.soft) * touch);
    const share = (bar.touch[0] + (bar.touch[1] - bar.touch[0]) * touch) * (1 + 0.07 * uneven());

    const source = (buffer: AudioBuffer, rate: number) => {
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.setValueAtTime(rate, start);
      const envelope = context.createGain();
      node.connect(envelope);
      return { node, rate, envelope, volume: envelope.gain };
    };

    const hit = source(strike.buffer, 2 ** ((midi - sampledAt(bar, midi)) / 12));
    hit.volume.setValueAtTime(size * share, start);
    hit.volume.setTargetAtTime(0, end - release, release / 3.4);
    const others: AudioNode[] = [hit.envelope];
    let hitOut: AudioNode = hit.envelope;
    if (bar.lid) {
      const lid = context.createBiquadFilter();
      lid.type = 'lowpass';
      // In decibels: flat, without a bump at the edge.
      lid.Q.value = -3;
      lid.frequency.value = Math.min(sampleRate * 0.45, midiToHz(midi) * bar.lid[0] * (bar.lid[1] / bar.lid[0]) ** touch);
      hitOut = hitOut.connect(lid);
      others.push(lid);
    }
    hitOut.connect(to);
    kit.run(hit.node, start, Math.min(gone, start + strike.buffer.duration / hit.rate), others);

    const lasts = ringSeconds(bar, midi);
    const attack = ringAttack(bar, midi);
    const stay = source(ring!, (midiToHz(midi) * bar.ring.ratio * ring!.length) / (RING_WAVES * ring!.sampleRate));
    stay.node.loop = true;
    if (bar.wow) {
      const waver = bar.wow * (1 - touch);
      stay.node.playbackRate.setValueAtTime(stay.rate * (1 + waver), start);
      stay.node.playbackRate.linearRampToValueAtTime(stay.rate * (1 - waver * 0.7), start + 0.17);
      stay.node.playbackRate.linearRampToValueAtTime(stay.rate, start + 0.4);
    }
    stay.volume.setValueAtTime(0, start);
    stay.volume.linearRampToValueAtTime(size * bar.ring.level, start + attack);
    stay.volume.setTargetAtTime(0, start + attack, lasts / FALL);
    stay.volume.setTargetAtTime(0, end - release, release / 3.4);
    const stops = Math.min(gone, start + lasts * 1.15);
    if (motor && seconds > MOTOR_AFTER) {
      // The discs under the bars open and close the resonators, not the metal.
      const fan = context.createOscillator();
      const reach = context.createGain();
      const tube = context.createGain();
      fan.frequency.value = motor.hz;
      reach.gain.value = motor.depth / 2;
      tube.gain.value = 1 - motor.depth / 2;
      fan.connect(reach).connect(tube.gain);
      stay.envelope.connect(tube).connect(to);
      kit.run(fan, start, stops, [reach]);
      kit.run(stay.node, start, stops, [stay.envelope, tube]);
    } else {
      stay.envelope.connect(to);
      kit.run(stay.node, start, stops, [stay.envelope]);
    }
  };
  return Object.assign(play, {
    prepare(midis: readonly number[]) {
      for (const midi of midis) strikeFor(midi);
    }
  });
};

export const createKalimba = (kit: InstrumentKit) => createBar(kit, kalimba);
export const createMarimba = (kit: InstrumentKit) => createBar(kit, marimba);
/** Without a motor it stands still; `{ hz: 4.8, depth: 0.3 }` is slow and gentle. */
export const createVibraphone = (kit: InstrumentKit, motor?: Motor) => createBar(kit, vibraphone, motor);
export const createMusicBox = (kit: InstrumentKit) => createBar(kit, musicBox);
export const createCelesta = (kit: InstrumentKit) => createBar(kit, celesta);
export const createGlockenspiel = (kit: InstrumentKit) => createBar(kit, glockenspiel);
/** The note is the one people sing back; the bell also hums an octave below it. */
export const createBell = (kit: InstrumentKit, third: 'minor' | 'major' = 'minor') =>
  createBar(kit, bellWith(third === 'major' ? 1.25 : 1.2));
