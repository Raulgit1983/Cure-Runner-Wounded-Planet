import { breathe, midiToHz, underLid, type Body, type InstrumentKit, type Note, type Prepared } from './kit';

/**
 * The winds of the band: clarinet, bass clarinet, flute, soft brass and a small
 * reed organ.
 *
 * A blown note is a few things that move apart from each other: a dark tone, an
 * edge that is added on top as the player blows harder, a glint (every other
 * pair of the partials of the edge, with a mind of its own, so that the colour
 * is never still), and breath. All but the breath are one turn of a wave each,
 * computed here from the strength of their partials and played round and round,
 * in step; the breath is noise that beats with the reed. How each of them grows,
 * moves and ends is drawn beforehand as a curve, so a note costs nine or ten
 * nodes, three or four of them sources, and nothing else while it sounds.
 *
 * One player: each instrument remembers when its last note ended. A note that
 * follows without a gap gets a softer tongue and less of a scoop, and the slow
 * drift of pitch and loudness runs on through the whole tune. Nothing has to be
 * said for that; `accent` only leans the note (0.5, or none, is plain).
 */

const TURN = 1024;
/** Seconds between two points of a curve. */
const STEP = 0.004;
const PARTIALS = 40;
/** No partial is written above this, in Hz. */
const HIGHEST = 11000;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const fromDb = (db: number) => 10 ** (db / 20);

/** 0..1, always the same for the same two numbers. */
const chance = (a: number, b: number) => {
  let bits = Math.imul(Math.round(a) + 0x51ed27, 0x9e3779b1) ^ Math.imul(Math.round(b) + 0x2f6e2b, 0x85ebca6b);
  bits = Math.imul(bits ^ (bits >>> 15), 0xc2b2ae35);
  return ((bits ^ (bits >>> 13)) >>> 0) / 0xffffffff;
};
/**
 * A slow unrepeating movement between -1 and 1, `rate` turns of mind a second:
 * nobody holds a note like a machine. Read from the clock, so it runs on from
 * one note to the next.
 */
export const wanderer = (seed: number, rate: number) => {
  let whole = Number.NaN;
  let from = 0;
  let to = 0;
  return (time: number) => {
    const beat = Math.floor(time * rate);
    if (beat !== whole) {
      whole = beat;
      from = 2 * chance(beat, seed) - 1;
      to = 2 * chance(beat + 1, seed) - 1;
    }
    const part = time * rate - beat;
    return from + (to - from) * part * part * (3 - 2 * part);
  };
};

/** The strength of the partials in decibels, the first being the note, at one height of the instrument. */
export interface Register {
  midi: number;
  soft: readonly number[];
  loud: readonly number[];
}
interface Tone {
  seed: number;
  registers: readonly Register[];
  /** After the last one written, how much weaker each further partial is than the one two below it. */
  tail: number;
  /** What the wood or the metal adds wherever the note is: hertz, decibels, width in octaves. */
  body?: readonly (readonly [number, number, number])[];
  /** Hertz where the sound of the instrument ends. */
  dark: number;
  /** Decibels by which one fingering differs from the next. */
  uneven: number;
  /** Strength of each partial wherever the note is, instead of all of the above. Blown harder it has no other colour. */
  fixed?: readonly number[];
}

