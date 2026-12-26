import type { Direction } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom, type Random } from '../../core/random';

/**
 * Where everything in the forest stands. Pure data: no three.js here, so the
 * rules that keep the path clear can be tested (`plan.test.ts`).
 *
 * `angle` runs along the path, `latitude` leaves it: positive is the side of
 * the player, negative the far side, where the trees are.
 */
export interface Spot {
  angle: number;
  /** Radians. */
  latitude: number;
  size: number;
  /** Turn about its own trunk, radians. */
  turn: number;
  /** A number of its own, so no two breathe or blink together. */
  phase: number;
}

const DEGREE = Math.PI / 180;
const LAP = Math.PI * 2;

/** Nothing may stand closer to the middle of the path than this, in units. */
export const PATH_CLEARANCE = 1.6;
/** Beside the path, on the player's side, nothing may be taller than this. */
export const LOW_GROWTH = 0.95;

/** A group of small trees of size 1 is this tall. */
export const GLADE_HEIGHT = 0.82;

export const directionOf = ({ angle, latitude }: Pick<Spot, 'angle' | 'latitude'>): Direction => [
  Math.sin(angle) * Math.cos(latitude),
  Math.cos(angle) * Math.cos(latitude),
  Math.sin(latitude)
];

const apart = (a: Spot, b: Spot) => {
  const [p, q] = [directionOf(a), directionOf(b)];
  return Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) * PLANET_RADIUS;
};

/** A ring of spots round the world, a little uneven, never on top of `taken`. */
const ring = (
  random: Random,
  count: number,
  latitudes: readonly [number, number],
  sizes: readonly [number, number],
  taken: readonly Spot[] = [],
  room = 0
): Spot[] => {
  const made: Spot[] = [];
  for (let index = 0; index < count; index += 1) {
    let spot: Spot | null = null;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const wide = attempt < 12 ? 0.42 : 1.2;
      spot = {
        angle: (((index + 0.5 + between(random, -wide, wide)) / count) * LAP + LAP) % LAP,
        latitude: between(random, latitudes[0], latitudes[1]) * DEGREE,
        size: between(random, sizes[0], sizes[1]),
        turn: between(random, -0.6, 0.6),
        phase: random()
      };
      const candidate = spot;
      if ([...taken, ...made].every((other) => apart(other, candidate) > room)) break;
      spot = null;
    }
    if (spot) made.push(spot);
  }
  return made;
};

export type TreeKind = 'great' | 'eye' | 'mushroom';
export interface TreeSpot extends Spot {
  kind: TreeKind;
}

/** One group of trees as on Mateo's sheet: mushroom tree, great tree, eye tree. */
const GROUP: ReadonlyArray<[TreeKind, number, number, number]> = [
  // [kind, degrees along the path, latitude, size]
  ['mushroom', -23, -22.5, 0.98],
  ['great', 0, -30, 1],
  ['eye', 27, -25, 1.02],
  ['mushroom', 47, -29, 1.12]
];
export const TREE_GROUPS = 4;

export interface ForestPlan {
  /** One per light of the world: small bent trees and the light under them. */
  glades: readonly Spot[];
  /** Index of the glade that breathes in the opening shot. */
  heart: number;
  /** Small plants that answer a note: 0 = a bulb with an eye, 1 = a lantern. */
  sprouts: ReadonlyArray<Spot & { kind: 0 | 1 }>;
  trees: readonly TreeSpot[];
  spears: readonly Spot[];
  roots: readonly Spot[];
  leaves: readonly Spot[];
}

export const createForestPlan = (): ForestPlan => {
  const random = createRandom(2603);
  // The opening looks straight at this one; see `cameraRig.ts`.
  const heart: Spot = { angle: 278 * DEGREE, latitude: 24 * DEGREE, size: 1.9, turn: 0, phase: 0 };
  const glades: Spot[] = [heart];
  for (const [count, latitudes, sizes, room] of [
    [16, [13, 23], [0.85, 1.15], 1.7],
    [12, [29, 43], [1.05, 1.5], 2],
    [16, [-13, -19], [0.8, 1.05], 1.7],
    [10, [52, 72], [1.5, 2], 2.4],
    [7, [-52, -72], [1.5, 2], 2.4]
  ] as const) {
    glades.push(...ring(random, count, latitudes, sizes, glades, room));
  }
  const near = ring(random, 38, [11, 26], [0.85, 1.15], glades, 0.95);
  const far = ring(random, 20, [-10.5, -15], [0.95, 1.25], [...glades, ...near], 0.95);
  const sprouts = [...near, ...far].map((spot) => ({ ...spot, kind: (random() < 0.62 ? 0 : 1) as 0 | 1 }));
  const small = [...glades, ...sprouts];

  const trees: TreeSpot[] = [];
  for (let group = 0; group < TREE_GROUPS; group += 1) {
    for (const [kind, along, latitude, size] of GROUP) {
      trees.push({
        kind,
        angle: (((group * 360) / TREE_GROUPS + along) * DEGREE + LAP) % LAP,
        latitude: (latitude + between(random, -1.2, 1.2)) * DEGREE,
        size: size * between(random, 0.95, 1.05),
        turn: between(random, -0.14, 0.14),
        phase: random()
      });
    }
  }
  // Behind the player's back: only the shots of the whole world see them.
  for (const spot of [...ring(random, 7, [58, 74], [0.8, 1.1]), ...ring(random, 6, [-56, -70], [0.9, 1.2])]) {
    trees.push({ ...spot, kind: random() < 0.3 ? 'eye' : 'mushroom' });
  }

  const spears = [
    ...ring(random, 46, [-10.5, -13.5], [0.72, 1.05], small, 0.5),
    ...ring(random, 30, [-17, -24], [1.1, 1.6], small, 0.6),
    ...ring(random, 34, [10.5, 13], [0.42, 0.56], small, 0.45),
    ...ring(random, 30, [15, 24], [0.42, 0.6], small, 0.75),
    ...ring(random, 34, [25, 46], [0.6, 0.95], small, 0.8),
    ...ring(random, 16, [50, 76], [1, 1.5], small, 0.8)
  ];
  const roots = [
    ...ring(random, 18, [16, 40], [0.8, 1.25], [], 1.6),
    ...ring(random, 10, [-12, -17], [0.7, 1], [], 1.6),
    ...ring(random, 8, [48, 72], [1.2, 1.6], [], 2)
  ].map((spot) => ({ ...spot, turn: between(random, -2.6, 2.6) }));
  const leaves = [
    ...ring(random, 44, [8.5, 34], [0.7, 1.2], glades, 0.5),
    ...ring(random, 18, [-8.5, -14], [0.7, 1.1], glades, 0.5)
  ].map((spot) => ({ ...spot, turn: random() * LAP }));

  return { glades, heart: 0, sprouts, trees, spears, roots, leaves };
};

/**
 * How far the whole ring of trees turns so that one great tree of the path
 * stands exactly at `angle`. Never more than half the way to the next one.
 */
export const shiftForGoal = (trees: readonly TreeSpot[], angle: number) => {
  const first = trees.find((tree) => tree.kind === 'great');
  if (!first) return 0;
  const gap = LAP / TREE_GROUPS;
  const off = angle - first.angle;
  return off - Math.round(off / gap) * gap;
};
