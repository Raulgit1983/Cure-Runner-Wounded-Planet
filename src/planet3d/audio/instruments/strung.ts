import { midiToHz, type InstrumentKit, type Note } from './kit';

/**
 * The arithmetic of a string: struck, plucked or bowed, and the wooden box
 * under it. Pure functions that fill tables of samples; `tablesFor` keeps them
 * and plays them. No recordings: a table is worked out from the physics.
 */

/** Tables are worked out for one note in so many; the others are played a little faster or slower. */
export const nearestRoot = (midi: number, every: number) => Math.round(midi / every) * every;

/** The same noise every time. -1..1. */
export const seeded = (seed: number) => {
  let state = (seed * 0x9e3779b1) | 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 0xffffffff) * 2 - 1;
  };
};

/** One way of ringing: how fast it swings, how strong it is, and the seconds it takes to fall 60 dB. */
export interface Mode {
  hz: number;
  level: number;
  fall: number;
}
const LOST = Math.log(1000);
/** Below this share of the loudest mode nobody hears it any more, and it costs time to add. */
const FAINT = 0.00012;

/** Adds modes to a table. Each starts from rest, so the table begins at zero. */
export const addModes = (table: Float32Array, rate: number, modes: readonly Mode[]) => {
  const loudest = modes.reduce((most, mode) => Math.max(most, Math.abs(mode.level)), 0);
  for (const { hz, level, fall } of modes) {
    if (hz >= rate * 0.46 || Math.abs(level) <= loudest * FAINT) continue;
    const turn = (2 * Math.PI * hz) / rate;
    const keep = Math.exp(-LOST / (fall * rate));
    const heard = Math.log(Math.abs(level) / (loudest * FAINT)) / LOST;
    const length = Math.min(table.length, Math.ceil(heard * fall * rate));
    // A swinging mode needs only its last two samples: no sine is asked for.
    const swing = 2 * keep * Math.cos(turn);
    const lose = keep * keep;
    let before = 0;
    let now = level * keep * Math.sin(turn);
    for (let i = 1; i < length; i += 1) {
      table[i] += now;
      const next = swing * now - lose * before;
      before = now;
      now = next;
    }
  }
  return table;
};

/** A soft puff: noise through a gentle lowpass, gone after `seconds`. */
export const addPuff = (table: Float32Array, rate: number, level: number, seconds: number, below: number, seed: number) => {
  const next = seeded(seed);
  const open = 1 - Math.exp((-2 * Math.PI * below) / rate);
  const length = Math.min(table.length, Math.ceil(seconds * rate));
  let a = 0;
  let b = 0;
  // What the lowpass takes away is given back, so that `level` means something.
  const strength = level / Math.sqrt(open);
  for (let i = 0; i < length; i += 1) {
    const place = i / length;
    a += (next() - a) * open;
    b += (a - b) * open;
    table[i] += b * strength * Math.min(1, place * 6) * (1 - place) ** 2;
  }
  return table;
};

/** Begins and ends at zero and never goes above 1. The channels keep their balance. */
export const finish = (channels: readonly Float32Array[], rate: number, fadeIn: number, fadeOut: number) => {
  let peak = 0;
  for (const table of channels) {
    const rise = Math.round(fadeIn * rate);
    const fall = Math.min(table.length, Math.round(fadeOut * rate));
    for (let i = 0; i < rise; i += 1) table[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
    for (let i = 0; i < fall; i += 1) table[table.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fall);
    for (let i = 0; i < table.length; i += 1) {
      const value = table[i];
      if (value > peak) peak = value;
      else if (-value > peak) peak = -value;
    }
  }
  const even = peak > 0 ? 0.98 / peak : 1;
  for (const table of channels) for (let i = 0; i < table.length; i += 1) table[i] *= even;
  return channels;
};

/** A resonance of the wooden box: the browser's own filters, written out so that they can also be counted. */
export interface Resonance {
  type: 'peaking' | 'lowpass' | 'highpass';
  hz: number;
  /** For the two passes this is in decibels, as the browser has it. */
  Q: number;
  gain?: number;
}
export type Coefficients = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];
export const coefficientsOf = ({ type, hz, Q, gain = 0 }: Resonance, rate: number): Coefficients => {
  const turn = (2 * Math.PI * Math.min(hz, rate * 0.49)) / rate;
  const cos = Math.cos(turn);
  if (type === 'peaking') {
    const size = 10 ** (gain / 40);
    const alpha = Math.sin(turn) / (2 * Q);
    const a0 = 1 + alpha / size;
    return [(1 + alpha * size) / a0, (-2 * cos) / a0, (1 - alpha * size) / a0, (-2 * cos) / a0, (1 - alpha / size) / a0];
  }
  const alpha = Math.sin(turn) / (2 * 10 ** (Q / 20));
  const a0 = 1 + alpha;
  const side = type === 'lowpass' ? 1 - cos : 1 + cos;
  return [side / 2 / a0, (type === 'lowpass' ? side : -side) / a0, side / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0];
};