/** The strength of every partial at a height, soft or loud, the note itself being 1. */
export const partialsOf = (tone: Tone, midi: number, force: 'soft' | 'loud'): Float32Array => {
  const { registers, tail, body = [], dark, uneven, seed, fixed } = tone;
  if (fixed) return Float32Array.from({ length: PARTIALS }, (_, index) => (midiToHz(midi) * (index + 1) < HIGHEST ? (fixed[index] ?? 0) : 0));
  let above = registers.findIndex((register) => register.midi >= midi);
  if (above < 0) above = registers.length - 1;
  const high = registers[above];
  const low = registers[Math.max(0, above - 1)];
  const share = high === low ? 0 : clamp((midi - low.midi) / (high.midi - low.midi));
  const read = (list: readonly number[], index: number): number =>
    index < list.length ? list[index] : read(list, index - 2) - tail;
  const pitch = midiToHz(midi);
  const colour = (hz: number) =>
    body.reduce((sum, [centre, db, width]) => sum + db * Math.exp(-((Math.log2(hz / centre) / width) ** 2)), 0) -
    (hz > dark ? 14 * Math.log2(hz / dark) : 0);
  const partials = new Float32Array(PARTIALS);
  for (let index = 0; index < PARTIALS && pitch * (index + 1) < HIGHEST; index += 1) {
    const db =
      read(low[force], index) * (1 - share) + read(high[force], index) * share +
      colour(pitch * (index + 1)) - colour(pitch) +
      (index > 1 ? uneven * (chance(midi * 64 + index, seed) * 2 - 1) : 0);
    partials[index] = fromDb(db);
  }
  return partials;
};

let sine: Float32Array | null = null;
/** One turn of the wave those partials make. */
export const turnOf = (partials: Float32Array, samples: Float32Array = new Float32Array(TURN)): Float32Array => {
  sine ??= Float32Array.from({ length: TURN }, (_, i) => Math.sin((2 * Math.PI * i) / TURN));
  for (let index = 0; index < partials.length; index += 1) {
    const strength = partials[index];
    if (Math.abs(strength) < 1e-5) continue;
    for (let i = 0; i < TURN; i += 1) samples[i] += strength * sine[(i * (index + 1)) & (TURN - 1)];
  }
  return samples;
};

export interface Wind extends Tone {
  /** Seconds the tone and its edge need to speak, and how far the edge first goes too far. */
  speak: number;
  open: number;
  over: number;
  /** What is left after the first moment, and how a long note swells. */
  rest: number;
  swell: number;
  /** The tongue against the reed: strength beside the tone, and seconds. */
  tongue: number;
  tongueSeconds: number;
  /** Breath beside the tone, and the bands it is heard in: hertz, and how narrow. */
  breath: number;
  air: (pitch: number) => readonly (readonly [number, number])[];
  /** Cents below the note where it begins. */
  scoop: number;
  /** Cents and share of loudness by which player and note wander. */
  drift: number;
  tremble: number;
  /** Share by which edge and glint wander apart; 0 keeps them one, where the breath is colour enough. */
  glint: number;
  vibrato: { after: number; hz: number; cents: number; loud: number };
}

/** A held note is let go within an eighth of its value, and is gone when it ends. */
export const releaseOf = (seconds: number) => Math.min(0.045, seconds * 0.115);
/** How hard the player blows, 0..1: 0.7 for a plain full voice (0.3), or as hard as he is told. */
export const pressureOf = ({ level, accent = 0.5, force }: Pick<Note, 'level' | 'accent' | 'force'>) =>
  clamp(force ?? (Math.max(0, level) / 0.3) ** 0.7 * 0.7 + (accent - 0.5) * 0.4, 0.04, 1);
/** How much of the edge that pressure brings out. */
export const edgeOf = (pressure: number) => pressure ** 2.2;

export interface Shape {
  /** Seconds between two points. */
  step: number;
  tone: Float32Array;
  edge: Float32Array;
  glint: Float32Array;
  /** Pitch as a factor, 1 being in tune. */
  bend: Float32Array;
  breath: Float32Array;
}
/**
 * One note, drawn: how tone, edge, pitch and breath move from its beat to its
 * end. `at` is the time on the clock, from which the slow drift is read. With a
 * `body` it is a gesture: the tone falls back to a plateau, the edge sooner still.
 */
