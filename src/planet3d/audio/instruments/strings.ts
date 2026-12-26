import { fadeOf, midiToHz, openingOf, type Closing, type Instrument, type InstrumentKit, type Manner, type Note, type Prepared } from './kit';
import {
  addModes,
  addPuff,
  bowed,
  boxAt,
  damp,
  finish,
  forceOf,
  releaseOf,
  seeded,
  tablesFor,
  throughBox,
  type Mode,
  type Resonance
} from './strung';

/**
 * The strings of the band: a section that can hold a chord for bars, one cello,
 * the same strings plucked, and a harp.
 */

/** The box of a violin and a viola between them, as the section is heard from a chair. */
export const SECTION_BOX: readonly Resonance[] = [
  { type: 'highpass', hz: 120, Q: -3 },
  { type: 'peaking', hz: 280, Q: 2.6, gain: 5 },
  { type: 'peaking', hz: 505, Q: 2.4, gain: 5 },
  { type: 'peaking', hz: 1150, Q: 1.2, gain: -3 },
  { type: 'peaking', hz: 2900, Q: 0.8, gain: 6 },
  { type: 'lowpass', hz: 4800, Q: -2 }
];
export const CELLO_BOX: readonly Resonance[] = [
  { type: 'peaking', hz: 104, Q: 2.2, gain: 3 },
  { type: 'peaking', hz: 278, Q: 2.6, gain: 5 },
  { type: 'peaking', hz: 490, Q: 2.4, gain: 5 },
  { type: 'peaking', hz: 1100, Q: 1.1, gain: -3 },
  { type: 'peaking', hz: 2500, Q: 0.8, gain: 7 },
  { type: 'lowpass', hz: 4600, Q: -2 }
];

// ---------------------------------------------------------------- the section

export const SECTION_RATE = 22050;
export const SECTION_EVERY = 4;
/** The players find each other (and their vibrato arrives) in the head; then the table goes round. */
export const SECTION_HEAD = 0.75;
export const SECTION_LOOP = 2.8;
const LAPS = Math.round(SECTION_LOOP * SECTION_RATE);
const HEAD = Math.round(SECTION_HEAD * SECTION_RATE);

interface Player {
  /** Cents from the note. */
  off: number;
  /** Turns of vibrato in one lap (5 to 6.5 a second), and how wide, in cents. */
  turns: number;
  wide: number;
  /** Where they sit, -1..1, and how near. */
  seat: number;
  near: number;
  /** Seconds they come late, and turns of the string ahead of the others when they do. */
  late: number;
  ahead: number;
}
export const SECTION_PLAYERS: readonly Player[] = [
  { off: 0.5, turns: 15, wide: 12, seat: -0.15, near: 1.6, late: 0, ahead: 0 },
  { off: -6, turns: 14, wide: 14, seat: -0.85, near: 0.9, late: 0.006, ahead: -0.24 },
  { off: 7, turns: 16, wide: 11, seat: 0.8, near: 0.9, late: 0.004, ahead: 0.21 },
  { off: -3.5, turns: 17, wide: 10, seat: 0.45, near: 0.9, late: 0.011, ahead: 0.38 },
  { off: 4, turns: 18, wide: 13, seat: -0.5, near: 0.9, late: 0.008, ahead: -0.4 }
];

const SINE = Float32Array.from({ length: 1024 }, (_, k) => Math.sin((2 * Math.PI * k) / 1024));

/**
 * Five players on one note, left and right. Everything in the lap comes back to
 * where it began (whole turns of the string, of the vibrato and of the slow
 * drift), so it can go round for bars without a seam.
 */