/** What the box does to one frequency: how much of it, and how late. */
export const boxAt = (box: readonly Resonance[], hz: number, rate = 44100) => {
  let size = 1;
  let phase = 0;
  const turn = (2 * Math.PI * hz) / rate;
  for (const resonance of box) {
    const [b0, b1, b2, a1, a2] = coefficientsOf(resonance, rate);
    const c1 = Math.cos(turn);
    const s1 = -Math.sin(turn);
    const c2 = Math.cos(2 * turn);
    const s2 = -Math.sin(2 * turn);
    const top = [b0 + b1 * c1 + b2 * c2, b1 * s1 + b2 * s2];
    const bottom = [1 + a1 * c1 + a2 * c2, a1 * s1 + a2 * s2];
    size *= Math.hypot(top[0], top[1]) / Math.hypot(bottom[0], bottom[1]);
    phase += Math.atan2(top[1], top[0]) - Math.atan2(bottom[1], bottom[0]);
  }
  return { size, phase };
};

/** Sends a table through the box, in place. */
export const throughBox = (table: Float32Array, box: readonly Resonance[], rate: number) => {
  for (const resonance of box) {
    const [b0, b1, b2, a1, a2] = coefficientsOf(resonance, rate);
    let one = 0;
    let two = 0;
    for (let i = 0; i < table.length; i += 1) {
      const input = table[i];
      const out = b0 * input + one;
      one = b1 * input - a1 * out + two;
      two = b2 * input - a2 * out;
      table[i] = out;
    }
  }
  return table;
};

/**
 * What the bow gives to the string: the corner that runs round it makes every
 * partial, each as much weaker as it is higher; those that have a still point
 * under the hair are a little weaker again.
 */
export const bowed = (hz: number, below: number, bow = 9.3) =>
  Array.from({ length: Math.max(1, Math.min(64, Math.floor(below / hz))) }, (_, i) => {
    const n = i + 1;
    return (0.55 + 0.45 * Math.abs(Math.sin((n * Math.PI) / bow))) / n;
  });

/**
 * How hard it is played, 0..1, from how loud it is asked to be and how much it
 * leans. It changes the colour, never the peak.
 */
export const forceOf = ({ level, accent = 0.6, force }: Pick<Note, 'level' | 'accent' | 'force'>) =>
  force ?? Math.max(0, Math.min(1, 0.1 + 0.5 * Math.min(1.2, level / 0.32) + 0.35 * accent));

/** The last moment of a note: 12% of it, never more than a breath. */
export const releaseOf = (seconds: number) => Math.min(0.045, seconds * 0.12);

export interface Tables {
  /** Works a note's table out if it is not there yet. */
  buffer(midi: number): AudioBuffer;
  prepare(midis: readonly number[]): void;
  /** A source tuned to the note, not started. */
  source(midi: number): { source: AudioBufferSourceNode; rate: number; buffer: AudioBuffer };
}
/** Keeps the tables of one instrument: one buffer for each few semitones. */
export const tablesFor = (
  { context }: InstrumentKit,
  every: number,
  rate: number,
  compute: (midi: number) => readonly Float32Array[]
): Tables => {
  const buffers = new Map<number, AudioBuffer>();
  const buffer = (midi: number) => {
    const root = nearestRoot(midi, every);
    let found = buffers.get(root);
    if (!found) {
      const channels = compute(root);
      found = context.createBuffer(channels.length, channels[0].length, rate);
      channels.forEach((samples, index) => found?.getChannelData(index).set(samples));
      buffers.set(root, found);
    }
    return found;
  };
  return {
    buffer,
    prepare: (midis) => midis.forEach(buffer),
    source(midi) {
      const source = context.createBufferSource();
      source.buffer = buffer(midi);
      const speed = midiToHz(midi) / midiToHz(nearestRoot(midi, every));
      source.playbackRate.value = speed;
      return { source, rate: speed, buffer: source.buffer };
    }
  };
};

/** Lets a struck or plucked note go at the end of its value, softly. Returns when the source may stop. */
export const damp = (gain: AudioParam, start: number, seconds: number, rings: number) => {
  if (rings <= seconds) return start + rings;
  const release = Math.max(0.012, releaseOf(seconds));
  gain.setTargetAtTime(0, start + seconds - release, release / 3.4);
  return start + seconds + release * 1.4;
};
