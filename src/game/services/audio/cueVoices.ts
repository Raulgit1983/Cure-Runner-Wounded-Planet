import type { AudioCueEvent, AudioCueType } from './audioCueBus';

/** One oscillator with a pluck-shaped envelope. Times in seconds, pitch in Hz. */
export interface CueVoice {
  from: number;
  to: number;
  duration: number;
  volume: number;
  type: OscillatorType;
  delay?: number;
  filterFrequency?: number;
  attack?: number;
  /** `false` keeps the voice off the Moonlight moon, which answers notes only. */
  pulse?: boolean;
}

// Collect cue uses a major-pentatonic run so each chained pickup steps along
// the scale (C D E G A across two octaves). Pentatonic notes stay consonant at
// any chain length, so the melody is always gentle and never shrill. At the top
// it turns around and walks back down: a long chain keeps singing instead of
// repeating one high note. Breaking the chain returns it to the root.
const COLLECT_ROOT_HZ = 523.25; // C5
const COLLECT_SCALE_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const collectNoteFrequency = (chain: number) => {
  const top = COLLECT_SCALE_SEMITONES.length - 1;
  const step = Math.max(0, Math.floor(chain) - 1) % (top * 2);
  const semitone = COLLECT_SCALE_SEMITONES[step <= top ? step : top * 2 - step]!;

  return COLLECT_ROOT_HZ * 2 ** (semitone / 12);
};

/** Upper partials soften as the ladder climbs, so the top stays round. */
const softenAbove = (note: number) => Math.sqrt(COLLECT_ROOT_HZ / note);

/**
 * Each air jump lifts the same gesture: a major third, then a fifth. The bus
 * sends 1 / 1.4 / 1.56, which the volume clamp below flattens to one value, so
 * the pitch is what tells the player which jump it was.
 */
const jumpPitch = (intensity: number) => (intensity >= 1.5 ? 1.5 : intensity >= 1.2 ? 1.25 : 1);

