/**
 * The volumes that move while the world answers alone. A song says when an
 * answer begins and when it is over; every volume is on its way before, and
 * exactly where it stands for the rest of the song when the next beat falls.
 */

/** The world sings; it has nothing to repeat and only the band is there; the path sounds again. */
export type Answer = 'sung' | 'open' | 'over';

export interface AnswerRoom {
  /** `stands`: where it is for the rest of the song. `share`: this much of it in an answer. */
  add(volume: AudioParam, stands: number, share: number): void;
  /** The answer begins, or the next phrase: on the way until `at`. */
  move(at: number, answer: Answer): void;
  /** Everything stands where it did, from `at` on. Nothing can be heard then. */
  rest(at: number): void;
}

interface Volume {
  param: AudioParam;
  stands: number;
  share: number;
  /** A line from one share to another. */
  from: number;
  to: number;
  begins: number;
  ends: number;
}
/** However late it is told, a volume never jumps, seconds. */
const LEAST = 0.012;
/**
 * It stands there for good. A volume nobody plays through is asleep in some
 * browsers, and one that fell asleep on its way would stay where it was: only
 * this kind of order is still looked at when it wakes up.
 */
const stand = (param: AudioParam, value: number, at: number) => param.setTargetAtTime(value, at, LEAST);

const shareAt = ({ from, to, begins, ends }: Volume, time: number) =>
  time < begins ? from : time >= ends ? to : from + ((to - from) * (time - begins)) / (ends - begins);

export const createAnswerRoom = (
  context: BaseAudioContext,
  { goes, returns }: { goes: number; returns: number }
): AnswerRoom => {
  const volumes: Volume[] = [];
  let answer: Answer = 'over';
  /** With nobody singing there is nothing to make room for: only who comes forward does. */
  const wanted = ({ share }: Volume) => (answer === 'sung' || (answer === 'open' && share > 1) ? share : 1);
  return {
    add(param, stands, share) {
      const volume: Volume = { param, stands, share, from: 1, to: 1, begins: 0, ends: 0 };
      volumes.push(volume);
      // An instrument may be asked for the first time in the middle of an answer.
      volume.from = volume.to = wanted(volume);
      if (volume.to !== 1) param.value = stands * volume.to;
    },
    move(at, next) {
      if (next === answer) return;
      const seconds = (next === 'over' ? returns : goes) / 1000;
      answer = next;
      const now = context.currentTime;
      const ends = Math.max(at, now + LEAST);
      for (const volume of volumes) {
        const to = wanted(volume);
        if (to === volume.to) continue;
        const { param, stands } = volume;
        let begins = Math.min(ends - LEAST, Math.max(now, at - seconds));
        // The last movement is not over yet: this one takes it up where it is.
        if (volume.ends > begins) begins = now;
        const from = shareAt(volume, begins);
        param.cancelScheduledValues(begins);
        param.setValueAtTime(from * stands, begins);
        param.linearRampToValueAtTime(to * stands, ends);
        stand(param, to * stands, ends);
        Object.assign(volume, { from, to, begins, ends });
      }
    },
    rest(at) {
      answer = 'over';
      for (const volume of volumes) {
        const { param, stands } = volume;
        if (volume.to === 1 && volume.ends <= at) continue;
        const from = shareAt(volume, at);
        param.cancelScheduledValues(at);
        param.setValueAtTime(stands, at);
        stand(param, stands, at);
        Object.assign(volume, { from, to: 1, begins: at, ends: at });
      }
    }
  };
};