export const shapeOf = (wind: Wind, at: number, seconds: number, pressure: number, follows: boolean, body?: Body): Shape => {
  const points = Math.max(8, Math.ceil(seconds / STEP)) + 1;
  const step = seconds / (points - 1);
  const shape: Shape = {
    step,
    tone: new Float32Array(points),
    edge: new Float32Array(points),
    glint: new Float32Array(points),
    bend: new Float32Array(points),
    breath: new Float32Array(points)
  };
  const { seed } = wind;
  const vibrato = { ...wind.vibrato, after: body?.trembles ?? wind.vibrato.after };
  const rest = body?.rest ?? wind.rest;
  const settle = body?.settle ?? 0.09;
  const grows = body ? (body.swell ?? 0) : wind.swell;
  // An attack is all there when the tone has made 95 % of its way.
  const speak = body?.attack ? body.attack / 2.1 : wind.speak;
  const slower = speak / wind.speak;
  const holds = body ? speak : 0.025;
  const letGo = seconds - releaseOf(seconds);
  const long = clamp((seconds - 0.4) / 0.8);
  const edgeShare = edgeOf(pressure);
  const tongue = wind.tongue * (follows ? 0.4 : 1) * (0.55 + 0.65 * pressure);
  const over = wind.over * (follows ? 0.5 : 1);
  const scoop = wind.scoop * (follows ? 0.4 : 1);
  const speaks = (t: number, needs: number) => 1 - Math.exp(-((t / needs) ** 1.5));
  const loudness = wanderer(seed + 1, 5.3);
  const colour = wanderer(seed + 2, 7.3);
  const sheen = wanderer(seed + 7, 5.9);
  const pitch = wanderer(seed + 3, 1.3);
  const lip = wanderer(seed + 4, 9);
  const hand = wanderer(seed + 5, 1.7);
  const lungs = wanderer(seed + 6, 14);
  for (let i = 0; i < points; i += 1) {
    const t = i * step;
    const now = at + t;
    const fall = t <= letGo ? 1 : Math.cos((Math.PI / 2) * clamp((t - letGo) / (seconds - letGo))) ** 1.3;
    const settled = 1 - Math.exp(-Math.max(0, t - holds) / settle);
    const swell = grows * long * Math.sin(Math.PI * (t / seconds) ** 0.8);
    const stays = 1 - (1 - rest) * settled + swell;
    const shakes = vibrato.after + 0.3 < seconds && t > vibrato.after;
    const depth = shakes ? clamp((t - vibrato.after) / 0.5) : 0;
    const wave = shakes ? Math.sin(2 * Math.PI * vibrato.hz * (t - vibrato.after) + 0.5 * hand(now)) : 0;
    const steady = 1 + wind.tremble * loudness(now) * settled + vibrato.loud * depth * wave;
    shape.tone[i] = speaks(t, speak) * stays * steady * fall;
    // The edge comes and goes sooner than the tone, and moves more.
    const sharp = edgeShare * (1 + over * Math.exp(-t / 0.05)) * stays ** 2 * steady ** 2 * fall ** 2;
    const opens = wind.open * slower * (follows ? 1.15 : 1);
    shape.edge[i] = sharp * speaks(t, opens) * (1 + wind.glint * colour(now) * settled);
    shape.glint[i] = sharp * speaks(t, opens * 1.3) * (1 + wind.glint * sheen(now) * settled);
    shape.bend[i] =
      2 ** ((-scoop * Math.exp(-t / 0.016) + wind.drift * pitch(now) + 0.3 * wind.drift * lip(now) +
        vibrato.cents * depth * wave) / 1200);
    shape.breath[i] =
      (wind.breath * (1.25 - 0.45 * pressure) * (1 + 1.2 * Math.exp(-t / 0.05)) * (1 + 0.25 * lungs(now)) +
        tongue * Math.min(1, t / 0.0015) * Math.exp(-t / wind.tongueSeconds)) * fall;
  }
  return shape;
};

/** Seconds of breath before the reed answers. */
const INHALE = 0.006;

