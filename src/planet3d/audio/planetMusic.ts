import {
  chordAtBar,
  finaleLine,
  melodyNote,
  midiToHz,
  scoreAt,
  STEPS_PER_BEAT,
  type ScoreEvent
} from './score';

/**
 * Plays the score with oscillators on the app's one AudioContext. The picture
 * leads: the simulation says which beat it is, and everything is scheduled on
 * the audio clock a little ahead of it. If a phone hitches, the song waits for
 * the planet instead of drifting away from it.
 */
export interface MusicFrame {
  /** Simulated seconds, only used to steady the audio clock. */
  time: number;
  beats: number;
  tempo: number;
  light: number;
  /** After the finale: only heart, pad and a bell. */
  resting: boolean;
}

export interface PlanetMusic {
  /** Once per drawn frame while the scene is live. */
  frame(frame: MusicFrame): void;
  /** The next note of the tune, `delay` seconds from now. */
  pluck(index: number, delay: number, inARow: number): void;
  stumble(): void;
  shieldReady(): void;
  shielded(): void;
  finale(tempo: number): void;
  /** Silence within a tenth of a second; `frame` brings the sound back. */
  quiet(): void;
  dispose(): void;
}

const LOOKAHEAD = 0.14;
const MASTER_LEVEL = 0.5;

