import { Vector3 } from 'three';
import type { Kit, Direction } from '../contracts';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, mix, smoothstep } from '../core/random';
import { createGlyphs, roomOf } from '../play/glyphs';
import { ENDING, type OrbitSign } from './ending';
import type { PerspectiveCamera } from 'three';

/**
 * Every note the player collected, turning around the healed world as one long
 * line of music. Each comes out of the ground where it was taken and takes its
 * place in playing order; when the song comes back, the line slides so that the
 * note that sounds is in front, and it swells for as long as it lasts.
 */
export interface Orbit {
  readonly node: ReturnType<typeof createGlyphs>['node'];
  readonly ready: boolean;
  /** `groundAngle`: where on the track a beat of the course is, seen from the hero. */
  fill(signs: readonly OrbitSign[], groundAngle: (beat: number) => number): void;
  clear(): void;
  /**
   * `seconds` into the ending; `song`: beats since the song came back, negative
   * before. Reduced motion: nothing flies and nothing turns, the notes appear in
   * place and swell where they are.
   */
  update(seconds: number, song: number, camera: PerspectiveCamera, calm: boolean): void;
}

const RADIUS = 12.7;
/** Width of a head, and the rise of the line from one turn to the next. */
const SIZE = 0.62;
const CLIMB = 4.7;
/** Two turns and a half at most: a third one would reach the hero. */
const MOST_TURNS = 2.5;
/** Height of the line where it passes in front, and how much it dips there. */
const FRONT = -3.6;
const DIP = 1.5;
/** After the song the line goes on turning, slowly. In units per beat. */
const DRIFT = 0.35;

/** A line of sight that comes this close to the middle of the world ends in it. */
const HIDDEN = PLANET_RADIUS - 2.8;

/** Where the wide shot looks from: opposite the moon. */
const FRONT_SIDE: Direction = [-0.898, 0, 0.439];