const createWind = (kit: InstrumentKit, wind: Wind): Prepared => {
  const { context } = kit;
  const made = new Map<number, AudioBuffer[]>();
  const tablesOf = (midi: number) => {
    const key = Math.round(midi);
    let tables = made.get(key);
    if (!tables) {
      const soft = partialsOf(wind, key, 'soft');
      const more = partialsOf(wind, key, 'loud').map((strength, index) => strength - soft[index]);
      const every = (pairs: 0 | 2) => more.map((strength, index) => (((index + 1) & 2) === pairs ? strength : 0));
      const layers = wind.fixed ? [soft] : wind.glint ? [soft, every(2), every(0)] : [soft, more];
      tables = layers.map((partials) => {
        const buffer = context.createBuffer(1, TURN, context.sampleRate);
        turnOf(partials, buffer.getChannelData(0));
        return buffer;
      });
      made.set(key, tables);
    }
    return tables;
  };
  let lastEnd = Number.NEGATIVE_INFINITY;

  const play = (to: AudioNode, note: Note) => {
    const start = kit.soon(note.at);
    const seconds = Math.max(0.06, note.at + note.seconds - start);
    const end = start + seconds;
    const follows = Math.abs(start - lastEnd) < 0.03;
    lastEnd = end;
    const pressure = pressureOf(note);
    const pitch = midiToHz(note.midi);
    const tables = tablesOf(note.midi);
    const shape = shapeOf(wind, start, seconds, pressure, follows, note.body);

    // The loudest moment of the note is `level`, whatever its colour.
    const loudestEdge = edgeOf(pressure);
    const [tone, ...edges] = tables.map((buffer) => buffer.getChannelData(0));
    let peak = 0;
    for (let i = 0; i < TURN; i += 4) {
      peak = Math.max(peak, Math.abs(edges.reduce((sum, edge) => sum + loudestEdge * edge[i], tone[i])));
    }
    // A body that withdraws at once never reaches its first moment: the level asked for is the top it does reach.
    if (note.body) peak *= shape.tone.reduce((top, value) => Math.max(top, value), 0.05);
    const level = note.level / peak;

    const rate = (pitch * TURN) / context.sampleRate;
    const rates = shape.bend.map((bend) => bend * rate);
    const curves = [shape.tone, shape.edge, shape.glint];
    const out = underLid(kit, to, note, start);
    const lid = out === to ? [] : [out];
    const reed = tables.map((buffer, index) => {
      const source = context.createBufferSource();
      const envelope = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rates[0];
      source.playbackRate.setValueCurveAtTime(rates, start, seconds);
      envelope.gain.setValueCurveAtTime(curves[index].map((value) => value * level), start, seconds);
      source.connect(envelope).connect(out);
      return { source, envelope };
    });
    for (const [index, { source, envelope }] of reed.entries()) kit.run(source, start, end, index ? [envelope] : [envelope, ...lid]);
    /** The noise is shared and always starts at its beginning: another speed is another breath. */
    const speed = 0.82 + 0.36 * chance(Math.round(start * 1000), note.midi);
    if (note.air) breathe(kit, to, note.air, note.level, start, end, speed);
    if (note.air !== undefined) return;

    // The breath is there before the reed answers, when there is still time for it.
    const early = Math.max(0, Math.floor((start - kit.soon(start - INHALE)) / shape.step));
    const breathing = new Float32Array(early + shape.breath.length);
    for (let i = 1; i < breathing.length; i += 1) {
      breathing[i] = note.level * (i < early ? (shape.breath[0] * i) / early : shape.breath[i - early]);
    }
    const inhale = start - early * shape.step;
    const air = context.createBufferSource();
    const beating = context.createGain();
    const breath = context.createGain();
    air.buffer = kit.noise;
    air.loop = true;
    air.playbackRate.value = speed;
    const bands = wind.air(pitch).map(([hz, narrow]) => {
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = Math.min(hz, context.sampleRate * 0.4);
      band.Q.value = narrow;
      air.connect(band).connect(beating);
      return band;
    });
    // The reed lets the air through in puffs, so the breath belongs to the note.
    reed[0].source.connect(beating.gain);
    breath.gain.setValueCurveAtTime(breathing, inhale, (breathing.length - 1) * shape.step);
    beating.connect(breath).connect(to);

    kit.run(air, inhale, end, [...bands, beating, breath]);
  };
  return Object.assign(play, {
    prepare(midis: readonly number[]) {
      for (const midi of midis) tablesOf(midi);
    }
  });
};

