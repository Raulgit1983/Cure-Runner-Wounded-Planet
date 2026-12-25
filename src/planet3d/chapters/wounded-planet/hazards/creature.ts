import { Color, Object3D, Vector3 } from 'three';
import { between, createRandom } from '../../../core/random';
import type { ToyBuilder } from '../../../render/toy';

/** What a hazard knows about its moment. One object, reused. */
export interface Moment {
  /** The hero's place in the song. Everything here moves on it. */
  beats: number;
  /** Beats until he is here; negative once he has passed. */
  near: number;
  /** 0..1: jumped over, the danger is gone. */
  calmed: number;
  /** 0..1: he ran into it and pushed it down. */
  crumpled: number;
  /** 0 = there, 1 = gone home (the ending). */
  home: number;
  /** Movement allowed: 1, or a little in reduced motion. */
  life: number;
  /** Small and constant: no two of them stand quite the same. */
  id: number;
}

/** One kind of hazard: how it is built and how it moves. Its origin is on the ground. */
export interface Creature {
  readonly bones: readonly Object3D[];
  build(builder: ToyBuilder): void;
  /** Poses the pivots; the first one belongs to whoever places it. */
  move(moment: Readonly<Moment>): void;
}

/** Half width of a sharp end. Not 0: a point needs to know where its sides face. */
export const POINT = 0.004;

/** Marks what lies flat on the ground, for `createFlock`: it catches no light. */
const GROUND = [0, 0] as const;

export const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

export const pivot = (parent: Object3D | null, position = at(0, 0, 0)) => {
  const node = new Object3D();
  node.position.copy(position);
  parent?.add(node);
  return node;
};

/** 1 on the beat, falling to 0 before the next. */
export const strike = (beats: number) => {
  const left = 1 - (((beats % 1) + 1) % 1);
  return left * left * left;
};
/** -1 on one beat, 1 on the next, softly. */
export const swing = (beats: number) => -Math.cos(beats * Math.PI);

/**
 * What holds it to the ground: a torn, dark patch that follows the planet's
 * curve, with a rim that glows where the crust has broken.
 */
export const addCrack = (builder: ToyBuilder, reach: number, seed: number, heat: number) => {
  const random = createRandom(seed);
  const up = at(0, 1, 0);
  const inside = new Color('#0c0610');
  const rim = new Color('#2a1526');
  const put = (x: number, z: number, colour: Color, along: number) =>
    builder.vertex(at(x, 0.055 - (x * x + z * z) / 20, z), up, colour, [x, z], up, along);
  const { sway, light } = builder;
  builder.sway = heat;
  builder.light = GROUND;
  const middle = put(0, 0, inside, 0);
  const points = 14;
  const rings = [0.7, 1].map((share) =>
    Array.from({ length: points }, (_, i) => {
      const angle = (i / points) * Math.PI * 2;
      const torn = share * (i % 2 ? between(random, 0.98, 1.16) : between(random, 0.74, 0.88));
      return put(Math.cos(angle) * reach * torn, Math.sin(angle) * reach * 0.62 * torn, share === 1 ? rim : inside, share === 1 ? 0.8 : 0.3);
    })
  );
  for (let i = 0; i < points; i += 1) {
    const j = (i + 1) % points;
    builder.triangle(middle, rings[0][j], rings[0][i]);
    builder.triangle(rings[0][i], rings[0][j], rings[1][i]);
    builder.triangle(rings[0][j], rings[1][j], rings[1][i]);
  }
  builder.sway = sway;
  builder.light = light;
};