export const sectionTable = (midi: number): [Float32Array, Float32Array] => {
  const hz = midiToHz(midi);
  const left = new Float32Array(HEAD + LAPS);
  const right = new Float32Array(HEAD + LAPS);
  const CYCLE = 1024;
  const cycle = new Float32Array(CYCLE + 1);
  bowed(hz, 8600).forEach((level, i) => {
    const n = i + 1;
    // One sine is worked out once; every partial walks through it at its own pace.
    for (let k = 0; k <= CYCLE; k += 1) cycle[k] += level * SINE[(k * n) & (CYCLE - 1)];
  });
  const next = seeded(midi + 101);
  // The hair of the bows: the same lap of noise again and again.
  const hair = new Float32Array(LAPS);
  for (let i = 0; i < LAPS; i += 1) hair[i] = next();
  const BLOCK = 32;
  SECTION_PLAYERS.forEach(({ off, turns, wide, seat, near: close, late, ahead }, player) => {
    const whole = Math.round(hz * 2 ** (off / 1200) * SECTION_LOOP);
    // Cents of pitch, as turns of the string ahead or behind.
    const depth = (hz * wide * 5.78e-4 * SECTION_LOOP) / (2 * Math.PI * turns);
    const drift = (hz * 2.5 * 5.78e-4 * SECTION_LOOP) / (2 * Math.PI);
    const [a, b, c, d] = [next(), next(), next(), next()].map((value) => (value + 1) * Math.PI);
    /** Turns of the string at a sample; the lap begins at 0. */
    const turnsAt = (i: number) => {
      const lap = (i - HEAD) / LAPS;
      const arrives = Math.min(1, Math.max(0, (i / SECTION_RATE - 0.28) / (SECTION_HEAD - 0.3)));
      return (
        whole * lap +
        depth * arrives * arrives * (3 - 2 * arrives) * Math.sin(2 * Math.PI * turns * lap + a) +
        drift * Math.sin(2 * Math.PI * lap + b)
      );
    };
    /** How much string and how much hair: the bow bites, then sings, and nobody presses it evenly. */
    const drawn = (i: number): [string: number, hair: number] => {
      const since = i / SECTION_RATE - late;
      if (since <= 0) return [0, 0];
      const lap = (i - HEAD) / LAPS;
      const press = Math.min(1, since / 0.013) * (1 + 0.13 * Math.sin(2 * Math.PI * lap + c) + 0.08 * Math.sin(4 * Math.PI * lap + d));
      return [press * (1 + 0.3 * Math.exp(-since / 0.05)), press * (0.06 + 0.5 * Math.exp(-since / 0.022))];
    };
    const onLeft = close * Math.cos(((seat + 1) * Math.PI) / 4);
    const onRight = close * Math.sin(((seat + 1) * Math.PI) / 4);
    // They begin nearly together, so that the first moment is as full as the rest.
    const begins = HEAD + ahead - turnsAt(Math.round(late * SECTION_RATE));
    let from = (turnsAt(0) + begins) * CYCLE;
    let [string, rosin] = drawn(0);
    let hairAt = (player * 9973) % LAPS;
    for (let i = 0; i < left.length; i += BLOCK) {
      const to = (turnsAt(i + BLOCK) + begins) * CYCLE;
      const [stringNext, rosinNext] = drawn(i + BLOCK);
      const step = (to - from) / BLOCK;
      const stringStep = (stringNext - string) / BLOCK;
      const rosinStep = (rosinNext - rosin) / BLOCK;
      const length = Math.min(BLOCK, left.length - i);
      for (let k = 0; k < length; k += 1) {
        const at = from + step * k;
        const whole = at | 0;
        const near = whole & (CYCLE - 1);
        const wave = cycle[near] + (cycle[near + 1] - cycle[near]) * (at - whole);
        const value = (string + stringStep * k) * wave + (rosin + rosinStep * k) * hair[hairAt];
        left[i + k] += value * onLeft;
        right[i + k] += value * onRight;
        hairAt += 1;
        if (hairAt === LAPS) hairAt = 0;
      }
      from = to;
      string = stringNext;
      rosin = rosinNext;
    }
  });
  throughBox(left, SECTION_BOX, SECTION_RATE);
  throughBox(right, SECTION_BOX, SECTION_RATE);
  finish([left, right], SECTION_RATE, 0, 0);
  return [left, right];
};

const sections = new WeakMap<InstrumentKit, ReturnType<typeof tablesFor>>();
/** The section and the pad play from the same tables. */
const sectionTables = (kit: InstrumentKit) => {
  let tables = sections.get(kit);
  if (!tables) sections.set(kit, (tables = tablesFor(kit, SECTION_EVERY, SECTION_RATE, sectionTable)));
  return tables;
};
const sectionSource = (kit: InstrumentKit, midi: number) => {
  const { source, rate } = sectionTables(kit).source(midi);
  source.loop = true;
  source.loopStart = HEAD / SECTION_RATE;
  source.loopEnd = (HEAD + LAPS) / SECTION_RATE;
  return { source, rate };
};