/**
 * A closed cylinder: below C5 the even partials are all but missing. Written at
 * sounding pitch, from its lowest D to where it stops being gentle.
 */
export const CLARINET: Wind = {
  seed: 11,
  registers: [
    { midi: 50, soft: [0, -46, -9, -46, -24, -46, -35, -48, -44, -50, -50, -54], loud: [0, -34, 0, -32, -4, -28, -7, -24, -12, -23, -16, -23] },
    { midi: 60, soft: [0, -46, -12, -46, -28, -46, -39, -50, -47, -52, -54, -58], loud: [0, -33, -0.5, -31, -5, -28, -9, -25, -14, -26, -19, -28] },
    { midi: 69, soft: [0, -38, -16, -44, -33, -48, -44, -52, -52, -56, -60, -62], loud: [0, -26, -3, -24, -8, -24, -13, -25, -19, -29, -25, -33] },
    { midi: 73, soft: [0, -27, -20, -38, -37, -48, -48, -56, -58, -62, -66, -70], loud: [0, -13, -6, -17, -13, -23, -19, -29, -26, -35, -34, -42] },
    { midi: 81, soft: [0, -22, -28, -40, -46, -54, -60, -66, -70, -74, -78, -80], loud: [0, -8, -11, -19, -22, -29, -34, -42, -48, -54, -60, -64] },
    { midi: 90, soft: [0, -20, -34, -46, -56, -64, -70, -76, -80, -80, -80, -80], loud: [0, -10, -20, -29, -37, -45, -52, -60, -66, -70, -74, -78] }
  ],
  tail: 5,
  body: [[1500, 3, 0.55]],
  dark: 5200,
  uneven: 1.4,
  speak: 0.0155,
  open: 0.024,
  over: 0.18,
  rest: 0.84,
  swell: 0.13,
  tongue: 0.09,
  tongueSeconds: 0.009,
  breath: 0.022,
  air: () => [[2500, 0.8]],
  scoop: 9,
  drift: 2.2,
  tremble: 0.028,
  glint: 0.14,
  vibrato: { after: 0.6, hz: 4.3, cents: 3, loud: 0.02 }
};

/** The same family an octave and more below: hollow, with more air and more key. */
export const BASS_CLARINET: Wind = {
  ...CLARINET,
  seed: 23,
  registers: [
    { midi: 34, soft: [0, -34, -4, -34, -12, -34, -20, -36, -27, -38, -33, -40], loud: [0, -26, 1, -24, -1, -21, -4, -18, -7, -17, -10, -18] },
    { midi: 46, soft: [0, -38, -8, -38, -18, -38, -27, -40, -35, -44, -42, -46], loud: [0, -29, -1, -27, -4, -24, -8, -21, -12, -21, -16, -23] },
    { midi: 58, soft: [0, -40, -12, -42, -26, -44, -36, -48, -45, -52, -52, -56], loud: [0, -28, -3, -27, -8, -26, -13, -26, -18, -28, -23, -31] },
    { midi: 70, soft: [0, -27, -20, -38, -37, -48, -48, -56, -58, -62, -66, -70], loud: [0, -15, -8, -19, -15, -25, -21, -31, -28, -37, -36, -44] }
  ],
  tail: 3.5,
  body: [[450, 3.5, 0.6], [1500, 2, 0.5]],
  dark: 3600,
  speak: 0.011,
  open: 0.018,
  over: 0.3,
  tongue: 0.16,
  tongueSeconds: 0.011,
  breath: 0.034,
  air: () => [[1500, 0.6]],
  scoop: 8,
  drift: 2.6
};

