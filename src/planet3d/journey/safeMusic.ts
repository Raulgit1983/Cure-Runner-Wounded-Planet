import type { ChapterMusic } from '../contracts';

/**
 * Sound is never needed to play. If a band fails in the middle of a world (a
 * browser refuses something it was asked), it goes silent and the world goes
 * on: no pause without its panel, no poster that never opens.
 */
export const safeMusic = (band: ChapterMusic, report?: (error: unknown) => void): ChapterMusic => {
  let broken = false;
  const hush = () => {
    try {
      band.quiet();
    } catch {
      // Already failing: nothing more to ask of it.
    }
  };
  const fail = (error: unknown) => {
    if (broken) return;
    broken = true;
    report?.(error);
    hush();
  };
  const guard = <Args extends unknown[]>(call: (...args: Args) => void) => (...args: Args) => {
    if (broken) return;
    try {
      call(...args);
    } catch (error) {
      fail(error);
    }
  };
  return {
    frame: guard((frame) => band.frame(frame)),
    begin: guard((start, memory) => band.begin(start, memory)),
    note: guard((sound, inARow) => band.note(sound, inARow)),
    phrase: guard((index, start) => band.phrase(index, start)),
    cue: guard((...asked) => band.cue(...asked)),
    finale: guard((start, notes) => band.finale(start, notes)),
    // Silence and the way out are asked for even of a band that failed.
    quiet: () => (broken ? hush() : guard(() => band.quiet())()),
    dispose: () => {
      try {
        band.dispose();
      } catch (error) {
        fail(error);
      }
    }
  };
};