/** The section on a written note: it lasts what the note is worth. */
export const createStrings = (kit: InstrumentKit): Prepared => {
  const { context } = kit;
  const play: Prepared = (to, note) => {
    const start = kit.soon(note.at);
    const end = Math.max(start + 0.05, note.at + note.seconds);
    const release = releaseOf(note.seconds);
    const { source } = sectionSource(kit, note.midi);
    const tone = context.createBiquadFilter();
    const envelope = context.createGain();
    tone.type = 'lowpass';
    tone.Q.value = -2;
    tone.frequency.value = Math.min(8000, midiToHz(note.midi) * 2 + 900 + 6000 * forceOf(note) ** 1.5);
    envelope.gain.setValueAtTime(note.level * 1.05, start);
    // A long note is given a little more in the middle of the bow.
    if (note.seconds > 0.7) envelope.gain.setTargetAtTime(note.level * 1.3, start + 0.25, 0.4);
    envelope.gain.setTargetAtTime(0, end - release, release / 3.4);
    source.connect(tone).connect(envelope).connect(to);
    kit.run(source, start, end + 0.06, [tone, envelope]);
  };
  play.prepare = sectionTables(kit).prepare;
  return play;
};

export interface StringEnsemble {
  /**
   * The chord from now on, any number of voices. Whoever keeps his note keeps
   * his bow. 'bow': new notes are begun while the old ones still ring; 'glide':
   * the hands slide to them, as the pad of the first version did.
   */
  chord(at: number, midis: readonly number[], how?: 'bow' | 'glide'): void;
  open(at: number): void;
  /** At once for a written silence; `ringing` for the end of a song. */
  close(at: number, how: Closing): void;
  /** Far and dark at 0, near and open at 1: the light of the world. Cheap to call with every picture. */
  light(now: number, light: number): void;
  prepare(midis: readonly number[]): void;
  /** To be told when a pause has ended every source: the next chord is bowed anew. */
  hush(): void;
  dispose(): void;
}
/** The end of a source that has not been told when: no song is this long. */
const FOR_BARS = 3600;
/** The hands slide this far, in semitones; for more they lift the bow. */
const SLIDE = 5;
/** Its lowpass, in Hz: dark, lit, and the bend between them. */
export const SECTION_TONE = [650, 5250, 1.4] as const;

/**
 * The pad of the band. A voice is one source that goes round its table (five
 * players in it) and a volume; it is there only while its note is held.
 */
export const createStringEnsemble = (kit: InstrumentKit, to: AudioNode, level = 0.3, manner: Manner = {}): StringEnsemble => {
  const { context } = kit;
  const { opens = 0.06, closes = 0.02, tone: law = SECTION_TONE } = manner;
  const tone = context.createBiquadFilter();
  const loud = context.createGain();
  tone.type = 'lowpass';
  tone.Q.value = -2;
  tone.frequency.value = law[0];
  loud.gain.value = 0.62;
  tone.connect(loud).connect(to);

  interface Voice {
    midi: number;
    /** The note its table was begun for, and the speed that gave. */
    first: number;
    rate: number;
    source: AudioBufferSourceNode;
    volume: GainNode;
  }
  let voices: Voice[] = [];
  let notes: readonly number[] = [];
  let opened = false;
  let lit = -1;

  const begin = (midi: number, start: number, rise: number) => {
    const { source, rate } = sectionSource(kit, midi);
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.setTargetAtTime(level * 0.62, start, rise);
    source.connect(volume).connect(tone);
    kit.run(source, start, start + FOR_BARS, [volume]);
    voices.push({ midi, first: midi, rate, source, volume });
  };
  const lift = (voice: Voice, at: number, fall: number) => {
    voice.volume.gain.setTargetAtTime(0, at, fall);
    voice.source.stop(at + fall * 6);
  };
  const move = (start: number, slide: boolean) => {
    const wanted = [...new Set(notes)];
    const staying = voices.filter(({ midi }) => wanted.includes(midi));
    let leaving = voices.filter((voice) => !staying.includes(voice));
    const coming: number[] = [];
    for (const midi of wanted) {
      if (staying.some((voice) => voice.midi === midi)) continue;
      const near = slide
        ? leaving
            .filter((voice) => Math.abs(midi - voice.midi) <= SLIDE && Math.abs(midi - voice.first) <= SLIDE)
            .sort((a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi))[0]
        : undefined;
      if (!near) {
        coming.push(midi);
        continue;
      }
      near.midi = midi;
      near.source.playbackRate.setTargetAtTime(near.rate * 2 ** ((midi - near.first) / 12), start, 0.07);
      leaving = leaving.filter((voice) => voice !== near);
      staying.push(near);
    }
    // The old bows let go only when the new ones can be heard.
    for (const voice of leaving) lift(voice, start + 0.05, 0.11);
    voices = staying;
    for (const midi of coming) begin(midi, start, opens);
  };

  return {
    chord(at, midis, how = 'bow') {
      notes = midis;
      if (opened) move(kit.soon(at), how === 'glide');
    },
    open(at) {
      if (opened && voices.length) return;
      opened = true;
      move(kit.soon(at), false);
    },
    close(at, how) {
      opened = false;
      const start = kit.soon(at);
      for (const voice of voices) lift(voice, start, fadeOf(how, closes));
      voices = [];
    },
    light(now, light) {
      if (Math.abs(light - lit) < 0.01) return;
      lit = light;
      tone.frequency.setTargetAtTime(openingOf(law, light), now, 0.5);
      loud.gain.setTargetAtTime(0.62 + 0.38 * light, now, 0.6);
    },
    prepare: sectionTables(kit).prepare,
    hush() {
      voices = [];
    },
    dispose() {
      const now = context.currentTime;
      for (const { source } of voices) source.stop(now);
      voices = [];
      tone.disconnect();
      loud.disconnect();
    }
  };
};

