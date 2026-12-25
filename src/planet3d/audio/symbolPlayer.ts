import type { CreateSymbolPlayer, SymbolId } from '../contracts';
import { symbols } from '../game/notation';
import { midiToHz } from './arrangement';

/**
 * The sounds of the symbols page: one bar of four beats over a soft heart, the
 * symbol again and again until the bar is full. First version by the
 * integrator; the music builder owns it from here.
 */
const BEAT = 60 / 88;
const STEPS = 16;
const G4 = midiToHz(67);

/** Which head starts on, or still sounds at, each quarter of a beat of the bar. */
export const headsInBar = (symbol: SymbolId): number[] => {
  const steps = new Array<number>(STEPS).fill(-1);
  const { beats, heads } = symbols[symbol];
  // A rest is only heard between two sounds: negra, silence, negra, silence.
  const written = symbol === 'r' ? [{ at: 0, beats: 1 }] : heads;
  const every = symbol === 'r' ? 2 : beats;
  for (let from = 0; from + every <= 4; from += every) {
    written.forEach((head, index) => steps.fill(index, (from + head.at) * 4, (from + head.at + head.beats) * 4));
  }
  return steps;
};

export const createSymbolPlayer: CreateSymbolPlayer = (context, destination) => {
  let bar: { out: GainNode; timer: number } | null = null;

  const stop = () => {
    if (!bar) return;
    window.clearInterval(bar.timer);
    const { out } = bar;
    bar = null;
    out.gain.setTargetAtTime(0, context.currentTime, 0.02);
    window.setTimeout(() => out.disconnect(), 200);
  };
  const tone = (out: AudioNode, at: number, seconds: number, from: number, to: number, level: number, type: OscillatorType) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + 0.09);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.linearRampToValueAtTime(level, at + 0.006);
    envelope.gain.setTargetAtTime(level * 0.55, at + 0.006, 0.07);
    envelope.gain.setTargetAtTime(0, at + seconds - 0.04, 0.012);
    oscillator.connect(envelope).connect(out);
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.04);
    oscillator.onended = () => envelope.disconnect();
  };

  return {
    play(symbol, onStep) {
      stop();
      const out = context.createGain();
      out.gain.value = 0.5;
      out.connect(destination);
      const start = context.currentTime + 0.06;
      const steps = headsInBar(symbol);
      for (let beat = 0; beat < 4; beat += 1) tone(out, start + beat * BEAT, 0.2, 137, 47, 0.3, 'sine');
      const { heads, beats } = symbols[symbol];
      const written = symbol === 'r' ? [{ at: 0, beats: 1 }] : heads;
      const every = symbol === 'r' ? 2 : beats;
      for (let from = 0; from + every <= 4; from += every) {
        for (const head of written) tone(out, start + (from + head.at) * BEAT, head.beats * BEAT, G4, G4, 0.32, 'triangle');
      }
      let seen = -1;
      const timer = window.setInterval(() => {
        const step = Math.min(STEPS, Math.floor(((context.currentTime - start) / BEAT) * 4));
        if (step <= seen) return;
        seen = step;
        onStep(step, steps[step] ?? -1);
        if (step === STEPS) stop();
      }, 25);
      bar = { out, timer };
    },
    stop,
    dispose: stop
  };
};
