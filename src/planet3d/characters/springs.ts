/**
 * A value that follows its target with weight. It is what makes horns arrive a
 * little later than the head they sit on.
 */
export interface Spring {
  value: number;
  velocity: number;
  /**
   * `speed` in radians per second: 6 is lazy, 30 is sharp. `damping`: 1 arrives
   * without overshooting, .45 goes past once and comes back.
   */
  follow(target: number, seconds: number, speed: number, damping?: number): number;
  /** Jumps there, with no movement left. */
  rest(value: number): void;
}

/** Long steps are cut up, so a slow phone gets the same movement. */
const LONGEST_STEP = 1 / 90;

export const createSpring = (start = 0): Spring => ({
  value: start,
  velocity: 0,
  follow(target, seconds, speed, damping = 1) {
    const parts = Math.max(1, Math.ceil(seconds / LONGEST_STEP));
    const step = seconds / parts;
    for (let i = 0; i < parts; i += 1) {
      this.velocity += ((target - this.value) * speed * speed - 2 * damping * speed * this.velocity) * step;
      this.value += this.velocity * step;
    }
    return this.value;
  },
  rest(value) {
    this.value = value;
    this.velocity = 0;
  }
});