export const FLUTE: Wind = {
  seed: 37,
  registers: [
    { midi: 59, soft: [0, -12, -22, -32, -40, -48, -56], loud: [0, -3, -11, -17, -22, -28, -34] },
    { midi: 71, soft: [0, -16, -28, -40, -50, -58, -64], loud: [0, -7, -16.5, -24, -30, -37, -44] },
    { midi: 83, soft: [0, -20, -36, -48, -58, -66, -72], loud: [0, -11, -22, -32, -42, -52, -60] },
    { midi: 96, soft: [0, -24, -42, -56, -66, -72, -78], loud: [0, -16, -30, -42, -54, -64, -72] }
  ],
  tail: 12,
  dark: 6000,
  uneven: 1.2,
  // The octave speaks before the note does: that is the chiff.
  speak: 0.0175,
  open: 0.009,
  over: 1.1,
  rest: 0.86,
  swell: 0.14,
  tongue: 0.13,
  tongueSeconds: 0.016,
  breath: 0.1,
  // Air across the hole, and the same air as the tube answers it.
  air: (pitch) => [[Math.max(2600, pitch * 3), 0.7], [pitch, 5]],
  scoop: 12,
  drift: 3,
  tremble: 0.04,
  glint: 0,
  vibrato: { after: 0.32, hz: 5, cents: 13, loud: 0.1 }
};

/** Between a flugelhorn (0) and a muted trumpet (1). */
export const softBrass = (mute: number): Wind => ({
  seed: 53,
  registers: [
    { midi: 50, soft: [0, -1, -6, -11, -17, -23, -29, -35, -41, -47, -52, -57], loud: [0, 5, 7, 6, 4, 1, -2, -5, -8, -11, -14, -17] },
    { midi: 60, soft: [0, -6, -14, -22, -29, -36, -43, -49, -55, -60, -65, -70], loud: [0, 2, 1, -2, -5, -8, -11, -14, -18, -22, -26, -30] },
    { midi: 72, soft: [0, -11, -23, -33, -42, -51, -59, -66, -72, -78, -80, -80], loud: [0, -2, -6, -11, -16, -21, -26, -31, -36, -41, -46, -51] },
    { midi: 84, soft: [0, -16, -31, -44, -55, -65, -72, -78, -80, -80, -80, -80], loud: [0, -7, -14, -22, -30, -38, -46, -54, -60, -66, -70, -74] }
  ],
  tail: 8,
  body: [[1500, 13 * mute, 0.33], [600, -5 * mute, 0.6]],
  dark: 3400,
  uneven: 0.7,
  speak: 0.0135,
  // The bell opens after the lip has begun.
  open: 0.029,
  over: 0.55,
  rest: 0.82,
  swell: 0.18,
  tongue: 0.05,
  tongueSeconds: 0.014,
  breath: 0.014,
  air: (pitch) => [[Math.max(900, pitch * 2), 0.7]],
  scoop: 16,
  drift: 2.5,
  tremble: 0.025,
  glint: 0.1,
  vibrato: { after: 0.55, hz: 4.8, cents: 6, loud: 0.03 }
});

export interface Reed {
  /** Strength of each partial, the first being the note, instead of the colour it was born with. */
  partials?: readonly number[];
  /** Played softly and far behind: its edge moves as one, not in two halves. One source less in each note. */
  plain?: boolean;
}
const windOf = (wind: Wind) => (kit: InstrumentKit, { partials, plain }: Reed = {}) =>
  createWind(kit, partials ? { ...wind, fixed: partials } : plain ? { ...wind, glint: 0 } : wind);
export const createClarinet = windOf(CLARINET);
export const createBassClarinet = windOf(BASS_CLARINET);
export const createFlute = windOf(FLUTE);
export const createSoftBrass = (kit: InstrumentKit, mute = 0.4): Prepared => createWind(kit, softBrass(mute));

