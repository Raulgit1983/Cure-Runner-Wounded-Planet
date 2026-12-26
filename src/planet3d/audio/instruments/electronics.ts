import { fadeOf, midiToHz, openingOf, type Closing, type Instrument, type InstrumentKit, type Manner } from './kit';
import { finish, onePole, seeded, toBuffer } from './seeded';

/**
 * The machines that sit among the wood and the strings: a pad that opens with
 * the light, a tone under the bass, dust, and air. They are texture and never a
 * rhythm of their own; most of them should be missed rather than noticed.
 *
 * Pad, dust and air sound for as long as a world lasts, so they are not in the
 * kit's list of things a pause ends: a pause closes the volume of the whole
 * song, and they are still there when it opens again.
 */
export interface Bed {
  /** How present it is, moving there over about `seconds`. Near its peak, as with any note; 0 stops its work. */
  level(at: number, level: number, seconds?: number): void;
  /** Computes its table now, instead of when it is first heard. */
  prepare?(): void;
  dispose(): void;
}
export interface Pad extends Bed {
  /** Three or four pitches; each voice glides to its next one. */
  chord(at: number, midis: readonly number[]): void;
  open(at: number): void;
  close(at: number, how: Closing): void;
  /** 0 a warm dark hum, 1 wide open. Cheap to call with every picture. */
  brightness(at: number, light: number): void;
}
export interface Air extends Bed {
  /** The note the wind sings, with its fifth above. */
  tune(at: number, midi: number): void;
}

/** Nodes that live as long as the bed does. */
const workshop = (context: BaseAudioContext) => {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => {
    nodes.push(node);
    return node;
  };
  return {
    keep,
    gain(value: number, to?: AudioNode) {
      const node = keep(context.createGain());
      node.gain.value = value;
      if (to) node.connect(to);
      return node;
    },
    filter(type: BiquadFilterType, hertz: number, q: number, to?: AudioNode) {
      const node = keep(context.createBiquadFilter());
      node.type = type;
      node.frequency.value = hertz;
      node.Q.value = q;
      if (to) node.connect(to);
      return node;
    },
    dispose() {
      for (const node of nodes) node.disconnect();
    }
  };
};

/** Where the lowpass of the pad stands in the dark and in full light, in Hz. */
export const PAD_TONE = [340, 2340, 1.3] as const;
const PAD_VOICES = 4;
/** The end of a source that has not been told when: no song is this long. */
const FOR_SONGS = 3600;
/** Makes a chord of three voices, half open, peak near the level it is asked for. */
const PAD_SCALE = 1.05;

/** Hz of everything here that leans and breathes. Nobody can tell one slow wave from another. */
const TIDES = [0.13, 0.071] as const;

