import { FIXED_STEP } from '../content/worldConfig';
import { HOLD_SECONDS } from './jumpPhysics';
import type { RunModel } from './runModel';

/**
 * Plays like someone who knows the song: takes off so that the top of the jump
 * falls on the beat. For the debug handle and the tests; players never see it.
 */
export interface Autopilot {
  /** Call before each fixed step. */
  steer(model: RunModel): void;
}

/** `lateSeconds` shifts every tap, to test how forgiving a song is. */
export const createAutopilot = (lateSeconds = 0): Autopilot => {
  let lastApex = Number.NEGATIVE_INFINITY;
  let clock = 0;
  let releaseAt = Number.POSITIVE_INFINITY;
  return {
    steer(model) {
      clock += FIXED_STEP;
      if (clock >= releaseAt) {
        model.release();
        releaseAt = Number.POSITIVE_INFINITY;
      }
      if (model.phase !== 'running') return;
      const next = model.course.jumps.find((jump) => jump.apexBeat > lastApex);
      if (!next || model.beats < next.takeOffBeat + (lateSeconds * model.tempo) / 60) return;
      lastApex = next.apexBeat;
      model.press();
      releaseAt = clock + HOLD_SECONDS;
    }
  };
};