/** Free reeds in a wooden box: every partial is there, none of them sharp. */
const reeds = (seed: number, edge: number): Tone => ({
  seed,
  registers: [
    { midi: 40, soft: [], loud: [0, -1, -3, -5, -7, -9, -11, -13, -15, -17, -19, -21].map((db, i) => db + edge * i) },
    { midi: 64, soft: [], loud: [0, -4, -8, -11, -15, -18, -22, -25, -29, -32, -36, -39].map((db, i) => db + edge * i) },
    { midi: 88, soft: [], loud: [0, -9, -16, -23, -30, -37, -44, -51, -58, -65, -72, -79] }
  ],
  tail: 5,
  body: [[700, 2, 0.8]],
  dark: 2600,
  uneven: 2
});
export const REEDS = [reeds(71, 0), reeds(83, 0.8)] as const;
/** Cents between the two reeds, and how strong the second is beside the first. */
export const REED_APART = 5;
const SECOND_REED = 0.32;

/**
 * A chord instrument: call it once for each voice of the chord. Four nodes a
 * voice. The second reed is a little sharp and a little brighter, and it is the
 * one the bellows push: the two beat slowly against each other.
 */
export const createReedOrgan = (kit: InstrumentKit, { partials }: Reed = {}): Prepared => {
  const { context } = kit;
  const made = new Map<number, { buffers: AudioBuffer[]; peak: number }>();
  const tablesOf = (midi: number) => {
    const key = Math.round(midi);
    let tables = made.get(key);
    if (!tables) {
      const buffers = REEDS.map((tone) => {
        const buffer = context.createBuffer(1, TURN, context.sampleRate);
        turnOf(partialsOf(partials ? { ...tone, fixed: partials } : tone, key, 'loud'), buffer.getChannelData(0));
        return buffer;
      });
      const [first, second] = buffers.map((buffer) => buffer.getChannelData(0));
      let peak = 0;
      for (let i = 0; i < TURN; i += 2) peak = Math.max(peak, Math.abs(first[i] + SECOND_REED * second[i]));
      tables = { buffers, peak };
      made.set(key, tables);
    }
    return tables;
  };
  let breaths = 0;
  const play = (to: AudioNode, note: Note) => {
    const { at, seconds: written, midi, level, body, air } = note;
    const start = kit.soon(at);
    const seconds = Math.max(0.06, at + written - start);
    const { buffers, peak } = tablesOf(midi);
    const out = underLid(kit, to, note, start);
    // As with a wind: all there when it has made 95 % of its way, and then it withdraws.
    const speak = body?.attack ? body.attack / 2.1 : 0.016;
    const stays = (t: number) => (body ? 1 - (1 - body.rest) * (1 - Math.exp(-Math.max(0, t - speak) / body.settle)) : 1);
    const letGo = seconds - releaseOf(seconds);
    const points = Math.max(8, Math.ceil(seconds / STEP)) + 1;
    buffers.forEach((buffer, index) => {
      const box = wanderer(71, 0.9);
      const curve = new Float32Array(points);
      for (let i = 0; i < points; i += 1) {
        const t = (i * seconds) / (points - 1);
        const fall = t <= letGo ? 1 : Math.cos((Math.PI / 2) * clamp((t - letGo) / (seconds - letGo))) ** 1.3;
        const speaks = 1 - Math.exp(-((t / (index ? speak * 1.5 : speak)) ** 1.5));
        // The bellows belong to the box, so every voice of a chord swells together.
        const bellows = 0.86 + 0.14 * (1 - Math.exp(-t / 0.35)) + (index ? 0.12 : 0.045) * box(start + t);
        curve[i] = (level / peak) * (index ? SECOND_REED : 1) * speaks * stays(t) * bellows * fall;
      }
      const source = context.createBufferSource();
      const envelope = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = (midiToHz(midi) * 2 ** ((index ? REED_APART : 0) / 1200) * TURN) / context.sampleRate;
      envelope.gain.setValueCurveAtTime(curve, start, seconds);
      source.connect(envelope).connect(out);
      kit.run(source, start, start + seconds, index || out === to ? [envelope] : [envelope, out]);
    });
    if (air) breathe(kit, to, air, level, start, start + seconds, 0.84 + 0.32 * chance((breaths += 1), midi));
  };
  return Object.assign(play, {
    prepare(midis: readonly number[]) {
      for (const midi of midis) tablesOf(midi);
    }
  });
};
