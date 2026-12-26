/**
 * What every instrument of the band is given, and what it is asked for.
 *
 * An instrument is a function: told when, how long, which note and how loud, it
 * builds its sound out of the browser's own audio nodes and sends it to the
 * place it is handed. It knows nothing about the song, the world or the mix:
 * where it sits, how loud it is and how much room it gets is decided by whoever
 * plays it (`voices.ts`).
 *
 * No recordings: every sound is made here, from waves, filters, noise and
 * tables computed when a world loads.
 */
export interface Note {
  /** Seconds on the audio clock. */
  at: number;
  /** The written value in seconds. A held instrument lasts exactly this; a struck one is damped at its end. */
  seconds: number;
  midi: number;
  /** Peak, before the mix. About 0.3 is a full voice. */
  level: number;
  /** 0..1: how much the note leans. Louder notes are also brighter. */
  accent?: number;
  /** 0..1: how hard it is played, whatever its level. Without it, `level` and `accent` say it. */
  force?: number;
  /** For a held instrument: how its body withdraws after the first moment. */
  body?: Body;
  /** For a wind or an organ: another breath than its own, or none. */
  air?: Air | false;
}

/**
 * A held note as a gesture: it speaks, its body falls back to a low plateau, and
 * the plateau lasts to the written end. The colour darkens with the body.
 */
export interface Body {
  /** What is left on the plateau, as a share of the first moment. */
  rest: number;
  /** Seconds of the fall towards it (a time constant). */
  settle: number;
  /** How much a long note grows in its middle, 0 being not at all. */
  swell?: number;
  /** Seconds until the note is all there. */
  attack?: number;
  /** Seconds before a long note begins to tremble. Infinity: it never does. */
  trembles?: number;
  /** A lowpass this many times the note, at its first moment and once it has settled. */
  bright?: readonly [first: number, settled: number];
}
/** Air that a held note is given instead of its own, in seconds and shares. */
export interface Air {
  hertz: number;
  q: number;
  /** Loudest moment, as a share of the level of the note. */
  peak: number;
  rises: number;
  settles: number;
  stays: number;
  goes: number;
}

/** How something that holds chords comes, goes and opens. What is missing is as its maker left it. */
export interface Manner {
  /** Time constants, in seconds: of its entry, and of its end in a written silence. */
  opens?: number;
  closes?: number;
  /** Its lowpass in Hz in the dark and in full light, and how the light bends between them (1: straight). */
  tone?: readonly [dark: number, lit: number, bend: number];
  /** Where each voice sits, from the lowest, -1 left to 1 right. Strings have seats of their own. */
  seats?: readonly number[];
}
export const openingOf = ([dark, lit, bend]: NonNullable<Manner['tone']>, light: number) =>
  dark + (lit - dark) * Math.min(1, Math.max(0, light)) ** bend;

export type Instrument = (to: AudioNode, note: Note) => void;
/**
 * A struck or plucked instrument may play from tables it computes itself.
 * `prepare` computes them ahead for the notes of a song, so that the first
 * note of a world never waits; a note that was not prepared is computed when
 * it is first asked for.
 */
export type Prepared = Instrument & { prepare?(midis: readonly number[]): void };

