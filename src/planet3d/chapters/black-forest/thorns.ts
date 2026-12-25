import { Color, Vector3 } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom, type Random } from '../../core/random';
import { bow, mixInk, ToyBuilder } from '../../render/toy';

/**
 * What must be jumped or ducked: always pointed, dark and warm, with an ember in
 * every tip. Nothing friendly in the forest has any of the three.
 */
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const FOOT = '#160c10';
const BARK = '#5b3830';

/** One crooked thorn. `along` runs to the tip, where the ember is. */
const addThorn = (builder: ToyBuilder, random: Random, base: Vector3, tip: Vector3, wide: number, bend = 0.12) => {
  const middle = base.clone().lerp(tip, 0.5).add(V(between(random, -bend, bend), 0, between(random, -bend, bend) * 0.5));
  const twist = random() * 6;
  // Only thorns burn: `glow` tells the shader where an ember may be.
  builder.glow = 1;
  builder.loft({
    path: bow(base, middle, tip, 7),
    profile: (t) => {
      const w = wide * (1 - t) ** 0.75 * (1 + 0.12 * Math.sin(t * 13 + twist)) + 0.003;
      return [w, w * 0.86];
    },
    sides: 6,
    paint: (t, theta) => mixInk(FOOT, BARK, Math.min(1, t * 1.5) * (0.75 + 0.25 * Math.sin(theta * 3 + twist))),
    depth: V(0, 0, 1)
  });
  builder.glow = 0;
};

/** Thorns that push up through a crack: a tall one, and the rest leaning away. */
export const createBramble = () => {
  const builder = new ToyBuilder();
  const random = createRandom(91);
  for (const [x, z, height, wide, lean] of [
    [0.0, 0.0, 1.26, 0.2, 0.06], [-0.27, 0.1, 0.92, 0.165, -0.32], [0.28, 0.08, 0.98, 0.17, 0.34], [-0.1, -0.3, 0.86, 0.14, -0.2],
    [0.15, 0.36, 0.64, 0.13, 0.12], [-0.4, -0.12, 0.5, 0.115, -0.3], [0.42, -0.14, 0.54, 0.11, 0.26]
  ] as const) {
    addThorn(builder, random, V(x, -0.1, z), V(x + lean, height, z * 1.35), wide);
  }
  return builder;
};

/** A root knotted over the path, with thorns on its back. */
export const createKnot = () => {
  const builder = new ToyBuilder();
  const random = createRandom(17);
  const loop = (reach: number, rise: number, wide: number, depth: number, twist: number) =>
    builder.loft({
      path: Array.from({ length: 12 }, (_, i) => {
        const t = i / 11;
        return V(-Math.cos(Math.PI * t) * reach, Math.sin(Math.PI * t) * rise - 0.08, depth + Math.sin(t * 6.28 + twist) * 0.16);
      }),
      profile: (t) => {
        const w = wide * (0.8 + 0.35 * Math.sin(Math.PI * t)) * (1 + 0.1 * Math.sin(t * 21));
        return [w, w];
      },
      sides: 7,
      paint: (t, theta) => mixInk(FOOT, '#6d4a3a', 0.45 + 0.35 * Math.sin(theta * 2 + t * 9)),
      depth: V(0, 0, 1)
    });
  loop(0.64, 0.56, 0.135, 0.1, 0.4);
  loop(0.5, 0.4, 0.11, -0.18, 2.6);
  for (const [x, y, dx, dy, wide] of [[-0.38, 0.34, -0.26, 0.5, 0.11], [-0.1, 0.5, -0.06, 0.76, 0.13], [0.22, 0.46, 0.2, 0.6, 0.12], [0.5, 0.2, 0.36, 0.38, 0.105], [-0.57, 0.1, -0.34, 0.26, 0.1]] as const) {
    addThorn(builder, random, V(x, y, 0.06), V(x + dx, y + dy, between(random, -0.06, 0.16)), wide, 0.07);
  }
  return builder;
};

/** Lowest point of what hangs. Under it there is room for a crouching hero. */
export const HANGING_TIP = 2.22;