export const createPad = (kit: InstrumentKit, to: AudioNode, loudness = 0.1, manner: Manner = {}): Pad => {
  const { opens = 0.12, closes = 0.02, tone = PAD_TONE, seats } = manner;
  const { context } = kit;
  const shop = workshop(context);
  const volume = shop.gain(loudness * PAD_SCALE, to);
  // Two gentle filters in a row: the edge of the saw goes and the wood stays.
  const near = shop.filter('lowpass', tone[0], 0.7, volume);
  const far = shop.filter('lowpass', tone[0] * 2.6, 0.5, near);
  const gate = shop.gain(0, far);

  const sources = new Set<OscillatorNode>();
  const oscillator = (type: OscillatorType, hertz: number, at?: number, over?: () => void) => {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = hertz;
    node.start(at);
    node.onended = () => {
      sources.delete(node);
      node.disconnect();
      over?.();
    };
    sources.add(node);
    return node;
  };
  // Old machines drift: the pairs lean apart and back, and the light in them breathes.
  const [drift, tide] = TIDES.map(kit.tide);
  const lean = [-1.7, 2.2].map((cents) => {
    const node = shop.gain(cents);
    drift.connect(node);
    return node;
  });
  const breath = shop.gain(160);
  tide.connect(breath);
  breath.connect(near.detune);
  breath.connect(far.detune);
  const letGo = () => {
    for (const node of lean) drift.disconnect(node);
    tide.disconnect(breath);
  };

  const sides = seats && shop.keep(context.createChannelMerger(2));
  sides?.connect(gate);
  const voices = Array.from({ length: PAD_VOICES }, (_, index) => {
    const share = shop.gain(index < 3 ? 1 : 0, sides ? undefined : gate);
    if (sides) {
      const turn = (((seats[index] ?? 0) + 1) * Math.PI) / 4;
      [Math.cos(turn), Math.sin(turn)].forEach((side, ear) => {
        const seat = shop.gain(side * Math.SQRT2);
        share.connect(seat);
        seat.connect(sides, 0, ear);
      });
    }
    const halves = [0, 1].map(() => shop.gain(index === 0 ? 0.34 : 0.17, share));
    const pair: OscillatorNode[] = [];
    // `until`: when it is switched off.
    return { share, halves, pair, until: Number.POSITIVE_INFINITY };
  });
  const wake = (index: number, midi: number, start: number) => {
    const { halves, pair } = voices[index];
    pair.length = 0;
    voices[index].until = Number.POSITIVE_INFINITY;
    [-5, 6].forEach((cents, side) => {
      const voice = oscillator(index === 0 ? 'triangle' : 'sawtooth', midiToHz(midi), start, () => lean[side].disconnect(voice.detune));
      voice.detune.value = cents + (index - 1.5) * 0.8;
      lean[side].connect(voice.detune);
      voice.connect(halves[side]);
      pair.push(voice);
    });
  };

  let light = -1;
  let notes: readonly number[] = [];
  const sound = (start: number) =>
    voices.forEach((voice, index) => {
      const { share, pair, until } = voice;
      share.gain.setTargetAtTime(index < notes.length ? 1 : 0, start, 0.08);
      // Most chords have three notes: nobody turns the fourth until he is needed.
      if (index >= notes.length) return;
      // A first note is simply there; only later ones are glided to.
      if (!pair.length || start > until - 0.05) return wake(index, notes[index], start);
      for (const one of pair) {
        one.frequency.setTargetAtTime(midiToHz(notes[index]), start, 0.06);
        if (until < Number.POSITIVE_INFINITY) one.stop(start + FOR_SONGS);
      }
      voice.until = Number.POSITIVE_INFINITY;
    });
  return {
    chord(at, midis) {
      notes = midis;
      sound(kit.soon(at));
    },
    open(at) {
      const start = kit.soon(at);
      sound(start);
      gate.gain.setTargetAtTime(1, start, opens);
    },
    close(at, how) {
      const start = kit.soon(at);
      const fade = fadeOf(how, closes);
      gate.gain.setTargetAtTime(0, start, fade);
      if (how === 'cut') return;
      // Nobody will need it: the machine is switched off when it cannot be heard.
      for (const voice of voices) {
        voice.until = start + fade * (how === 'rings' ? 8 : 6);
        for (const one of voice.pair) one.stop(voice.until);
      }
    },
    brightness(at, next) {
      if (Math.abs(next - light) < 0.01) return;
      light = next;
      near.frequency.setTargetAtTime(openingOf(tone, light), at, 0.5);
      far.frequency.setTargetAtTime(openingOf(tone, light) * 2.6, at, 0.5);
    },
    level(at, level, seconds = 0.6) {
      volume.gain.setTargetAtTime(level * PAD_SCALE, at, seconds / 3);
    },
    dispose() {
      for (const source of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      sources.clear();
      letGo();
      shop.dispose();
    }
  };
};

/** How strong the partials of the sub are: a round tone with a small wooden box around 430 Hz, which a phone can say. */
export const subPartials = (hertz: number) =>
  Array.from({ length: 16 }, (_, index) => {
    const partial = index + 1;
    const box = Math.log2((hertz * partial) / 430) / 0.55;
    return Number((partial ** -1.7 + 0.2 * Math.exp(-box * box)).toFixed(4));
  });

/** A tone under the bass. Three nodes; it lasts exactly what it is given. */
export const createSub = (kit: InstrumentKit): Instrument => (to, { at, seconds, midi, level, body }) => {
  const { context } = kit;
  const start = kit.soon(at);
  const end = Math.max(start + 0.05, at + seconds);
  const release = Math.min(0.045, seconds * 0.12);
  const hertz = midiToHz(midi);
  const oscillator = context.createOscillator();
  const tone = context.createBiquadFilter();
  const envelope = context.createGain();
  oscillator.setPeriodicWave(kit.wave(subPartials(hertz)));
  oscillator.frequency.setValueAtTime(hertz, start);
  tone.type = 'lowpass';
  tone.Q.value = 0.3;
  tone.frequency.setValueAtTime(1500, start);
  tone.frequency.setTargetAtTime(760, start + 0.03, 0.12);
  envelope.gain.setValueAtTime(0, start);
  const there = start + Math.min(seconds * 0.4, body?.attack ?? 0.016);
  envelope.gain.linearRampToValueAtTime(level, there);
  envelope.gain.setTargetAtTime(level * (body?.rest ?? 0.72), there, body?.settle ?? 0.25);
  envelope.gain.setTargetAtTime(0, end - release, release / 6);
  oscillator.connect(tone).connect(envelope).connect(to);
  kit.run(oscillator, start, end + 0.02, [tone, envelope]);
};

/** Tables of dust and air hold no high sounds that would need more than this. */
export const BED_RATE = 22050;
const BED_SECONDS = 6;
/** Single grains, on average this many in a second, never at a steady distance. */
export const DUST_EACH_SECOND = 5;

/** Specks: dry leaves, a needle on an old record, sand on wood. It can go round for ever. */
export const dustTable = (rate: number, seconds: number) => {
  const next = seeded(0x1f35);
  const chance = () => (next() + 1) / 2;
  const table = new Float32Array(Math.round(rate * seconds));
  let at = 0;
  for (;;) {
    at += -Math.log(1 - chance() * 0.999) / DUST_EACH_SECOND;
    if (at >= seconds) break;
    const hertz = 900 * 2 ** (chance() * 2.2);
    const decay = 0.0008 + 0.0042 * chance() ** 2;
    // Most are far away; a few are near.
    const size = 0.12 + 0.88 * chance() ** 3;
    const from = Math.round(at * rate);
    const length = Math.round(rate * (0.0015 + decay * 8));
    for (let i = 0; i < length; i += 1) {
      const t = i / rate;
      const grain = Math.sin(2 * Math.PI * hertz * t) + 0.5 * next();
      table[(from + i) % table.length] += size * grain * (1 - Math.exp(-t / 0.0007)) * Math.exp(-t / decay);
    }
  }
  return finish(table, 0, 0);
};

/** Plain air for the filters of the drone, long enough that nobody hears it go round. */
export const airTable = (rate: number, seconds: number) => {
  const next = seeded(0x77b1);
  const soft = onePole(1800, rate);
  let state = 0;
  const table = new Float32Array(Math.round(rate * seconds));
  for (let i = 0; i < table.length; i += 1) {
    state += (next() - state) * soft;
    table[i] = state;
  }
  return finish(table, 0, 0);
};

/**
 * Tables that go round and round while a bed is heard. Two of them at different
 * speeds never meet in the same place, so no pattern can be learned.
 */
const rounds = (kit: InstrumentKit, table: () => AudioBuffer, speeds: readonly number[], to: readonly AudioNode[], volume: GainNode, scale: number) => {
  let playing: AudioBufferSourceNode[] = [];
  const stop = (at: number) => {
    for (const source of playing) source.stop(at);
    playing = [];
  };
  return {
    level(at: number, level: number, seconds = 1.5) {
      const start = kit.soon(at);
      volume.gain.setTargetAtTime(level * scale, start, seconds / 3);
      if (level <= 0) return stop(start + seconds * 2);
      if (playing.length) return;
      playing = speeds.map((speed, index) => {
        const source = kit.context.createBufferSource();
        source.buffer = table();
        source.loop = true;
        source.playbackRate.value = speed;
        source.connect(to[index]);
        source.onended = () => source.disconnect();
        source.start(start);
        return source;
      });
    },
    stop
  };
};

/** Tables that are computed only when a world wants them. */
const beds = new WeakMap<InstrumentKit, Map<string, AudioBuffer>>();
/** One table for a whole band, however many worlds use it. */
const once = (kit: InstrumentKit, name: string, make: () => Float32Array) => () => {
  const made = beds.get(kit) ?? new Map<string, AudioBuffer>();
  beds.set(kit, made);
  let table = made.get(name);
  if (!table) made.set(name, (table = toBuffer(kit.context, [make()], BED_RATE)));
  return table;
};

/** A bed of dust. Meant for a level of about 0.01 to 0.03. */
export const createDust = (kit: InstrumentKit, to: AudioNode): Bed => {
  const shop = workshop(kit.context);
  const volume = shop.gain(0, to);
  const tone = shop.filter('lowpass', 5200, 0.4, volume);
  const far = shop.gain(0.6, tone);
  const table = once(kit, 'dust', () => dustTable(BED_RATE, BED_SECONDS));
  const bed = rounds(kit, table, [1, 0.79], [tone, far], volume, 1);
  return {
    level: bed.level,
    prepare: table,
    dispose() {
      bed.stop(kit.context.currentTime);
      shop.dispose();
    }
  };
};

interface Weather {
  /** How narrow the wind is: high sings, low is only air. */
  sings: readonly [number, number];
  /** How far each of its voices comes and goes, 0..1. */
  waves: number;
  /** A wide band of plain air over it: where, and how much. */
  sky: readonly [hertz: number, share: number];
  scale: number;
}
export const WEATHERS: Readonly<Record<'forest' | 'shore', Weather>> = {
  /** Wind in trunks: a narrow voice that leans up and down. */
  forest: { sings: [16, 21], waves: 0.45, sky: [900, 0.12], scale: 5.5 },
  /** Water that comes and goes in the dark, hardly a pitch in it. */
  shore: { sings: [5, 7], waves: 0.75, sky: [640, 0.3], scale: 2.8 }
};

/** Air that sings a note very quietly. Meant for a level of about 0.02 to 0.05. */
export const createAir = (kit: InstrumentKit, to: AudioNode, kind: keyof typeof WEATHERS): Air => {
  const { context } = kit;
  const weather = WEATHERS[kind];
  const shop = workshop(context);
  const volume = shop.gain(0, to);
  const inputs = [shop.gain(1), shop.gain(1)];
  const untied: Array<() => void> = [];
  const voices = inputs.map((input, index) => {
    // The fifth stays behind the note.
    const wave = shop.gain(1 - weather.waves * 0.5, index ? shop.gain(0.6, volume) : volume);
    const pipe = shop.filter('bandpass', 220, weather.sings[index], wave);
    input.connect(pipe);
    input.connect(shop.filter('bandpass', weather.sky[0] * (1 + 0.5 * index), 0.8, shop.gain(weather.sky[1], wave)));
    const tide = kit.tide(TIDES[index]);
    const [grows, leans] = [shop.gain(weather.waves * 0.5), shop.gain(22)];
    tide.connect(grows).connect(wave.gain);
    // It leans up as it grows, as wind does.
    tide.connect(leans).connect(pipe.detune);
    untied.push(() => {
      tide.disconnect(grows);
      tide.disconnect(leans);
    });
    return pipe;
  });
  const table = once(kit, 'air', () => airTable(BED_RATE, BED_SECONDS));
  const bed = rounds(kit, table, [1, 0.83], inputs, volume, weather.scale);
  return {
    level: bed.level,
    prepare: table,
    tune(at, midi) {
      voices.forEach((pipe, index) => pipe.frequency.setTargetAtTime(midiToHz(midi + 7 * index), kit.soon(at), 0.8));
    },
    dispose() {
      bed.stop(context.currentTime);
      for (const untie of untied) untie();
      shop.dispose();
    }
  };
};