export interface InstrumentKit {
  readonly context: BaseAudioContext;
  /** Two seconds of white noise, shared: breath, bow, hammer, brushes. */
  readonly noise: AudioBuffer;
  /** Never earlier than now: a note asked for late still sounds whole. */
  soon(at: number): number;
  /**
   * Starts a source, stops it at `end` and takes the listed nodes apart when it
   * is over. Whatever is started here can be ended by a pause.
   */
  run(source: AudioScheduledSourceNode, start: number, end: number, others?: readonly AudioNode[]): void;
  /** A node that stays as long as the band does, and is taken apart with it. */
  keep<T extends AudioNode>(node: T): T;
  /** A wave from the strength of each partial, the first being the note itself. */
  wave(partials: readonly number[]): PeriodicWave;
  /** A wave too slow to be heard, for whatever leans, breathes or drifts. Everybody hangs on the same one. */
  tide(hertz: number): AudioNode;
  /** Ends whatever is still sounding. */
  hush(at: number): void;
  dispose(): void;
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Seconds: less than this and a note is only a click. */
const SHORTEST = 0.06;
const HEARD = 0.09;
/**
 * Where a note that begins at `start` ends: at its written end. One that was
 * touched late, when little of it is left, still sounds long enough to be heard
 * as a note, but never longer than it is worth.
 */
export const endOf = (start: number, { at, seconds }: Pick<Note, 'at' | 'seconds'>) =>
  Math.max(at + seconds, start + Math.max(SHORTEST, Math.min(seconds, HEARD)));

/**
 * A volume that is shut until it is told how loud to be. One that is born open
 * may let the first sample of its source through before it hears that: a click.
 */
export const shut = (context: BaseAudioContext): GainNode => {
  const volume = context.createGain();
  volume.gain.value = 0;
  return volume;
};

/**
 * How a chord ends. `cut`: a written silence, and it will be back. `rings`: the
 * song is over. `leaves`: another band takes it over. `stops`: with the last note, at once.
 */
export type Closing = 'cut' | 'rings' | 'leaves' | 'stops';
/** Time constant of the way out, in seconds; `closes` is what the palette says of a silence. */
export const fadeOf = (how: Closing, closes: number) => (how === 'rings' ? 0.55 : how === 'leaves' ? 0.13 : closes);

const BRIGHTEST = [9000, 6000] as const;
/** The lid of a note with a `bright` body: a filter in front of `to`, or `to` itself. Hand it to `run` with the last source. */
export const underLid = (kit: InstrumentKit, to: AudioNode, { midi, body }: Note, start: number): AudioNode => {
  if (!body?.bright) return to;
  const [first, settled] = body.bright.map((times, moment) => Math.min(BRIGHTEST[moment], midiToHz(midi) * times));
  const lid = kit.context.createBiquadFilter();
  lid.type = 'lowpass';
  lid.Q.value = 0.4;
  lid.frequency.setValueAtTime(first, start);
  lid.frequency.setTargetAtTime(settled, start + (body.attack ?? 0), body.settle);
  lid.connect(to);
  return lid;
};
/** Air that begins with the note and is gone with it, from the one noise everybody shares. `speed`: another one is another breath. */
export const breathe = (kit: InstrumentKit, to: AudioNode, air: Air, level: number, start: number, end: number, speed = 1) => {
  const { context } = kit;
  const seconds = end - start;
  const source = context.createBufferSource();
  const band = context.createBiquadFilter();
  const volume = shut(context);
  source.buffer = kit.noise;
  source.loop = true;
  source.playbackRate.value = speed;
  band.type = 'bandpass';
  band.frequency.value = air.hertz;
  band.Q.value = air.q;
  const top = level * air.peak;
  const up = Math.min(air.rises, seconds * 0.25);
  const goes = Math.min(air.goes, seconds * 0.2);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(top, start + up);
  const stays = top * Math.max(1e-3, air.stays);
  volume.gain.exponentialRampToValueAtTime(stays, start + Math.max(up * 1.5, Math.min(air.settles, seconds * 0.6)));
  volume.gain.setValueAtTime(stays, end - goes);
  volume.gain.linearRampToValueAtTime(0, end);
  source.connect(band).connect(volume).connect(to);
  kit.run(source, start, end, [band, volume]);
};

export const createInstrumentKit = (context: BaseAudioContext): InstrumentKit => {
  const playing = new Set<AudioScheduledSourceNode>();
  const waves = new Map<string, PeriodicWave>();
  const standing: AudioNode[] = [];
  const tides = new Map<number, OscillatorNode>();
  const noise = context.createBuffer(1, Math.round(context.sampleRate * 2), context.sampleRate);
  const samples = noise.getChannelData(0);
  // The same noise every time, so that two renders of a song are the same song.
  let seed = 0x2f6e2b1;
  for (let index = 0; index < samples.length; index += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    samples[index] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }

  return {
    context,
    noise,
    soon: (at) => Math.max(context.currentTime + 0.002, at),
    run(source, start, end, others = []) {
      playing.add(source);
      source.start(start);
      source.stop(end);
      source.onended = () => {
        playing.delete(source);
        source.disconnect();
        for (const node of others) node.disconnect();
      };
    },
    keep(node) {
      standing.push(node);
      return node;
    },
    wave(partials) {
      const key = partials.join(',');
      let wave = waves.get(key);
      if (!wave) {
        wave = context.createPeriodicWave(new Float32Array(partials.length + 1), Float32Array.from([0, ...partials]));
        waves.set(key, wave);
      }
      return wave;
    },
    tide(hertz) {
      let tide = tides.get(hertz);
      if (!tide) {
        tides.set(hertz, (tide = context.createOscillator()));
        tide.frequency.value = hertz;
        tide.start();
      }
      return tide;
    },
    hush(at) {
      for (const source of playing) source.stop(at);
    },
    dispose() {
      const now = context.currentTime;
      for (const source of playing) source.stop(now);
      playing.clear();
      waves.clear();
      for (const tide of tides.values()) {
        tide.stop();
        tide.disconnect();
      }
      tides.clear();
      for (const node of standing.splice(0)) node.disconnect();
    }
  };
};