// ------------------------------------------------------------------- the cello

const CELLO_BELOW = 7000;
/** The loudest moment of one turn of the string after the box, so that a level means the same on every note. */
export const celloPeak = (midi: number) => {
  const hz = midiToHz(midi);
  const partials = bowed(hz, CELLO_BELOW, 8.4);
  const spots = 512;
  const turnsOf = (withBox: boolean) => {
    const wave = new Float32Array(spots);
    partials.forEach((level, i) => {
      const { size, phase } = withBox ? boxAt(CELLO_BOX, hz * (i + 1)) : { size: 1, phase: 0 };
      for (let k = 0; k < spots; k += 1) wave[k] += level * size * Math.sin((2 * Math.PI * (i + 1) * k) / spots + phase);
    });
    return wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  };
  // The browser makes every wave as tall as 1 before the box hears it.
  return turnsOf(true) / turnsOf(false);
};

/** One cello, close. It bites, sings, and trembles only when it has time to. */
export const createCello = (kit: InstrumentKit): Instrument => {
  const { context } = kit;
  /** One wooden box for each place it is sent to: all its notes sound in it. */
  const boxes = new WeakMap<AudioNode, AudioNode>();
  const boxOf = (to: AudioNode) => {
    const known = boxes.get(to);
    if (known) return known;
    let next = to;
    for (const { type, hz, Q, gain = 0 } of [...CELLO_BOX].reverse()) {
      const filter = kit.keep(context.createBiquadFilter());
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = Q;
      filter.gain.value = gain;
      filter.connect(next);
      next = filter;
    }
    boxes.set(to, next);
    return next;
  };
  const peaks = new Map<number, number>();
  const evenly = (midi: number) => {
    let peak = peaks.get(midi);
    if (!peak) peaks.set(midi, (peak = celloPeak(midi)));
    return 1 / peak;
  };
  let bows = 0;

  return (to, note: Note) => {
    const { at, seconds, midi } = note;
    const start = kit.soon(at);
    const end = Math.max(start + 0.06, at + seconds);
    const release = releaseOf(seconds);
    const force = forceOf(note);
    const pitch = midiToHz(midi);
    const level = note.level * evenly(midi);
    const chance = seeded((bows += 1));

    const string = context.createOscillator();
    const tone = context.createBiquadFilter();
    const envelope = context.createGain();
    string.setPeriodicWave(kit.wave(bowed(pitch, CELLO_BELOW, 8.4)));
    // The finger is on the note a moment after the bow.
    string.frequency.setValueAtTime(pitch * 0.994, start);
    string.frequency.setTargetAtTime(pitch, start, 0.012);
    tone.type = 'lowpass';
    tone.Q.value = -2;
    const open = Math.min(8000, pitch * 3 + 900 + 3600 * force);
    tone.frequency.setValueAtTime(Math.min(9000, open * 1.8), start);
    tone.frequency.setTargetAtTime(open, start + 0.02, 0.06);
    envelope.gain.setValueAtTime(0, start);
    const { body } = note;
    const taken = start + Math.min(seconds * 0.4, body?.attack ?? 0.018);
    envelope.gain.linearRampToValueAtTime(level, taken);
    envelope.gain.setTargetAtTime(level * (body?.rest ?? 0.74), taken, body?.settle ?? 0.07);
    if (body) tone.frequency.setTargetAtTime(pitch * 3 + (open - pitch * 3) * body.rest, taken, body.settle);
    else if (seconds > 0.6) envelope.gain.setTargetAtTime(level * 0.95, start + 0.24, 0.3);
    envelope.gain.setTargetAtTime(0, end - release, release / 3.4);
    string.connect(tone).connect(envelope).connect(boxOf(to));

    // Rosin: a scratch when the bow takes hold, then hardly a breath.
    const hair = context.createBufferSource();
    const rosin = context.createBiquadFilter();
    const breath = context.createGain();
    hair.buffer = kit.noise;
    hair.loop = true;
    rosin.type = 'bandpass';
    rosin.frequency.value = 2100;
    rosin.Q.value = 0.6;
    breath.gain.setValueAtTime(0, start);
    breath.gain.linearRampToValueAtTime(0.4 + 0.3 * force, start + 0.006);
    breath.gain.setTargetAtTime(0.09, start + 0.012, 0.018);
    hair.connect(rosin).connect(breath).connect(envelope);
    kit.run(hair, start, end + 0.05, [rosin, breath]);

    const extra: AudioNode[] = [tone, envelope];
    const trembles = note.body?.trembles ?? 0.3;
    if (seconds > trembles + 0.25) {
      const hand = context.createOscillator();
      const depth = context.createGain();
      const speed = 5.4 + 0.35 * chance();
      const from = start + trembles;
      hand.frequency.setValueAtTime(speed * 0.92, from);
      hand.frequency.linearRampToValueAtTime(speed * 1.04, from + 1.1);
      depth.gain.setValueAtTime(0, from);
      depth.gain.linearRampToValueAtTime(pitch * (12.5 + 1.5 * chance()) * 5.78e-4, from + 0.45);
      hand.connect(depth).connect(string.frequency);
      kit.run(hand, from, end + 0.05, [depth]);
    }
    kit.run(string, start, end + 0.05, extra);
  };
};

