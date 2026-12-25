import type { ChapterId } from '../contracts';
import { midiToHz } from './arrangement';

/**
 * The instruments: a small toy band made of oscillators. Nothing here knows the
 * song; each voice is told when, how long and which note, in seconds of the
 * audio clock. The tune is written for phone speakers, which cannot say much
 * below 300 Hz: every low sound also carries partials they can.
 */
export type Part = 'lead' | 'memory' | 'heart' | 'tap' | 'bass' | 'pad' | 'figure' | 'bell' | 'cue';
/** 1 = as written. Only the proofs change it, to measure one voice alone. */
export type Mix = Partial<Record<Part, number>>;
export type Brush = 'shake' | 'knock' | 'swell';

export interface Voices {
  /** What the player takes: attack, the whole value, a short end. `accent` 0..1. */
  lead(at: number, seconds: number, midi: number, accent: number): void;
  /** What stays in the song. `share`: 1 under the player, more when it sings alone. */
  memory(at: number, seconds: number, midi: number, share: number): void;
  heart(at: number, level: number): void;
  tap(at: number): void;
  bass(at: number, seconds: number, midi: number): void;
  figure(at: number, midi: number): void;
  /** `far`: with the long echo. It repeats, so it is kept for moments without a tune. */
  bell(at: number, midi: number, level: number, seconds: number, far: boolean): void;
  /** A tone that slides: stumble and shield. */
  slide(at: number, from: number, to: number, seconds: number, level: number, dark?: boolean): void;
  readonly pad: {
    chord(at: number, midis: readonly number[]): void;
    open(at: number): void;
    /** At once for a written silence; `ringing` for the end of a song. */
    close(at: number, ringing: boolean): void;
    /** Brighter and a little louder as the world lights up, 0..1. */
    light(now: number, light: number): void;
  };
  echoEvery(now: number, seconds: number): void;
  /**
   * The band's soft percussion. 'shake' marks the small steps, 'knock' the
   * backbeat, 'swell' breathes in towards the beat it is given. `level` 0..1.
   */
  brush(at: number, kind: Brush, level: number): void;
  /** Each world has its own instruments; the closing song passes through all four. */
  palette(id: ChapterId): void;
  /** Ends whatever is still sounding, for a pause. */
  hush(at: number): void;
  dispose(): void;
}

/**
 * A note is let go a little before its value ends, and is gone when it ends.
 * The share is the same for every value, so a semicorchea really is a quarter
 * of a negra; long notes need no more than a breath.
 */
const releaseOf = (seconds: number) => Math.min(0.036, seconds * 0.12);
/** Seconds before a held note begins to sing. */
const VIBRATO_AFTER = 0.32;
const SILENCE = 0.0001;

