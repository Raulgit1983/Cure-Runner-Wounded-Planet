import { CatmullRomCurve3, Vector3 } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';

/**
 * Chomper's body as one curve: from the red head down to the coil and up to the
 * gold head. A pose is a list of points along it; moving from pose to pose is
 * moving those points. Units of the arena: the hero stands at 0,0,0, Chomper is
 * ahead at +x, the viewer at +z.
 */
type Spot = readonly [number, number, number];
export type BodyPose = Float32Array;

/** Height of the round shore under a place, seen from the hero's feet. */
export const groundAt = (x: number, z: number) => Math.sqrt(Math.max(0, PLANET_RADIUS * PLANET_RADIUS - x * x - z * z)) - PLANET_RADIUS;
/** A point lying on the shore, `height` above it. */
const lying = (left: number, height: number, z: number): Spot => {
  // A little to the right: the hero stands beside him, not in front.
  const x = left + 0.6;
  return [x, groundAt(x, z) + height, z];
};

export const CONTROLS = 24;
/** Point where the two necks meet, resting in the water. */
export const COIL_POINT = 15;
export const COIL: Spot = [3.2, -0.7, -1.6];
export const VERTEBRAE = 36;
const SAMPLES = 120;

/** Points spread evenly by length, so the same point is the same part of him in every pose. */
const spread = (line: readonly Spot[], count: number) =>
  new CatmullRomCurve3(line.map((p) => new Vector3(...p)), false, 'centripetal').getSpacedPoints(count - 1);

const pose = (red: readonly Spot[], gold: readonly Spot[]): BodyPose => {
  const points = [...spread(red, COIL_POINT + 1), ...spread(gold, CONTROLS - COIL_POINT).slice(1)];
  return new Float32Array(points.flatMap(({ x, y, z }) => [x, y, z]));
};

/**
 * The middle line of the body in Mateo's drawing, in pixels of the sheet of the
 * 2D game. He looks towards the hero, who is on the other side here, so left
 * and right are exchanged; the red neck leans back and the gold one forward.
 */
const DRAWN: ReadonlyArray<readonly [number, number]> = [
  [233, 212], [178, 200], [142, 233], [137, 285], [168, 327], [205, 364], [215, 421], [194, 484],
  [163, 537], [152, 589], [173, 636], [220, 657], [294, 654], [336, 683], [357, 735], [393, 767],
  [435, 741], [440, 683], [414, 610], [372, 552], [341, 505], [341, 463], [372, 444], [402, 445]
];
const SIZE = 0.87 / 89;
/** Seen a little from the hero's side: as wide as on the sheet, hardly turned into the distance. */
const drawn = DRAWN.map(([x, y], i): Spot => {
  const across = (393 - x) * SIZE;
  const towards = i < 5 ? (5 - i) * 0.14 : i > 18 ? (i - 18) * 0.12 : 0;
  return [COIL[0] + across * 0.9, COIL[1] + (767 - y) * SIZE, COIL[2] - across * 0.2 + towards];
});
const redAtRest = drawn.slice(0, COIL_POINT + 1);
const goldAtRest = drawn.slice(COIL_POINT);
/** From here down the red neck keeps the bends of the drawing in every pose. */
const redLow = drawn.slice(8, COIL_POINT + 1);
/** The head that is not acting stays in sight: the same hook, lower. */
const goldAside = goldAtRest.map(([x, y, z], i): Spot => [x + i * 0.04, COIL[1] + (y - COIL[1]) * 0.58, z]);
/** While the red head goes down to bite, the gold one rises over the bend of its neck. */
const goldAbove: Spot[] = [COIL, [3.3, 0.2, -1.65], [3.55, 1.3, -1.7], [3.75, 2.3, -1.7], [3.7, 3.0, -1.6], [3.45, 3.32, -1.45], [3.12, 3.32, -1.3]];