// ------------------------------------------------------------- plucked strings

export const PIZZICATO_RATE = 22050;
export const PIZZICATO_EVERY = 4;
/** Seconds until the note itself has fallen 60 dB. */
export const pizzicatoFall = (midi: number) => Math.min(1.2, Math.max(0.4, 1.2 - (midi - 40) * 0.023));
export const pizzicatoTable = (midi: number, rate = PIZZICATO_RATE) => {
  const hz = midiToHz(midi);
  const fall = pizzicatoFall(midi);
  const table = new Float32Array(Math.round(fall * 1.02 * rate));
  const modes: Mode[] = [];
  for (let n = 1; n <= 40; n += 1) {
    const partial = n * hz * Math.sqrt(1 + 0.00012 * n * n);
    if (partial > 8000) break;
    const place = 0.25 + 0.75 * Math.abs(Math.sin(n * Math.PI * 0.21));
    const flesh = 1 / (1 + (partial / 2300) ** 2);
    modes.push({
      hz: partial,
      level: (place * flesh * boxAt(CELLO_BOX, partial, 44100).size) / n ** 0.9,
      // The higher the partial, the sooner the finger and the air have it.
      fall: fall / (1 + 0.65 * (n - 1) + (partial / 900) ** 1.6 * (n > 1 ? 1 : 0))
    });
  }
  addModes(table, rate, modes);
  let peak = 0;
  for (let i = 0; i < rate * 0.05; i += 1) peak = Math.max(peak, Math.abs(table[i]));
  addModes(table, rate, [
    { hz: 104, level: peak * 0.1, fall: 0.16 },
    { hz: 192, level: peak * 0.1, fall: 0.13 },
    { hz: 278, level: peak * 0.1, fall: 0.11 },
    { hz: 490, level: peak * 0.08, fall: 0.08 }
  ]);
  addPuff(table, rate, peak * 0.12, 0.012, 3200, midi + 11);
  return finish([table], rate, 0.0008, 0.12)[0];
};

