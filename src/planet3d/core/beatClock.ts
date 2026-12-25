import { BASE_BPM } from '../content/worldConfig';

/**
 * Musical time for the scene, in beats. By default it advances with the
 * simulation; the music stage can pin it to the audio clock with `sync`.
 */
export interface BeatClock {
  readonly bpm: number;
  /** Total beats since the start. Ground distance is derived from this. */
  readonly beats: number;
  /** 0 at the beat, approaching 1 just before the next one. */
  readonly phase: number;
  /** 1 on the beat, decaying: drives hub pulses, note bobs and camera breath. */
  readonly pulse: number;
  advance(seconds: number): void;
  setBpm(bpm: number): void;
  /** Hard-set the position, for example from `AudioContext.currentTime`. */
  sync(beats: number): void;
  /** Called once per whole beat crossed by `advance`. Returns an unsubscribe. */
  onBeat(listener: (beat: number) => void): () => void;
}

export const createBeatClock = (initialBpm = BASE_BPM): BeatClock => {
  let bpm = initialBpm;
  let beats = 0;
  const listeners = new Set<(beat: number) => void>();
  const phase = () => beats - Math.floor(beats);

  return {
    get bpm() {
      return bpm;
    },
    get beats() {
      return beats;
    },
    get phase() {
      return phase();
    },
    get pulse() {
      return Math.exp(-phase() * 4.2);
    },
    advance(seconds) {
      const before = Math.floor(beats);
      beats += (seconds * bpm) / 60;
      for (let beat = before + 1; beat <= Math.floor(beats); beat += 1) {
        for (const listener of listeners) listener(beat);
      }
    },
    setBpm(next) {
      bpm = next;
    },
    sync(next) {
      beats = next;
    },
    onBeat(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
};
