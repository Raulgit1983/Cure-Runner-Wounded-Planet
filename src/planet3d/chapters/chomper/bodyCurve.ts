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
export const COIL: Spot = [3.35, -0.7, -1.6];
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
const drawn = DRAWN.map(([x, y], i): Spot => {
  const across = (393 - x) * SIZE;
  const towards = i < 5 ? (5 - i) * 0.17 : i > 18 ? (i - 18) * 0.12 : 0;
  // The red head leans in a little, so a narrow phone shows it whole.
  const inside = Math.max(0, 7 - i) * 0.03;
  return [COIL[0] + across * 0.76 - inside, COIL[1] + (767 - y) * SIZE, COIL[2] - across * 0.45 + towards];
});
const redAtRest = drawn.slice(0, COIL_POINT + 1);
const goldAtRest = drawn.slice(COIL_POINT);

/** Down beside the coil: the head that is not acting makes room. */
const goldAside: readonly Spot[] = [COIL, [2.8, -0.45, -1.6], [2.8, 0.25, -1.7], [3.3, 0.95, -1.75], [3.95, 1.2, -1.6], [4.2, 0.9, -1.25], [3.9, 0.5, -1.0]];
const redBack: readonly Spot[] = [
  [4.5, 3.9, -1.7], [4.95, 4.25, -2.1], [5.35, 3.95, -2.5], [5.4, 3.3, -2.7], [5.05, 2.7, -2.7], [4.75, 2.05, -2.6],
  [4.95, 1.3, -2.6], [5.1, 0.6, -2.55], [4.75, 0, -2.35], [4.1, -0.15, -2.0], COIL
];

export const poses = {
  rest: pose(redAtRest, goldAtRest),
  /** Low wave: the gold head draws back over the water, then sweeps forward. */
  goldDrawn: pose(redBack, [COIL, [2.8, -0.45, -1.5], [2.7, 0.3, -1.5], [3.2, 1.0, -1.5], [3.9, 1.35, -1.2], [4.25, 1.05, -0.6], [3.95, 0.55, -0.1]]),
  goldSwept: pose(redBack, [COIL, [3.35, -0.3, -1.6], [3.75, 0.5, -1.5], [3.7, 1.2, -1.1], [3.35, 1.25, -0.6], [3.0, 0.8, -0.2], [2.65, 0.42, 0]]),
  /** Out of breath: the head hangs, the claws loose. */
  goldSpent: pose(redAtRest, [COIL, [3.0, -0.3, -1.5], [3.05, 0.55, -1.4], [3.35, 1.2, -1.1], [3.3, 1.5, -0.6], [2.95, 1.3, -0.2], [2.65, 0.85, 0]]),
  /** High discharge: the neck straightens, then pours over the hero's head. */
  redReared: pose(
    [[4.4, 5.3, -1.5], [4.85, 5.15, -1.85], [5.0, 4.55, -2.1], [4.95, 3.75, -2.25], [4.85, 2.8, -2.35], [4.85, 1.8, -2.4], [4.9, 0.8, -2.4], [4.5, 0, -2.2], [4.0, -0.4, -1.9], COIL],
    goldAside
  ),
  redPouring: pose(
    [[3.15, 2.6, -0.1], [3.7, 3.0, -0.5], [4.35, 3.6, -1.1], [4.95, 3.65, -1.75], [5.2, 2.95, -2.2], [5.0, 2.1, -2.45], [4.95, 1.2, -2.5], [4.9, 0.4, -2.4], [4.3, -0.1, -2.1], COIL],
    goldAside
  ),
  redSpent: pose(
    [[3.9, 2.9, -0.7], [4.35, 3.45, -1.1], [4.8, 3.9, -1.7], [5.2, 3.6, -2.2], [5.2, 2.8, -2.5], [4.95, 2.0, -2.6], [5.0, 1.1, -2.55], [4.9, 0.3, -2.4], [4.3, -0.1, -2.1], COIL],
    goldAside
  ),
  /** Bite: the whole flower shows itself first, then goes along the ground. */
  redFlower: pose(
    [[3.55, 3.35, -0.35], [4.1, 3.45, -1.05], [4.7, 3.75, -1.7], [5.15, 3.4, -2.2], [5.2, 2.6, -2.5], [4.95, 1.8, -2.6], [5.0, 0.9, -2.55], [4.8, 0.1, -2.35], [4.2, -0.2, -2.0], COIL],
    goldAside
  ),
  redStage: pose(
    [[3.75, 1.0, 0], [4.25, 1.5, -0.5], [4.8, 2.25, -1.1], [5.15, 2.65, -1.9], [5.1, 2.3, -2.5], [4.95, 1.5, -2.7], [4.95, 0.7, -2.6], [4.6, 0.05, -2.3], [4.1, -0.2, -2.0], COIL],
    goldAside
  ),
  redBitten: pose(
    [[0.95, 0.8, 0], [1.6, 1.2, -0.05], [2.35, 1.95, -0.25], [3.2, 2.5, -0.65], [4.1, 2.5, -1.2], [4.75, 1.9, -1.8], [4.95, 1.05, -2.2], [4.6, 0.2, -2.2], [4.1, -0.2, -2.0], COIL],
    goldAside
  ),
  /** On the entry screen he leans down to see who has come. */
  curious: pose(
    [[2.6, 2.0, -4.2], [3.3, 2.45, -4.4], [4.05, 3.05, -4.3], [4.8, 3.2, -3.9], [5.2, 2.6, -3.4], [5.1, 1.7, -3.0], [4.95, 0.8, -2.7], [4.5, 0, -2.3], COIL],
    [COIL, [2.95, -0.35, -1.2], [3.2, 0.3, -0.9], [3.6, 0.9, -0.8], [3.7, 1.35, -0.6], [3.35, 1.5, -0.3]]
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
