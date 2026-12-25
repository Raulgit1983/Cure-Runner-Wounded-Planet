import { describe, expect, it } from 'vitest';

import type { AudioCueEvent, AudioCueType } from './audioCueBus';
import { collectNoteFrequency, cueVoices } from './cueVoices';

const cue = (type: AudioCueType, extra: Partial<AudioCueEvent> = {}): AudioCueEvent => ({
  type, timestamp: 0, intensity: 1, unlocked: true, ...extra
});
const semitones = (chain: number) => Math.round(12 * Math.log2(collectNoteFrequency(chain) / 523.25));

describe('pickup ladder', () => {
  it('climbs two octaves, turns, and walks back down without repeating the top', () => {
    const steps = Array.from({ length: 22 }, (_, index) => semitones(index + 1));
    expect(steps).toEqual([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 21, 19, 16, 14, 12, 9, 7, 4, 2, 0, 2]);
  });

  it('stacks the other pickup cues on the very same note, quieter than it', () => {
    for (const chain of [3, 11, 14]) {
      const note = collectNoteFrequency(chain);
      const lead = cueVoices(cue('spark_collect', { chain }))[0]!;
      const chord = cueVoices(cue('chain_success', { chain }));
      const under = cueVoices(cue('awakening_gain', { chain }));
      expect(lead.to).toBeCloseTo(note);
      expect(chord.map((voice) => voice.to / note)).toEqual([1.5, 2]);
      expect(under.map((voice) => voice.to / note)).toEqual([0.5]);
      for (const voice of [...chord, ...under]) {
        expect(voice.from).toBe(voice.to);
        expect(voice.volume).toBeLessThan(lead.volume / 2);
      }
    }
  });
});

describe('what each cue says', () => {
  it('gives every jump its own pitch', () => {
    const tops = [1, 1.4, 1.56].map((intensity) => cueVoices(cue('jump_player', { intensity }))[1]!.to);
    expect(tops[1]!).toBeGreaterThan(tops[0]! * 1.2);
    expect(tops[2]!).toBeGreaterThan(tops[1]! * 1.15);
  });

  it('keeps every cue audible on a phone speaker', () => {
    for (const type of ['pulse_drop', 'chomper_warning_bite', 'reserve_spent', 'run_failed'] as const) {
      expect(cueVoices(cue(type)).some((voice) => voice.from >= 300 && !voice.filterFrequency), type).toBe(true);
    }
  });

  it('lights the moon with notes only', () => {
    const lights = (type: AudioCueType) => cueVoices(cue(type)).every((voice) => voice.pulse !== false);
    const dark = (type: AudioCueType) => cueVoices(cue(type)).every((voice) => voice.pulse === false);
    for (const type of ['spark_collect', 'chain_success', 'awakening_gain', 'reserve_fill', 'victory_win'] as const) {
      expect(lights(type), type).toBe(true);
    }
    for (const type of [
      'jump_player', 'pulse_drop', 'reserve_spent', 'run_failed', 'shark_touch', 'awakening_touch',
      'chomper_warning_low', 'chomper_warning_high', 'chomper_warning_bite'
    ] as const) {
      expect(dark(type), type).toBe(true);
    }
  });
});