export const poses = {
  rest: pose(redAtRest, goldAtRest),
  /** Low wave: the gold head draws back over the water, then sweeps forward. */
  goldDrawn: pose(redAtRest, [COIL, [2.8, -0.45, -1.5], [2.75, 0.2, -1.5], [3.1, 0.85, -1.5], [3.65, 1.35, -1.3], [4.05, 1.35, -0.9], [3.95, 0.8, -0.4]]),
  goldSwept: pose(redAtRest, [COIL, [3.0, -0.3, -1.6], [3.3, 0.5, -1.5], [3.55, 1.2, -1.1], [3.35, 1.35, -0.6], [3.0, 0.9, -0.2], [2.65, 0.42, 0]]),
  /** Out of breath: the head hangs, the claws loose. */
  goldSpent: pose(redAtRest, [COIL, [2.85, -0.3, -1.5], [2.95, 0.55, -1.4], [3.3, 1.2, -1.1], [3.3, 1.5, -0.6], [2.95, 1.3, -0.2], [2.65, 0.85, 0]]),
  /** High discharge: the neck straightens, then pours over the hero's head. */
  redReared: pose([[4.5, 5.2, -1.6], [5.0, 5.2, -1.9], [5.25, 4.7, -2.1], [5.15, 3.9, -2.15], [5.0, 3.0, -2.1], [5.0, 2.2, -2.05], ...redLow], goldAside),
  redPouring: pose([[3.6, 3.0, -0.4], [4.1, 3.45, -0.8], [4.7, 3.9, -1.4], [5.2, 3.7, -1.9], [5.25, 3.0, -2.1], [5.1, 2.2, -2.1], ...redLow], goldAside),
  redSpent: pose([[4.2, 3.65, -0.9], [4.6, 4.15, -1.2], [5.05, 4.3, -1.6], [5.4, 3.8, -2.0], [5.3, 2.95, -2.1], [5.1, 2.15, -2.05], ...redLow], goldAside),
  /** Bite: the whole flower shows itself first, then goes along the ground. */
  redFlower: pose([[3.95, 3.5, -0.6], [4.45, 3.7, -1.1], [4.95, 4.0, -1.6], [5.35, 3.6, -2.0], [5.3, 2.85, -2.1], [5.1, 2.15, -2.05], ...redLow], goldAside),
  redStage: pose([[3.75, 1.0, 0], [4.25, 1.6, -0.5], [4.8, 2.4, -1.1], [5.25, 2.9, -1.7], [5.4, 2.6, -2.05], [5.35, 2.0, -2.1], ...redLow], goldAbove),
  redBitten: pose([[0.95, 0.8, 0], [1.6, 1.3, -0.05], [2.35, 2.15, -0.25], [3.2, 2.8, -0.65], [4.1, 3.0, -1.1], [4.85, 2.7, -1.6], [5.2, 2.1, -1.9], ...redLow], goldAbove),
  /** On the entry screen he rises behind the three, one head over each side of his bend, to see who has come. */
  curious: pose(
    [[2.3, 4.27, -2.35], [2.94, 4.69, -2.65], [3.68, 4.96, -2.94], [4.41, 4.71, -3.24], [4.78, 3.95, -3.24], [4.83, 2.95, -3.24], [4.76, 1.93, -2.94], [4.29, 0.94, -2.5], [4.0, 0.0, -2.2], COIL],
    [COIL, [3.7, 0.1, -1.7], [3.83, 1.37, -1.91], [4.07, 2.03, -2.06], [3.85, 2.54, -2.06], [3.35, 2.45, -1.91]]
  ),
  /**
   * Won: one ring on the shore. The red head lies on the ground beside the hero,
   * the gold one on top of the ring, each seen from its side.
   */
  asleep: pose(
    [
      lying(1.9, 0.42, 0.9), lying(2.35, 0.32, 1.12), lying(2.8, 0.3, 1.2), lying(3.6, 0.3, 0.95), lying(4.15, 0.3, 0.3), lying(4.15, 0.3, -0.6), lying(3.6, 0.3, -1.25),
      lying(2.7, 0.3, -1.35), lying(2.0, 0.34, -0.85), lying(1.95, 0.55, -0.1), lying(2.5, 0.78, 0.35)
    ],
    [lying(2.5, 0.78, 0.35), lying(3.15, 0.88, 0.3), lying(3.65, 1.0, -0.15), lying(3.7, 1.22, -0.6), lying(3.4, 1.42, -0.8), lying(3.0, 1.38, -0.6)]
  )
};
export type PoseName = keyof typeof poses;

/** Uneven splines and their length, without making anything new while the game runs. */
export interface BodySampler {
  /** Total length after the last `measure`. */
  readonly length: number;
  measure(points: BodyPose): void;
  /** Place and direction at a share of the length, 0 = red head, 1 = gold head. */
  at(share: number, place: Vector3, along: Vector3): void;
}

export const createBodySampler = (): BodySampler => {
  const line = new Float32Array((SAMPLES + 1) * 3);
  const reach = new Float32Array(SAMPLES + 1);
  let cursor = 0;
  const point = (points: BodyPose, index: number, axis: number) => points[Math.min(CONTROLS - 1, Math.max(0, index)) * 3 + axis];
  return {
    get length() {
      return reach[SAMPLES];
    },
    measure(points) {
      for (let i = 0; i <= SAMPLES; i += 1) {
        const f = (i / SAMPLES) * (CONTROLS - 1);
        const k = Math.min(CONTROLS - 2, Math.floor(f));
        const t = f - k;
        let sum = 0;
        for (let axis = 0; axis < 3; axis += 1) {
          const a = point(points, k - 1, axis);
          const b = point(points, k, axis);
          const c = point(points, k + 1, axis);
          const d = point(points, k + 2, axis);
          const value = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
          line[i * 3 + axis] = value;
          if (i > 0) sum += (value - line[(i - 1) * 3 + axis]) ** 2;
        }
        reach[i] = i === 0 ? 0 : reach[i - 1] + Math.sqrt(sum);
      }
      cursor = 0;
    },
    at(share, place, along) {
      const wanted = share * reach[SAMPLES];
      if (reach[cursor] > wanted) cursor = 0;
      while (cursor < SAMPLES - 1 && reach[cursor + 1] < wanted) cursor += 1;
      const o = cursor * 3;
      const t = (wanted - reach[cursor]) / Math.max(1e-6, reach[cursor + 1] - reach[cursor]);
      const mixed = (axis: number) => line[o + axis] + (line[o + 3 + axis] - line[o + axis]) * t;
      place.set(mixed(0), mixed(1), mixed(2));
      const before = Math.max(0, cursor - 1) * 3;
      const after = Math.min(SAMPLES, cursor + 2) * 3;
      along.set(line[after] - line[before], line[after + 1] - line[before + 1], line[after + 2] - line[before + 2]).normalize();
    }
  };
};