export const createOrbit = (kit: Kit, heads: number): Orbit => {
  const glyphs = createGlyphs(kit, heads);
  interface Placed {
    sign: OrbitSign;
    /** Along the line, in world units. */
    along: number;
    /** Angle on the track of the ground it came from. */
    from: number;
    starts: number;
    /** Light of each head, reused every picture. */
    glows: Float32Array;
  }
  let placed: Placed[] = [];
  let filled = false;
  let size = SIZE;
  /** Beats of the returning song and the place in the line that sounds then. */
  let songBeats = new Float32Array(0);
  let songPlaces = new Float32Array(0);
  let songEnd = 0;
  const at = new Vector3();
  const slot = new Vector3();
  const sight = new Vector3();

  /** The world stands before all of it: the lens cannot see a corner of the note. */
  const behindTheWorld = (place: Vector3, camera: PerspectiveCamera) => {
    sight.copy(place).sub(camera.position);
    const far = sight.length();
    const nearest = -camera.position.dot(sight) / far;
    return nearest > 0 && nearest < far && camera.position.lengthSq() - nearest * nearest < HIDDEN * HIDDEN;
  };

  const placeOfSong = (beat: number) => {
    const last = songBeats.length - 1;
    if (last < 0) return 0;
    if (beat <= songBeats[0]) return songPlaces[0];
    let i = 0;
    while (i < last && songBeats[i + 1] <= beat) i += 1;
    if (i === last) return songPlaces[last];
    return songPlaces[i] + ((songPlaces[i + 1] - songPlaces[i]) * (beat - songBeats[i])) / (songBeats[i + 1] - songBeats[i]);
  };

  /** The line goes round and round, climbing: later notes come from the right. */
  const slotAt = (along: number, out: Vector3) => {
    const turn = along / RADIUS;
    const [fx, , fz] = FRONT_SIDE;
    const cos = Math.cos(turn) * RADIUS;
    const sin = Math.sin(turn) * RADIUS;
    return out.set(fx * cos + fz * sin, FRONT + (turn / (Math.PI * 2)) * CLIMB + DIP * (1 - Math.cos(turn)), fz * cos - fx * sin);
  };

  return {
    node: glyphs.node,
    get ready() {
      return filled;
    },
    fill(signs, groundAngle) {
      filled = true;
      const room = signs.reduce((sum, { symbol }) => sum + roomOf(symbol), 0);
      size = Math.min(SIZE, (MOST_TURNS * 2 * Math.PI * RADIUS) / Math.max(1, room));
      let along = 0;
      const { from, to } = ENDING.notes;
      placed = signs.map((sign, index) => {
        const one: Placed = {
          sign,
          along,
          from: groundAngle(sign.beats[0]),
          starts: from + ((to - from) * index) / Math.max(1, signs.length - 1),
          glows: new Float32Array(sign.steps.length)
        };
        along += roomOf(sign.symbol) * size;
        return one;
      });
      // The first pass that sounds leads the line; later ones answer from afar.
      const guide: Array<[number, number]> = [];
      songEnd = 0;
      for (const { sign, along: place } of placed) {
        const [beat] = sign.sounds;
        if (beat < 0 || (guide.length && (beat <= guide[guide.length - 1][0] || place < guide[guide.length - 1][1]))) continue;
        guide.push([beat, place]);
        songEnd = beat + sign.lasts[0];
      }
      songBeats = Float32Array.from(guide, ([beat]) => beat);
      songPlaces = Float32Array.from(guide, ([, place]) => place);
    },
    clear() {
      placed = [];
      filled = false;
      glyphs.begin(null);
      glyphs.end();
    },
    update(seconds, song, camera, calm) {
      if (!placed.length) return;
      glyphs.begin(camera);
      const middle = placeOfSong(songEnd / 2);
      const now = calm ? middle : placeOfSong(song) + Math.max(0, song - songEnd) * DRIFT;
      for (const { sign, along, from, starts, glows } of placed) {
        const { flight } = ENDING.notes;
        const t = calm ? clamp01((seconds - ENDING.cut - 0.3) / 0.6) : clamp01((seconds - starts) / flight);
        if (t <= 0) continue;
        slotAt(along - now, slot);
        let grown = 1;
        if (calm) {
          grown = smoothstep(0, 1, t);
          at.copy(slot);
        } else if (t < 1) {
          // Out of the ground first, then up and round, never through the world.
          const away = smoothstep(0.18, 1, t);
          const radius = slot.length();
          const [fx, , fz] = FRONT_SIDE;
          at.set(Math.sin(from), Math.cos(from), 0)
            .multiplyScalar(1 - away)
            .addScaledVector(slot, away / radius);
          const bend = Math.sin(Math.PI * away) * 0.45;
          at.x += fx * bend;
          at.z += fz * bend;
          const lift = PLANET_RADIUS - 0.4 + 2.2 * smoothstep(0, 0.3, t);
          at.normalize().multiplyScalar(lift + (radius - lift) * away);
          // Those that pass by the hero stay small: his face is not theirs.
          grown = (0.35 + 0.65 * smoothstep(0, 0.45, t)) * mix(1, 0.4, smoothstep(0.88, 0.97, at.y / at.length()));
        } else at.copy(slot);
        if (behindTheWorld(at, camera)) continue;
        // Smaller where the line turns away: there the notes stand one behind
        // another, and at full size they would be a thicket.
        grown *= mix(0.38, 1, smoothstep(0.1, 0.75, Math.abs(Math.cos((along - now) / RADIUS))));
        let loudest = 0;
        for (let head = 0; head < glows.length; head += 1) {
          const since = song - sign.sounds[head];
          // Quick to swell, and it holds as long as the note is written.
          const glow =
            sign.sounds[head] < 0 ? 0 : smoothstep(-0.02, 0.06, since) * (1 - smoothstep(sign.lasts[head] * 0.75, sign.lasts[head] * 1.1, since));
          glows[head] = glow;
          loudest = Math.max(loudest, glow);
        }
        glyphs.draw(sign.symbol, sign.steps, at, size * grown * (1 + 0.4 * loudest), glows);
      }
      glyphs.end();
    }
  };
};
