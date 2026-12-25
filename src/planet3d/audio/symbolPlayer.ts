import type { SymbolId, SymbolPlayer } from '../contracts';
import { midiOf, symbols } from '../game/notation';
import { songs } from '../scores/songs';
import { accentAt, heartLevel } from './arrangement';
import { createVoices, type Voices } from './voices';

/**
 * The sounds of the symbols page: one bar of four beats over the heart, the
 * symbol again and again until the bar is full. The voice is the one that sings
 * in the run, so what is learnt here is recognised there.
 */
const BEAT = 60 / 88;
const STEPS = 16;
const STEP = BEAT / 4;
const G4 = midiOf(songs['wounded-planet'], 4);
/** Time for the sound engine to get ready, seconds. */
const HEAD_START = 0.06;
const LEVEL = 0.55;
/** A phone may take a moment to allow sound; after this the lights go on without it. */
const PATIENCE_MS = 400;

interface Heard {
  at: number;
  beats: number;
  head: number;
}

/** Every sound of the bar: when, how long, and which head of the symbol. */
export const soundsInBar = (symbol: SymbolId): Heard[] => {
  // A silence is only heard between two sounds: negra, silence, negra, silence.
  const written = symbol === 'r' ? symbols.q : symbols[symbol];
  const every = symbol === 'r' ? 2 : written.beats;
  const sounds: Heard[] = [];
  for (let from = 0; from + every <= 4; from += every) {
    written.heads.forEach(({ at, beats }, head) => sounds.push({ at: from + at, beats, head }));
  }
  return sounds;
};

/** Which head sounds during each quarter of a beat of the bar, or -1. */
export const headsInBar = (symbol: SymbolId): number[] => {
  const steps = new Array<number>(STEPS).fill(-1);
  for (const { at, beats, head } of soundsInBar(symbol)) steps.fill(head, at * 4, (at + beats) * 4);
  return steps;
};

/** `context` may be missing on a device without sound: the lights still count the bar. */
export const createSymbolPlayer = (context: BaseAudioContext | null, destination: AudioNode | null): SymbolPlayer => {
  let bar: { timer: number } | null = null;
  /** The band stays between one symbol and the next: only its first bar has to wait for it. */
  let band: { out: GainNode; voices: Voices } | null = null;
  const bandOf = () => {
    if (!context || !destination) return null;
    if (!band) {
      const out = context.createGain();
      out.connect(destination);
      band = { out, voices: createVoices(context, out) };
      // The echo falls on the small steps of this bar too, never between them.
      band.voices.tempo(context.currentTime, BEAT);
    }
    return band;
  };

  const stop = () => {
    if (!bar) return;
    clearTimeout(bar.timer);
    bar = null;
    if (!context || !band) return;
    band.out.gain.cancelScheduledValues(context.currentTime);
    band.out.gain.setTargetAtTime(0, context.currentTime, 0.02);
    band.voices.hush(context.currentTime + 0.12);
  };

  const sound = (symbol: SymbolId, start: number) => {
    const playing = bandOf();
    if (!playing || !context) return;
    const { out, voices } = playing;
    out.gain.cancelScheduledValues(context.currentTime);
    // What the bar before left in the room has gone when this one begins.
    out.gain.setTargetAtTime(0, context.currentTime, 0.01);
    out.gain.setValueAtTime(LEVEL, start - 0.004);
    for (let beat = 0; beat < 4; beat += 1) voices.heart(start + beat * BEAT, heartLevel(beat, 4) * 0.7);
    for (const { at, beats } of soundsInBar(symbol)) {
      voices.lead({ at: start + at * BEAT, seconds: beats * BEAT, midi: G4, accent: accentAt(at, beats) });
      if (symbol === 'r') voices.rest(start + (at + beats) * BEAT, BEAT);
    }
  };

  /**
   * Seconds since the bar began, by the clock of the sound. If that clock stands
   * still (no sound allowed, or none at all) the clock on the wall takes over.
   */
  const barClock = (start: number) => {
    const { outputLatency = 0 } = (context ?? {}) as Partial<AudioContext>;
    const began = context?.currentTime ?? 0;
    const pressed = performance.now();
    let deaf = context === null;
    return () => {
      const waited = performance.now() - pressed;
      deaf ||= context?.currentTime === began && waited > PATIENCE_MS;
      if (deaf || !context) return waited / 1000 - HEAD_START - (context ? PATIENCE_MS / 1000 : 0);
      return context.currentTime - start - outputLatency;
    };
  };

  return {
    play(symbol, onStep) {
      stop();
      // Its instruments are made at the first tap, before the bar gets its moment.
      bandOf();
      const start = (context?.currentTime ?? 0) + HEAD_START;
      const steps = headsInBar(symbol);
      const elapsed = barClock(start);
      sound(symbol, start);
      const mine = { timer: 0 };
      bar = mine;
      let next = 0;
      const tick = () => {
        // A slow phone may owe several steps: it gets them all, in order.
        const now = elapsed();
        while (bar === mine && next <= STEPS && now >= next * STEP - 0.002) {
          const step = next;
          next += 1;
          if (step === STEPS) stop();
          onStep(step, steps[step] ?? -1);
        }
        if (bar !== mine) return;
        // Asks for the exact moment of the next step, instead of looking all the time.
        mine.timer = setTimeout(tick, Math.min(100, Math.max(4, (next * STEP - now) * 1000))) as unknown as number;
      };
      tick();
    },
    stop,
    dispose() {
      stop();
      if (!band) return;
      const { out, voices } = band;
      band = null;
      voices.dispose();
      out.disconnect();
    }
  };
};
