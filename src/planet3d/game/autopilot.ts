import { FIXED_STEP } from '../content/worldConfig';
import { DOUBLE_JUMP, HOLD_SECONDS } from './jumpPhysics';
import type { RunModel } from './runModel';

/**
 * Plays like someone who knows the song: takes off where the arc of notes
 * begins. For the debug handle and the tests; players never see it.
 */
export interface Autopilot {
  /** Call before each fixed step. */
  steer(model: RunModel): void;
}

export const createAutopilot = (): Autopilot => {
  let lastApex = Number.NEGATIVE_INFINITY;
  let presses: number[] = [];
  let clock = 0;
  let releaseAt = Number.POSITIVE_INFINITY;
  return {
    steer(model) {
      clock += FIXED_STEP;
      if (clock >= releaseAt) {
        model.release();
        releaseAt = Number.POSITIVE_INFINITY;
      }
      const next = model.course.jumps.find((jump) => jump.apexBeat > lastApex);
      if (next && model.phase === 'running' && model.beats >= next.takeOffBeat) {
        lastApex = next.apexBeat;
        presses = (next.double ? DOUBLE_JUMP : [0]).map((at) => clock + at);
      }
      if (presses.length && clock >= presses[0] - 1e-6) {
        presses.shift();
        model.press();
        releaseAt = clock + HOLD_SECONDS;
      }
    }
  };
};