export const createVoices = (
  context: BaseAudioContext,
  destination: AudioNode,
  mix: Mix = {},
  world: ChapterId = 'wounded-planet'
): Voices => {
  let band = world;
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number, to?: AudioNode) => {
    const node = keep(context.createGain());
    node.gain.value = value;
    if (to) node.connect(to);
    return node;
  };
  const lowpass = (frequency: number, to?: AudioNode) => {
    const node = keep(context.createBiquadFilter());
    node.type = 'lowpass';
    node.frequency.value = frequency;
    node.Q.value = 0.5;
    if (to) node.connect(to);
    return node;
  };
  /** An organ pipe: how strong each partial is, the first one being the note. */
  const pipe = (partials: readonly number[]) =>
    context.createPeriodicWave(new Float32Array(partials.length + 1), Float32Array.from([0, ...partials]));

  const parts = {} as Record<Part, GainNode>;
  for (const part of ['lead', 'memory', 'heart', 'tap', 'bass', 'pad', 'figure', 'bell', 'cue'] as const) {
    parts[part] = gain(mix[part] ?? 1, destination);
  }

  // A small room around whatever carries a tune: two short reflections. Too
  // short to be heard as another note, long enough not to sound like a buzzer.
  const roomIn = gain(0.1);
  const roomTone = lowpass(2400, destination);
  for (const seconds of [0.031, 0.047]) {
    const wall = keep(context.createDelay(0.1));
    wall.delayTime.value = seconds;
    const again = gain(0.25, wall);
    roomIn.connect(wall);
    wall.connect(roomTone);
    wall.connect(again);
  }
  parts.lead.connect(roomIn);
  parts.memory.connect(roomIn);
  parts.bell.connect(roomIn);

  // The long echo, three quarters of a beat, for bells in the open.
  const echoIn = gain(0.24);
  const echo = keep(context.createDelay(1.2));
  echo.delayTime.value = 0.4;
  const echoTone = lowpass(2100, parts.bell);
  const echoBack = gain(0.32, echo);
  echoIn.connect(echo);
  echo.connect(echoTone);
  echoTone.connect(echoBack);

  const reed = pipe([1, 0.52, 0.3, 0.14, 0.08, 0.04]);
  const hum = pipe([1, 0.4, 0.14, 0.05]);
  // A bass string is mostly overtones on a phone: from the fifth on it can say them.
  const string = pipe([1, 0.8, 0.65, 0.52, 0.42, 0.34, 0.26, 0.18, 0.1]);

  /** Everything sounding or about to, so that a pause can end it. */
  const playing = new Set<OscillatorNode>();
  const run = (oscillator: OscillatorNode, start: number, end: number, others: readonly AudioNode[]) => {
    playing.add(oscillator);
    oscillator.start(start);
    oscillator.stop(end);
    oscillator.onended = () => {
      playing.delete(oscillator);
      oscillator.disconnect();
      for (const node of others) node.disconnect();
    };
  };
  const soon = (at: number) => Math.max(context.currentTime + 0.002, at);

  interface Held {
    wave: PeriodicWave;
    level: number;
    attack: number;
    /** What is left of the first moment, and how fast it settles. */
    rest: number;
    settle: number;
    /** Lowpass, in multiples of the note: at the first moment and afterwards. */
    bright: readonly [number, number];
    vibrato: boolean;
  }
  /** A note that lasts exactly what is written: it settles, holds and ends. */
  const held = (to: AudioNode, at: number, seconds: number, midi: number, shape: Held) => {
    const pitch = midiToHz(midi);
    const start = soon(at);
    const end = Math.max(start + 0.06, at + seconds);
    const release = releaseOf(seconds);
    const oscillator = context.createOscillator();
    const tone = context.createBiquadFilter();
    const envelope = context.createGain();
    oscillator.setPeriodicWave(shape.wave);
    oscillator.frequency.setValueAtTime(pitch, start);
    tone.type = 'lowpass';
    tone.Q.value = 0.4;
    tone.frequency.setValueAtTime(Math.min(9000, pitch * shape.bright[0]), start);
    tone.frequency.setTargetAtTime(Math.min(6000, pitch * shape.bright[1]), start + shape.attack, shape.settle);
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.linearRampToValueAtTime(shape.level, start + shape.attack);
    envelope.gain.setTargetAtTime(shape.level * shape.rest, start + shape.attack, shape.settle);
    envelope.gain.setTargetAtTime(0, end - release, release / 3.4);
    oscillator.connect(tone).connect(envelope).connect(to);
    const extra: AudioNode[] = [tone, envelope];
    if (shape.vibrato && seconds > VIBRATO_AFTER * 2.5) {
      const wave = context.createOscillator();
      const depth = context.createGain();
      wave.frequency.value = 5;
      depth.gain.setValueAtTime(0, start + VIBRATO_AFTER);
      depth.gain.linearRampToValueAtTime(pitch * 0.0032, start + VIBRATO_AFTER + 0.5);
      wave.connect(depth).connect(oscillator.frequency);
      run(wave, start + VIBRATO_AFTER, end + 0.06, [depth]);
    }
    run(oscillator, start, end + 0.06, extra);
  };

  interface Struck {
    from: number;
    to?: number;
    glide?: number;
    seconds: number;
    level: number;
    type?: OscillatorType;
    attack?: number;
    dark?: number;
  }
  /** A sound that is struck and fades by itself. */
  const struck = (to: AudioNode, at: number, options: Struck) => {
    const { from, seconds, level, attack = 0.005 } = options;
    const start = soon(at);
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.setValueAtTime(from, start);
    if (options.to) oscillator.frequency.exponentialRampToValueAtTime(options.to, start + (options.glide ?? seconds));
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, start + seconds);
    const extra: AudioNode[] = [envelope];
    let head: AudioNode = oscillator;
    if (options.dark) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = options.dark;
      head = head.connect(filter);
      extra.push(filter);
    }
    head.connect(envelope).connect(to);
    run(oscillator, start, start + seconds + 0.02, extra);
  };

  let echoSeconds = 0;
  let padLight = -1;
  // The pad: three soft voices that glide between chords.
  const padLevel = gain(0.09, parts.pad);
  const padTone = lowpass(260, padLevel);
  const padGate = gain(0, padTone);
  const padVoices = [0, 1, 2].map((index) =>
    [-5, 6].map((cents) => {
      const oscillator = keep(context.createOscillator());
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.value = 110;
      oscillator.detune.value = cents;
      oscillator.connect(gain(index === 0 ? 0.3 : 0.27, padGate));
      oscillator.start();
      return oscillator;
    })
  );

  return {
    lead(at, seconds, midi, accent) {
      // Low notes get a little more, or a phone would swallow them.
      const level = 0.34 * accent * 2 ** ((67 - midi) / 48);
      held(parts.lead, at, seconds, midi, {
        wave: reed, level, attack: 0.006, rest: 0.6, settle: 0.08, bright: [9, 4.5], vibrato: true
      });
      // The little hammer of a toy piano: it says exactly when.
      struck(parts.lead, at, { from: midiToHz(midi + 24), seconds: 0.09, level: level * 0.16, attack: 0.002 });
    },
    memory(at, seconds, midi, share) {
      held(parts.memory, at, seconds, midi, {
        wave: hum, level: 0.075 * share, attack: 0.02, rest: 0.6, settle: 0.1, bright: [6, 4], vibrato: true
      });
    },
    heart(at, level) {
      struck(parts.heart, at, { from: 137, to: 47, glide: 0.09, seconds: 0.26, level: level * 0.4, attack: 0.004 });
      // Phone speakers have no low end; this is the part they can say.
      struck(parts.heart, at, {
        from: 460, to: 250, glide: 0.05, seconds: 0.1, level: level * 0.17, type: 'triangle', attack: 0.003
      });
    },
    tap(at) {
      struck(parts.tap, at, { from: 760, to: 590, glide: 0.03, seconds: 0.07, level: 0.085, type: 'triangle', attack: 0.002, dark: 1600 });
    },
    bass(at, seconds, midi) {
      held(parts.bass, at, seconds, midi, {
        wave: string, level: 0.16, attack: 0.012, rest: 0.45, settle: 0.32, bright: [18, 10], vibrato: false
      });
    },
    figure(at, midi) {
      struck(parts.figure, at, { from: midiToHz(midi), seconds: 0.26, level: 0.1, type: 'triangle' });
    },
    bell(at, midi, level, seconds, far) {
      const pitch = midiToHz(midi);
      struck(parts.bell, at, { from: pitch, seconds, level: level * 0.09 });
      struck(parts.bell, at, { from: pitch * 2.76, seconds: seconds * 0.35, level: level * 0.016 });
      if (far) struck(echoIn, at, { from: pitch, seconds: seconds * 0.5, level: level * 0.09 });
    },
    slide(at, from, to, seconds, level, dark = false) {
      struck(parts.cue, at, {
        from, to, glide: seconds * 0.6, seconds, level, type: dark ? 'triangle' : 'sine', dark: dark ? 700 : undefined
      });
    },
    pad: {
      chord(at, midis) {
        padVoices.forEach((pair, index) => {
          for (const { frequency } of pair) frequency.setTargetAtTime(midiToHz(midis[index]), soon(at), 0.05);
        });
      },
      open(at) {
        padGate.gain.setTargetAtTime(1, soon(at), 0.09);
      },
      close(at, ringing) {
        padGate.gain.setTargetAtTime(0, soon(at), ringing ? 0.55 : 0.02);
      },
      light(now, light) {
        // Called with every picture: the knobs are only touched when it changes.
        if (Math.abs(light - padLight) < 0.01) return;
        padLight = light;
        padTone.frequency.setTargetAtTime(700 + 2100 * light ** 1.3, now, 0.5);
        padLevel.gain.setTargetAtTime(0.09 + 0.05 * light, now, 0.6);
      }
    },
    echoEvery(now, seconds) {
      if (Math.abs(seconds - echoSeconds) < 0.005) return;
      echoSeconds = seconds;
      echo.delayTime.setTargetAtTime(Math.min(1.1, seconds), now, 0.4);
    },
    brush(at, kind, level) {
      // Placeholder until the band has its percussion: a dry tick, a low knock.
      if (kind === 'swell') return;
      const high = kind === 'shake';
      struck(parts.tap, at, {
        from: high ? 5200 : 310, to: high ? 4600 : 190, glide: 0.03, seconds: high ? 0.04 : 0.09,
        level: level * (high ? 0.02 : 0.07), type: 'triangle', attack: 0.002
      });
    },
    palette(id) {
      band = id;
    },
    hush(at) {
      for (const oscillator of playing) oscillator.stop(at);
    },
    dispose() {
      const now = context.currentTime;
      for (const oscillator of playing) oscillator.stop(now);
      for (const pair of padVoices) for (const oscillator of pair) oscillator.stop();
      for (const node of nodes) node.disconnect();
    }
  };
};
