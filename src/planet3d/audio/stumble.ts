/**
 * When a beat that is still to come will be, right after a stumble.
 *
 * The run falls to half its speed and is back within a moment, always in the
 * same way (`game/runModel.ts`; the test holds the two together). So a note
 * asked for while it is slow has its true place already: neither its beat nor
 * its end is counted as if the whole song went on at that speed.
 */
const SLOWEST = 0.5;
const SLOW_SECONDS = 0.75;

/** What the song goes on by in the next `seconds`, `left` being those until it is back. In seconds of a steady song. */
const goneIn = (seconds: number, left: number) => {
  const slow = Math.min(seconds, left);
  const [from, to] = [1 - left / SLOW_SECONDS, 1 - (left - slow) / SLOW_SECONDS];
  return SLOWEST * slow + ((1 - SLOWEST) * SLOW_SECONDS * (to ** 3 - from ** 3)) / 3 + (seconds - slow);
};

/** `steady`: how far away it is in a song that never slows down. `speed`: the one of this moment, 1 being the whole of it. */
export const secondsUntil = (steady: number, speed: number) => {
  // What has gone by already, and any slowness that is not a stumble.
  if (steady <= 0 || speed >= 1 || speed < SLOWEST - 0.01) return steady / speed;
  const left = SLOW_SECONDS * (1 - Math.sqrt(Math.max(0, speed - SLOWEST) / (1 - SLOWEST)));
  const all = goneIn(left, left);
  if (steady >= all) return left + steady - all;
  // Always between the two: as if it stayed this slow, and as if it were over.
  let [least, most] = [steady, steady / speed];
  for (let step = 0; step < 24; step += 1) {
    const middle = (least + most) / 2;
    if (goneIn(middle, left) < steady) least = middle;
    else most = middle;
  }
  return (least + most) / 2;
};
