import type { HeroMotion } from '../contracts';
import { createJumper, HOLD_SECONDS } from '../game/jumpPhysics';

/**
 * What the chosen one does on the entry card: he runs in place for two beats,
 * jumps his real jump, lands, strikes his finish pose with two small hops and waits. A tap makes him
 * jump at once, up to three times in the air, exactly as in the run. Plain
 * numbers, so that it can be tested.
 */
export interface ShowOff {
  readonly motion: Readonly<Pick<HeroMotion, 'height' | 'velocityY' | 'grounded' | 'jumps' | 'landingLockSeconds' | 'finished' | 'pace'>>;
  readonly phase: 'still' | 'run' | 'air' | 'landed' | 'pose';
  /** Who he is, in three seconds. */
  start(beats: number): void;
  jump(): void;
  /** Back to standing; if he is in the air he comes down first. */
  rest(): void;
  step(seconds: number, beats: number, calm: boolean): void;
}

const RUN_BEATS = 2;
/** The pose of the landing, and the breath before the finish pose. */
const LANDING_LOCK = 0.11;
const RECOVER_SECONDS = 0.34;
/** Long enough for the light of the pose to come up and be seen. */
const POSE_SECONDS = 2.3;
/** Two small hops of joy, on the beat, and then he only stands there. */
const HOPS = [0.3, 0.42];


export const createShowOff = (): ShowOff => {
  const jumper = createJumper();
  const motion = { height: 0, velocityY: 0, grounded: true, jumps: 0, landingLockSeconds: 0, finished: false, pace: 0 };
  let phase: ShowOff['phase'] = 'still';
  let since = 0;
  let jumpAt = 0;
  let holding = 0;
  /** The first beat of the pose. */
  let posedAt = 0;
  /** The jump belongs to the introduction, so the pose follows it. */
  let introducing = false;

  const enter = (next: ShowOff['phase']) => {
    phase = next;
    since = 0;
  };
  const jump = () => {
    jumper.press();
    holding = HOLD_SECONDS;
  };

  return {
    motion,
    get phase() {
      return phase;
    },
    start(beats) {
      introducing = true;
      // The feet leave the ground on a beat of the heart.
      jumpAt = Math.ceil(beats) + RUN_BEATS;
      if (jumper.grounded) enter('run');
    },
    jump() {
      introducing = false;
      jump();
      if (jumper.grounded) enter('still');
    },
    rest() {
      introducing = false;
      jumper.settle();
      if (jumper.grounded) enter('still');
    },
    step(seconds, beats, calm) {
      since += seconds;
      if (phase === 'run') {
        // Reduced motion: no run and no jump of his own, only the pose.
        if (calm) enter('pose');
        else if (beats >= jumpAt) jump();
      }
      if (holding > 0) {
        holding -= seconds;
        if (holding <= 0) jumper.release();
      }
      const { jumped, landed } = jumper.step(seconds);
      motion.landingLockSeconds = Math.max(0, motion.landingLockSeconds - seconds);
      if (jumped) {
        motion.landingLockSeconds = 0;
        enter('air');
      }
      if (landed) {
        motion.landingLockSeconds = LANDING_LOCK;
        enter('landed');
      }
      if (phase === 'landed' && since >= RECOVER_SECONDS) enter(introducing ? 'pose' : 'still');
      if (phase === 'pose' && since >= POSE_SECONDS) {
        introducing = false;
        enter('still');
      }
      let hop = 0;
      if (phase !== 'pose') posedAt = Math.ceil(beats);
      else if (!calm && beats >= posedAt) {
        const t = Math.min(1, (beats % 1) / 0.86);
        hop = (HOPS[Math.floor(beats) - posedAt] ?? 0) * 4 * t * (1 - t);
      }
      motion.height = jumper.height + hop;
      motion.velocityY = jumper.velocityY;
      motion.grounded = jumper.grounded && hop < 0.01;
      motion.jumps = jumper.jumpsUsed;
      motion.finished = phase === 'pose';
      motion.pace = phase === 'run' ? 1 : 0;
    }
  };
};
