import type { ChapterId } from '../../contracts';
import { smoothstep } from '../../core/random';
import { fourSongs } from '../../scores/fourSongs';

/**
 * The gathering at the shore, as plain numbers: what the picture shows at each
 * beat of the song that closes the journey. While the tune of a world sounds,
 * that world rises over the water and takes its light from it; the two friends
 * come running; for the last tune the three worlds sound together; and on the
 * last note everybody has turned to us.
 */
export interface GatheringBead {
  /** 0 under the horizon, 1 in its place in the sky. */
  up: number;
  /**
   * 0 asleep, 1 with all its light: the share of its own tune already heard. Every one
   * of them may light up: nobody comes to this shore without having finished the three.
   */
  light: number;
  /** Swells with every note that is its own, and with all of the last tune. */
  ring: number;
}
export interface GatheringFriend {
  here: boolean;
  /** Beats of running still in front of him, 0 when he has arrived. */
  toGo: number;
  running: boolean;
  /** 0 with his face to us, 1 turned to the worlds. */
  look: number;
}
export interface GatheringState {
  /** 0 the picture of the encounter, 1 the wide one with everybody in it. */
  shot: number;
  readonly beads: readonly GatheringBead[];
  readonly friends: readonly GatheringFriend[];
  heroLook: number;
  sharkLook: number;
  /** The last note sounds: they show themselves. */
  finished: boolean;
  /** Reduced motion: grows by one with every new picture, and between two nothing moves. */
  picture: number;
}

const last = fourSongs[fourSongs.length - 1];
/** The planet's own way home: every world answers to it. */
const HOME = last.from;
const LAST_NOTE = last.phrase.notes[last.phrase.notes.length - 1];
/** Downbeat of the last bar: one long note until the end. */
export const LAST_DOWNBEAT = HOME + LAST_NOTE.at;
export const SONG_BEATS = LAST_DOWNBEAT + LAST_NOTE.beats;

/** The part of the song in which each world is heard, in the order of the journey. */
export const beadParts = fourSongs.filter(({ score, from }) => score.chapter !== 'chomper' && from < HOME);
export const beadWorlds: readonly ChapterId[] = beadParts.map(({ score }) => score.chapter);
const partEnd = (index: number) => fourSongs[index + 1].from;

/** He stops running on this beat; the second one three beats after the first. */
const ARRIVES = [18, 21] as const;
/** How long they run in the picture's world, from beyond the curve of the shore. */
export const RUN_BEATS = 5.5;
/** Beats it takes a world to come out of the water. */
const RISE = 3.6;
/** Everybody turns in this time and is there on the downbeat. */
const TURN = 1.5;

const swell = (since: number, beats: number) => (since < 0 ? 0 : smoothstep(0, 0.1, since) * smoothstep(beats + 0.4, beats * 0.35, since));

export const createGatheringState = (): GatheringState => ({
  shot: 0,
  beads: beadParts.map(() => ({ up: 0, light: 0, ring: 0 })),
  friends: ARRIVES.map(() => ({ here: false, toGo: RUN_BEATS, running: false, look: 0 })),
  heroLook: 0,
  sharkLook: 0,
  finished: false,
  picture: 0
});

/** From the lens to the worlds, and back to us for the last note. `late` keeps them from being one. */
const lookAt = (beat: number, from: number, late: number) =>
  smoothstep(from, from + 1.6, beat) * smoothstep(LAST_DOWNBEAT, LAST_DOWNBEAT - TURN + late, beat);

/** Reduced motion: when the picture changes. Each one stands still until the next. */
const [, second, third] = beadParts;
export const PICTURES: readonly number[] = [0, second.from, third.from, partEnd(2), LAST_DOWNBEAT - 1];

/** Fills `out`, so that nothing is made while the song plays. */
export const gatheringAt = (beat: number, calm: boolean, out: GatheringState): GatheringState => {
  const { beads, friends } = out;
  let picture = 0;
  while (picture < PICTURES.length && beat >= PICTURES[picture]) picture += 1;
  out.picture = calm ? picture : 0;
  out.finished = beat >= LAST_DOWNBEAT;

  for (let i = 0; i < beads.length; i += 1) {
    const { from, phrase } = beadParts[i];
    const bead = beads[i];
    bead.up = calm ? (picture > i ? 1 : 0) : smoothstep(from - 0.6, from - 0.6 + RISE, beat);
    let light = 0;
    let ring = 0;
    for (const { at, beats } of phrase.notes) {
      light += smoothstep(0, 0.6, beat - from - at);
      ring = Math.max(ring, swell(beat - from - at, beats));
    }
    for (const { at, beats } of last.phrase.notes) ring = Math.max(ring, swell(beat - HOME - at, beats));
    bead.light = light / phrase.notes.length;
    bead.ring = ring;
  }

  if (calm) {
    const looking = picture > 0 && picture < PICTURES.length ? 1 : 0;
    out.shot = picture > 0 ? 1 : 0;
    out.heroLook = out.sharkLook = looking;
    for (const friend of friends) {
      friend.here = picture > 3;
      friend.toGo = 0;
      friend.running = false;
      friend.look = looking;
    }
    return out;
  }
  out.shot = smoothstep(-0.8, 10, beat);
  out.heroLook = lookAt(beat, 1.2, 0);
  out.sharkLook = lookAt(beat, 2.6, 0.3);
  for (let i = 0; i < friends.length; i += 1) {
    const friend = friends[i];
    const left = ARRIVES[i] - beat;
    friend.here = left < RUN_BEATS;
    // He slows down over the last beat instead of stopping dead.
    friend.toGo = left <= 0 ? 0 : left < 1 ? left * left * (2 - left) : Math.min(RUN_BEATS, left);
    friend.running = left > 0.25;
    friend.look = lookAt(beat, ARRIVES[i] - 0.3, 0.15 * (i + 1));
  }
  return out;
};