export const createPlanetMusic = (context: BaseAudioContext, destination: AudioNode): PlanetMusic => {
  const nodes: AudioNode[] = [];
  const keep = <T extends AudioNode>(node: T) => {
    nodes.push(node);
    return node;
  };
  const gain = (value: number) => {
    const node = keep(context.createGain());
    node.gain.value = value;
    return node;
  };

  const master = gain(0);
  const compressor = keep(context.createDynamicsCompressor());
  compressor.threshold.value = -16;
  compressor.knee.value = 14;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.006;
  compressor.release.value = 0.2;
  master.connect(compressor).connect(destination);

  // A short echo gives the plucks the size of the sky.
  const echoIn = gain(0.26);
  const echo = keep(context.createDelay(1.2));
  echo.delayTime.value = 0.4;
  const echoTone = keep(context.createBiquadFilter());
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2100;
  const echoBack = gain(0.34);
  echoIn.connect(echo).connect(echoTone).connect(master);
  echoTone.connect(echoBack).connect(echo);

  // The pad: three soft voices that glide between chords and open with light.
  const padFilter = keep(context.createBiquadFilter());
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 260;
  padFilter.Q.value = 0.6;
  const padLevel = gain(0);
  padFilter.connect(padLevel).connect(master);
  const padVoices = chordAtBar(0).pad.map((midi, index) => {
    const pair = [-5, 6].map((cents) => {
      const oscillator = keep(context.createOscillator());
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.value = midiToHz(midi);
      oscillator.detune.value = cents;
      const level = gain(index === 0 ? 0.5 : 0.17);
      oscillator.connect(level).connect(padFilter);
      oscillator.start();
      return oscillator;
    });
    return pair;
  });

  interface Tone {
    at: number;
    from: number;
    to?: number;
    glide?: number;
    seconds: number;
    level: number;
    type?: OscillatorType;
    attack?: number;
    highpass?: number;
    lowpass?: number;
    echo?: boolean;
  }
  const tone = (options: Tone) => {
    const at = Math.max(context.currentTime + 0.002, options.at);
    const end = at + options.seconds;
    const attack = options.attack ?? 0.006;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = options.type ?? 'sine';
    oscillator.frequency.setValueAtTime(options.from, at);
    if (options.to !== undefined) {
      oscillator.frequency.exponentialRampToValueAtTime(options.to, at + (options.glide ?? options.seconds));
    }
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.level), at + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    let head: AudioNode = oscillator;
    const extra: AudioNode[] = [];
    if (options.highpass || options.lowpass) {
      const filter = context.createBiquadFilter();
      filter.type = options.highpass ? 'highpass' : 'lowpass';
      filter.frequency.value = options.highpass ?? options.lowpass ?? 1000;
      head = head.connect(filter);
      extra.push(filter);
    }
    head.connect(envelope).connect(master);
    if (options.echo) envelope.connect(echoIn);
    oscillator.start(at);
    oscillator.stop(end + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
      for (const node of extra) node.disconnect();
    };
  };

  const bell = (at: number, midi: number, level: number, seconds: number) => {
    const pitch = midiToHz(midi);
    tone({ at, from: pitch, seconds, level: level * 0.09, echo: true });
    tone({ at, from: pitch * 2.76, seconds: seconds * 0.35, level: level * 0.018 });
  };

  const play = (event: ScoreEvent, at: number, beat: number) => {
    const pitch = midiToHz(event.midi);
    const seconds = event.beats * beat;
    switch (event.voice) {
      case 'heart':
        tone({ at, from: pitch * 2.1, to: pitch * 0.72, glide: 0.09, seconds: 0.26, level: event.level * 0.42, attack: 0.004 });
        // Phone speakers have no low end; this is the part they can say.
        tone({ at, from: pitch * 5, to: pitch * 2.6, glide: 0.05, seconds: 0.09, level: event.level * 0.09, type: 'triangle', attack: 0.003 });
        break;
      case 'bass':
        tone({ at, from: pitch, seconds, level: event.level * 0.2, type: 'triangle', attack: 0.014 });
        tone({ at, from: pitch * 2, seconds: seconds * 0.7, level: event.level * 0.07, type: 'square', lowpass: 420 });
        break;
      case 'tick':
        // Two far-apart squares through a high filter: a dry shaker.
        for (const from of [6300, 8210]) {
          tone({ at, from, seconds: 0.045, level: event.level * 0.035, type: 'square', highpass: 6200, attack: 0.002 });
        }
        break;
      case 'arp':
        tone({ at, from: pitch, seconds: 0.24, level: event.level * 0.055, type: 'triangle', echo: true });
        break;
      case 'clap':
        for (const offset of [0, 0.012, 0.026]) {
          tone({ at: at + offset, from: 1180 + offset * 9000, to: 620, seconds: 0.06, level: event.level * 0.05, type: 'square', highpass: 900, attack: 0.001 });
        }
        break;
      case 'bell':
        bell(at, event.midi, event.level, Math.max(1.2, seconds));
        break;
    }
  };

  let sounding = false;
  let nextStep = 0;
  let offset = 0;
  let steady = false;
  let bar = -1;

  return {
    frame({ time, beats, tempo, light, resting }) {
      const now = context.currentTime;
      const drift = now - time - offset;
      if (!steady || Math.abs(drift) > 0.09) offset = now - time;
      else offset += drift * 0.04;
      if (!sounding) {
        sounding = true;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(MASTER_LEVEL, now, steady ? 0.05 : 0.5);
        nextStep = Math.ceil(beats * STEPS_PER_BEAT);
      }
      steady = true;
      const beat = 60 / Math.max(30, tempo);
      const here = time + offset;
      echo.delayTime.setTargetAtTime(Math.min(1.1, beat * 0.75), now, 0.4);
      padFilter.frequency.setTargetAtTime(240 + 1900 * light ** 1.3, now, 0.5);
      padLevel.gain.setTargetAtTime(resting ? 0.13 : 0.1 + 0.06 * light, now, 0.6);

      const current = Math.floor(beats / 4);
      if (current !== bar) {
        bar = current;
        chordAtBar(bar).pad.forEach((midi, index) => {
          for (const oscillator of padVoices[index]) {
            oscillator.frequency.setTargetAtTime(midiToHz(midi), now, 0.09);
          }
        });
      }
      // Steps already gone by (a hitch) are skipped, never bunched up.
      nextStep = Math.max(nextStep, Math.floor((beats - 0.06 / beat) * STEPS_PER_BEAT));
      for (;;) {
        const at = here + (nextStep / STEPS_PER_BEAT - beats) * beat;
        if (at > now + LOOKAHEAD) break;
        for (const event of scoreAt(nextStep, light, resting)) play(event, at, beat);
        nextStep += 1;
      }
    },
    pluck(index, delay, inARow) {
      const at = context.currentTime + Math.max(0, delay);
      const pitch = midiToHz(melodyNote(index));
      tone({ at, from: pitch, seconds: 0.62, level: 0.3, type: 'triangle', echo: true, attack: 0.004 });
      tone({ at, from: pitch * 2, seconds: 0.3, level: 0.085, echo: true, attack: 0.003 });
      tone({ at, from: pitch * 5.4, seconds: 0.05, level: 0.03, attack: 0.001 });
      // A long unbroken line gains a soft voice above it.
      if (inARow >= 12) tone({ at, from: pitch * 1.5, seconds: 0.4, level: 0.045, echo: true });
    },
    stumble() {
      const at = context.currentTime;
      tone({ at, from: 196, to: 82, glide: 0.2, seconds: 0.34, level: 0.3, type: 'triangle', lowpass: 700 });
      tone({ at: at + 0.07, from: 98, to: 58, glide: 0.2, seconds: 0.3, level: 0.2 });
    },
    shieldReady() {
      const at = context.currentTime;
      [72, 79, 84].forEach((midi, index) => bell(at + index * 0.085, midi, 1.5, 0.7));
    },
    shielded() {
      const at = context.currentTime;
      tone({ at, from: 520, to: 1046, glide: 0.12, seconds: 0.42, level: 0.16, echo: true });
      tone({ at: at + 0.06, from: 784, to: 1568, glide: 0.12, seconds: 0.4, level: 0.09, echo: true });
    },
    finale(tempo) {
      const beat = 60 / tempo;
      const at = context.currentTime + 0.05;
      for (const [offsetBeats, midi] of finaleLine) {
        const start = at + offsetBeats * beat;
        bell(start, midi, 2.2, 1.8);
        tone({ at: start, from: midiToHz(midi - 12), seconds: 0.9, level: 0.11, type: 'triangle', echo: true });
      }
      [36, 48, 55, 64].forEach((midi) =>
        tone({ at: at + 6 * beat, from: midiToHz(midi), seconds: 3.6, level: 0.09, type: 'triangle', attack: 0.12 })
      );
    },
    quiet() {
      if (!sounding) return;
      sounding = false;
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.03);
    },
    dispose() {
      for (const pair of padVoices) for (const oscillator of pair) oscillator.stop();
      for (const node of nodes) node.disconnect();
    }
  };
};
