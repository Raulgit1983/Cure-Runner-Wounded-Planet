import { runnerConfig } from '@/game/content/runnerConfig';
import { FIXED_STEP, HERO_HEIGHT } from '../content/worldConfig';

/**
 * The 2D game's jump, unchanged: same numbers, same integration, same variable
 * height, coyote time, buffer and air jumps. Only the output is scaled to world
 * units, so both games feel the same under the thumb.
 */
const rules = runnerConfig.jump;
/** The hero is about 114 px tall in the 2D game. */
export const UNITS_PER_PIXEL = HERO_HEIGHT / 114;

export interface Jumper {
  /** Height of the feet above the ground, world units. */
  readonly height: number;
  /** 2D pixels per second, negative while rising (as the pose resolver wants). */
  readonly velocityY: number;
  readonly grounded: boolean;
  readonly jumpsUsed: number;
  /** Height of whatever he can stand on right now: 0, or the top of a ledge. */
  floor: number;
  press(): void;
  release(): void;
  /** Advances one fixed step. */
  step(seconds: number): JumperStep;
  /** Drops any pending press, for the end of the run. */
  settle(): void;
}

export interface JumperStep {
  /** 1 for a jump from the ground, 2 or 3 for air jumps, 0 for none. */
  jumped: number;
  /** Speed of the landing in pixels per second, 0 if none. */
  landed: number;
}

export const createJumper = (): Jumper => {
  let height = 0;
  let velocity = 0;
  let grounded = true;
  let held = false;
  let holdLeft = 0;
  let coyote: number = rules.coyoteSeconds;
  let buffer = 0;
  let jumpsUsed = 0;
  let floor = 0;

  const tryJump = () => {
    if (buffer <= 0) return 0;
    const fromGround = grounded || coyote > 0;
    if (!fromGround && jumpsUsed >= rules.maxJumps) return 0;
    buffer = 0;
    coyote = 0;
    grounded = false;
    jumpsUsed = fromGround ? 1 : jumpsUsed + 1;
    velocity = -(fromGround
      ? rules.velocity
      : jumpsUsed >= 3
        ? rules.thirdJumpVelocity
        : rules.doubleJumpVelocity);
    holdLeft = fromGround ? rules.holdMaxSeconds : rules.airJumpHoldMaxSeconds;
    return jumpsUsed;
  };

  return {
    get height() {
      return height * UNITS_PER_PIXEL;
    },
    get velocityY() {
      return velocity;
    },
    get grounded() {
      return grounded;
    },
    get jumpsUsed() {
      return jumpsUsed;
    },
    get floor() {
      return floor * UNITS_PER_PIXEL;
    },
    set floor(value) {
      floor = value / UNITS_PER_PIXEL;
    },
    press() {
      held = true;
      buffer = rules.bufferSeconds;
    },
    release() {
      held = false;
    },
    settle() {
      held = false;
      buffer = 0;
    },
    step(seconds) {
      buffer = Math.max(0, buffer - seconds);
      coyote = grounded ? rules.coyoteSeconds : Math.max(0, coyote - seconds);
      const jumped = tryJump();
      // The ledge under him has ended: he steps off it.
      if (grounded && height > floor + 1e-6) grounded = false;
      if (grounded) return { jumped, landed: 0 };

      let gravity: number = velocity < 0 ? rules.riseGravity : rules.fallGravity;
      if (held && holdLeft > 0 && velocity < 0) {
        gravity *= rules.holdGravityMultiplier;
        holdLeft = Math.max(0, holdLeft - seconds);
      } else {
        if (!held && velocity < 0) gravity *= rules.releaseGravityMultiplier;
        holdLeft = 0;
      }
      velocity = Math.min(rules.maxFallSpeed, velocity + gravity * seconds);
      height -= velocity * seconds;
      if (height > floor || velocity < 0) return { jumped, landed: 0 };
      const landed = velocity;
      height = floor;
      velocity = 0;
      grounded = true;
      jumpsUsed = 0;
      return { jumped, landed };
    }
  };
};

/** Seconds at which the button goes down, from the start of the jump. */
export type PressScript = readonly number[];
export const SINGLE_JUMP: PressScript = [0];
/** The second press comes a little before the top of the first jump. */
export const DOUBLE_JUMP: PressScript = [0, 0.36];
export const HOLD_SECONDS = 0.17;

export interface JumpTrace {
  /** Height of the feet at each fixed step. */
  heights: number[];
  /** Seconds from the first press to the highest point. */
  rise: number;
  /** Seconds from the first press to the landing. */
  air: number;
  apex: number;
}

/** Runs the real physics for a press script. Note arcs are cut from this. */
export const traceJump = (script: PressScript, hold = HOLD_SECONDS): JumpTrace => {
  const jumper = createJumper();
  const heights: number[] = [0];
  let time = 0;
  let best = 0;
  do {
    for (const at of script) {
      if (Math.abs(at - time) < FIXED_STEP / 2) jumper.press();
      if (Math.abs(at + hold - time) < FIXED_STEP / 2) jumper.release();
    }
    jumper.step(FIXED_STEP);
    time += FIXED_STEP;
    heights.push(jumper.height);
    if (jumper.height > heights[best]) best = heights.length - 1;
  } while (!jumper.grounded && time < 4);
  return { heights, rise: best * FIXED_STEP, air: time, apex: heights[best] };
};

export const singleJump = traceJump(SINGLE_JUMP);
export const doubleJump = traceJump(DOUBLE_JUMP);

/** Height of the feet `seconds` after the press, on that jump. */
export const heightAt = (trace: JumpTrace, seconds: number) => {
  const at = Math.max(0, seconds) / FIXED_STEP;
  const index = Math.floor(at);
  const from = trace.heights[index] ?? 0;
  const to = trace.heights[index + 1] ?? 0;
  return from + (to - from) * (at - index);
};