export const HARP_RATE = 22050;
export const HARP_EVERY = 4;
export const harpFall = (midi: number) => Math.min(3, Math.max(0.9, 2.9 - (midi - 48) * 0.05));
export const harpTable = (midi: number, rate = HARP_RATE) => {
  const hz = midiToHz(midi);
  const fall = harpFall(midi);
  const table = new Float32Array(Math.round(Math.min(2.6, fall * 0.95) * rate));
  const modes: Mode[] = [];
  for (let n = 1; n <= 32; n += 1) {
    const partial = n * hz * Math.sqrt(1 + 0.00008 * n * n);
    if (partial > 9500) break;
    // Plucked near the middle: sweet, with the even partials held back.
    const place = 0.12 + 0.88 * Math.abs(Math.sin(n * Math.PI * 0.4));
    const finger = 1 / (1 + (partial / 3000) ** 2);
    const level = (place * finger) / n ** 1.15;
    const falls = fall / (1 + 0.55 * (n - 1) + (n > 1 ? (partial / 1150) ** 1.4 : 0));
    modes.push({ hz: partial, level: level * 0.86, fall: falls });
    // The string also swings sideways, where the board takes less from it.
    if (n <= 4) modes.push({ hz: partial * 1.0006, level: level * 0.2, fall: falls * 1.7 });
  }
  addModes(table, rate, modes);
  let peak = 0;
  for (let i = 0; i < rate * 0.05; i += 1) peak = Math.max(peak, Math.abs(table[i]));
  addModes(table, rate, [
    { hz: 128, level: peak * 0.07, fall: 0.24 },
    { hz: 206, level: peak * 0.08, fall: 0.2 },
    { hz: 410, level: peak * 0.05, fall: 0.12 },
    { hz: 740, level: peak * 0.03, fall: 0.07 }
  ]);
  addPuff(table, rate, peak * 0.07, 0.008, 4200, midi + 23);
  return finish([table], rate, 0.0006, 0.3)[0];
};

interface Plucked {
  every: number;
  rate: number;
  table(midi: number): Float32Array;
  /** Lowpass in Hz for a soft and for a hard finger, above twice the note. */
  soft: number;
  hard: number;
  /** A string pulled aside is tighter: cents it starts too high at full force. */
  sharp: number;
}
const plucked = (kit: InstrumentKit, { every, rate, table, soft, hard, sharp }: Plucked): Prepared => {
  const { context } = kit;
  const tables = tablesFor(kit, every, rate, (midi) => [table(midi)]);
  const play: Prepared = (to, note) => {
    const start = kit.soon(note.at);
    const force = forceOf(note);
    const { source, rate: speed, buffer } = tables.source(note.midi);
    const finger = context.createBiquadFilter();
    const envelope = context.createGain();
    finger.type = 'lowpass';
    finger.Q.value = -2;
    finger.frequency.value = Math.min(10000, midiToHz(note.midi) * 2 + soft + (hard - soft) * force ** 1.6);
    source.playbackRate.setValueAtTime(speed * 2 ** ((sharp * force) / 1200), start);
    source.playbackRate.setTargetAtTime(speed, start, 0.035);
    envelope.gain.setValueAtTime(note.level * 1.06, start);
    source.connect(finger).connect(envelope).connect(to);
    kit.run(source, start, damp(envelope.gain, start, note.seconds, buffer.duration / speed), [finger, envelope]);
  };
  play.prepare = tables.prepare;
  return play;
};

export const createPizzicato = (kit: InstrumentKit) =>
  plucked(kit, { every: PIZZICATO_EVERY, rate: PIZZICATO_RATE, table: pizzicatoTable, soft: 900, hard: 7000, sharp: 14 });
export const createHarp = (kit: InstrumentKit) =>
  plucked(kit, { every: HARP_EVERY, rate: HARP_RATE, table: harpTable, soft: 1300, hard: 8500, sharp: 5 });