const voicesFor: Record<AudioCueType, (event: AudioCueEvent) => CueVoice[]> = {
  chomper_warning_bite: () => [
    { from: 154, to: 76, duration: 0.28, volume: 0.032, type: 'triangle', attack: 0.018, filterFrequency: 380 },
    { from: 96, to: 58, duration: 0.15, delay: 0.21, volume: 0.018, type: 'square', attack: 0.012, filterFrequency: 270 },
    // Octave-up partials: a phone speaker plays almost nothing under 200 Hz.
    { from: 308, to: 152, duration: 0.26, volume: 0.02, type: 'triangle', attack: 0.018 },
    { from: 192, to: 116, duration: 0.15, delay: 0.21, volume: 0.012, type: 'triangle', attack: 0.012 }
  ],

  chomper_warning_low: () => [
    { from: 220, to: 174, duration: 0.18, volume: 0.026, type: 'triangle', attack: 0.02 },
    { from: 174, to: 146, duration: 0.16, delay: 0.2, volume: 0.022, type: 'sine', attack: 0.02 }
  ],

  chomper_warning_high: () => [
    { from: 660, to: 880, duration: 0.18, volume: 0.026, type: 'triangle', attack: 0.02 },
    { from: 880, to: 990, duration: 0.16, delay: 0.2, volume: 0.022, type: 'sine', attack: 0.02 }
  ],

  spark_collect: (event) => {
    const note = collectNoteFrequency(event.chain ?? 1);

    // Gentle upward ping into the scale note keeps the pluck-like attack while
    // the landing pitch carries the melody.
    return [{
      from: note * 0.94, to: note, duration: 0.1,
      volume: 0.04 + Math.min(0.018, event.intensity * 0.006), type: 'triangle'
    }];
  },

  // The next two always sound on top of a pickup, so they are built from that
  // same note: a fifth and an octave held above it, and a sine below it. The
  // melody stays in front and a long chain becomes a small chord.
  chain_success: (event) => {
    const note = collectNoteFrequency(event.chain ?? 1);
    const soft = softenAbove(note);

    return [
      { from: note * 1.5, to: note * 1.5, duration: 0.3, volume: 0.013 * soft, type: 'sine', attack: 0.03 },
      { from: note * 2, to: note * 2, duration: 0.34, volume: 0.01 * soft, type: 'sine', attack: 0.04 }
    ];
  },

  awakening_gain: (event) => {
    const note = collectNoteFrequency(event.chain ?? 1) / 2;

    return [{ from: note, to: note, duration: 0.24, volume: 0.018, type: 'sine', attack: 0.02 }];
  },

  pulse_drop: (event) => [
    {
      from: 190, to: 108, duration: 0.18,
      volume: 0.05 + Math.min(0.02, event.intensity * 0.004), type: 'square', filterFrequency: 520
    },
    { from: 380, to: 216, duration: 0.16, volume: 0.024, type: 'triangle' }
  ],

  reserve_fill: () => [
    { from: 880, to: 1320, duration: 0.22, volume: 0.06, type: 'triangle' },
    { from: 1320, to: 1760, duration: 0.36, volume: 0.04, delay: 0.08, type: 'sine' }
  ],

  // Two soft heartbeats just after the hit that spent the reserve.
  reserve_spent: () => [
    { from: 330, to: 262, duration: 0.18, delay: 0.14, volume: 0.036, type: 'sine', attack: 0.02 },
    { from: 262, to: 196, duration: 0.26, delay: 0.34, volume: 0.03, type: 'sine', attack: 0.024 }
  ],

  // Falls two steps and comes back up to the ladder's first note: try again.
  run_failed: () => [
    { from: 523, to: 440, duration: 0.24, delay: 0.16, volume: 0.026, type: 'triangle', attack: 0.03 },
    { from: 440, to: 330, duration: 0.3, delay: 0.36, volume: 0.026, type: 'sine', attack: 0.03 },
    { from: 392, to: 523, duration: 0.5, delay: 0.66, volume: 0.024, type: 'triangle', attack: 0.06 }
  ],

  shark_touch: () => [
    { from: 620, to: 920, duration: 0.1, volume: 0.028, type: 'sine', attack: 0.006 },
    { from: 940, to: 1320, duration: 0.16, delay: 0.03, volume: 0.03, type: 'triangle', attack: 0.007 },
    { from: 1480, to: 1880, duration: 0.2, delay: 0.07, volume: 0.02, type: 'sine', attack: 0.01 },
    { from: 1760, to: 2280, duration: 0.22, delay: 0.12, volume: 0.012, type: 'triangle', attack: 0.014 }
  ],

  awakening_touch: () => [
    { from: 460, to: 620, duration: 0.13, volume: 0.026, type: 'sine', attack: 0.008 },
    { from: 740, to: 1180, duration: 0.24, delay: 0.03, volume: 0.03, type: 'triangle', attack: 0.009 },
    { from: 1180, to: 1580, duration: 0.32, delay: 0.09, volume: 0.026, type: 'sine', attack: 0.012 },
    { from: 1580, to: 2120, duration: 0.42, delay: 0.16, volume: 0.016, type: 'triangle', attack: 0.016 }
  ],

  victory_win: () => [
    { from: 392, to: 523, duration: 0.18, volume: 0.032, type: 'sine' },
    { from: 523, to: 659, duration: 0.22, delay: 0.08, volume: 0.03, type: 'triangle' },
    { from: 659, to: 784, duration: 0.28, delay: 0.16, volume: 0.026, type: 'sine' },
    { from: 784, to: 1174, duration: 0.36, delay: 0.22, volume: 0.02, type: 'triangle', attack: 0.014 }
  ],

  jump_player: (event) => {
    const level = Math.max(0.92, Math.min(1.3, event.intensity || 1));
    const pitch = jumpPitch(event.intensity || 1);

    return [
      { from: 240 * pitch, to: 180 * pitch, duration: 0.024, volume: 0.0066 * level, type: 'triangle', attack: 0.003, filterFrequency: 420 * pitch },
      { from: 300 * pitch, to: 560 * pitch, duration: 0.082, delay: 0.004, volume: 0.024 * level, type: 'triangle', attack: 0.006, filterFrequency: 1200 * pitch },
      { from: 460 * pitch, to: 620 * pitch, duration: 0.042, delay: 0.014, volume: 0.009 * level, type: 'sine', attack: 0.004 }
    ];
  }
};

/**
 * "Cada nota enciende la luna": only these reach the Moonlight moon. The finish
 * counts, because it is the hero touching the last note of the stage.
 */
const NOTE_CUES: ReadonlySet<AudioCueType> = new Set<AudioCueType>([
  'spark_collect', 'chain_success', 'awakening_gain', 'reserve_fill', 'victory_win'
]);

export const cueVoices = (event: AudioCueEvent): CueVoice[] => {
  const isNote = NOTE_CUES.has(event.type);

  return voicesFor[event.type](event).map((voice) => (isNote ? voice : { ...voice, pulse: false }));
};