/** A branch rooted on the far side that reaches over the path and hangs its thorns. */
export const createHanging = () => {
  const builder = new ToyBuilder();
  const random = createRandom(63);
  const arch = bow(V(-0.1, -0.5, -2.7), V(-0.35, 4.6, -1.75), V(0.1, 3.05, 1.55), 16);
  builder.loft({
    path: arch,
    profile: (t) => {
      const w = (0.34 * (1 - t) ** 0.85 + 0.008) * (1 + 0.09 * Math.sin(t * 25));
      return [w, w];
    },
    sides: 8,
    paint: (t, theta) => mixInk('#1d1214', '#6a4739', 0.4 + 0.35 * Math.sin(theta * 3 + t * 7)),
    depth: V(1, 0, 0)
  });
  for (const [t, drop, side, wide] of [[0.56, 0.02, -0.22, 0.13], [0.65, 0.1, 0.2, 0.14], [0.73, 0, -0.12, 0.15], [0.81, 0.06, 0.16, 0.14], [0.89, 0.02, -0.14, 0.12], [0.96, 0.16, 0.08, 0.1]] as const) {
    const at = arch[Math.round(t * (arch.length - 1))];
    addThorn(builder, random, V(at.x, at.y + 0.02, at.z), V(at.x + side, HANGING_TIP + drop, at.z + 0.06), wide, 0.06);
  }
  // Two short ones on its back, so that it is a thorn branch from above too.
  for (const t of [0.42, 0.6, 0.78]) {
    const at = arch[Math.round(t * (arch.length - 1))];
    addThorn(builder, random, at.clone(), V(at.x + between(random, -0.25, 0.25), at.y + 0.6, at.z - 0.1), 0.11, 0.04);
  }
  return builder;
};

/** Radius of a stepping mushroom along the path. Its top is flat and at y = 0. */
export const STEP_REACH = 0.8;

export const createStepCap = () => {
  const builder = new ToyBuilder();
  const sides = 16;
  // Underside, rounded edge, and a top one can stand on.
  const rings = [[0.24, -0.42], [0.8, -0.32], [1.0, -0.19], [1.02, -0.09], [0.94, -0.012], [0.62, 0.0], [0.3, 0.0], [0, 0.0]] as const;
  const ids = rings.map(([out, up], ring) =>
    Array.from({ length: sides + 1 }, (_, k) => {
      const theta = ((k % sides) / sides) * Math.PI * 2;
      const wave = 1 + 0.045 * Math.sin(theta * 3 + 1) + 0.03 * Math.sin(theta * 5);
      const x = Math.cos(theta) * out * STEP_REACH * wave;
      const z = Math.sin(theta) * out * 0.95 * wave;
      const flat = ring >= 5;
      const normal = ring < 2 ? V(Math.cos(theta) * 0.4, -1, Math.sin(theta) * 0.4) : flat ? V(0, 1, 0) : V(Math.cos(theta) * out, (up + 0.2) * 5, Math.sin(theta) * out);
      builder.glow = ring < 2 ? 0.8 : ring === 2 ? 0.5 : ring === 4 ? 0.42 : 0.05;
      const paint = ring < 2 ? mixInk('#1c4048', '#2d6466', ring) : mixInk('#3d8078', '#b9dcc2', [0, 0, 0.1, 0.5, 1, 0.72, 0.9, 0.62][ring]);
      return builder.vertex(V(x, up, z), normal.normalize(), paint, [x * 1.3, z * 1.3 + up]);
    })
  );
  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    for (let k = 0; k < sides; k += 1) {
      const [a, b, c, d] = [ids[ring][k], ids[ring][k + 1], ids[ring + 1][k], ids[ring + 1][k + 1]];
      builder.triangle(a, c, b);
      if (ring < rings.length - 2) builder.triangle(b, c, d);
    }
  }
  builder.glow = 0.1;
  builder.loft({
    path: bow(V(0.05, -1.35, 0.1), V(-0.05, -0.8, 0), V(0, -0.34, 0), 5),
    profile: (t) => [0.26 - 0.07 * Math.sin(Math.PI * t), 0.26 - 0.07 * Math.sin(Math.PI * t)],
    sides: 7,
    paint: (t) => mixInk('#3f5b5c', '#a7b9a4', t)
  });
  builder.glow = 0;
  return builder;
};

/** The torn ground under a hazard: flat, on the curve of the earth. */
export const createScar = () => {
  const builder = new ToyBuilder();
  const around = 18;
  const up = V(0, 1, 0);
  const black = new Color(0);
  const ring = (reach: number) =>
    Array.from({ length: around + 1 }, (_, i) => {
      const theta = ((i % around) / around) * Math.PI * 2;
      const [x, z] = [Math.cos(theta) * reach, Math.sin(theta) * reach];
      return builder.vertex(V(x, 0.045 - (x * x + z * z) / (2 * PLANET_RADIUS), z), up, black, [x, z]);
    });
  const [inner, outer] = [ring(0.02), ring(1)];
  for (let i = 0; i < around; i += 1) {
    builder.triangle(inner[i], inner[i + 1], outer[i]);
    builder.triangle(inner[i + 1], outer[i + 1], outer[i]);
  }
  return builder;
};
