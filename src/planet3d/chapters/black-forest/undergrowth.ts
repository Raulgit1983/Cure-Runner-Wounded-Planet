import { Color, Vector3 } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom } from '../../core/random';
import { bow, mixInk, ToyBuilder } from '../../render/toy';

/**
 * What grows low: his bent trees, small (one group per light), the plants that
 * answer a note, the pointed grass of the front of the sheet, roots and fallen leaves.
 * Friendly things are round and teal, or soft spears with pale green tips.
 * Ember colours stay for what can hurt.
 */
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Triangle fan that is his torn bark: a jagged hole, wider than it is tall. */
const WOUND: readonly (readonly [number, number])[] = [
  [-1, 0.5], [-0.35, 0.2], [0.05, 0.95], [0.35, 0.25], [1, 0.4], [0.75, -0.2], [1, -0.8], [0.2, -0.45], [-0.25, -0.9], [-0.45, -0.35], [-1, -0.55]
];

/**
 * The small bent tree on the left of his sheet, as low as grass: a leaning brown
 * trunk with a torn hole, and a wide thick crown that hangs down on one side.
 * Its light is only what shines out from under the leaves.
 */
const addLittleTree = (builder: ToyBuilder, x: number, z: number, height: number, wide: number, lean: number, sides: number) => {
  // Leans a little away from us too: from above, its trunk is still seen under the crown.
  const top = V(x + lean, height, z - wide * 0.55);
  const trunk = (t: number) => wide * (0.38 - 0.17 * Math.min(1, t * 1.6));
  const path = bow(V(x - lean * 0.6, -0.12, z), V(x - lean * 0.5, height * 0.55, z), top, 4);
  builder.glow = 0;
  builder.light = [0, 0];
  builder.loft({
    path,
    profile: (t) => [trunk(t), trunk(t) * 0.9],
    sides: 6,
    paint: (t, theta) => mixInk('#33251f', '#806250', 0.5 + 0.32 * Math.sin(theta * 5 + t * 2.4))
  });
  if (sides > 10) {
    const middle = path[1].clone().lerp(path[2], 0.3);
    const reach = trunk(0.43);
    const put = (px: number, py: number) =>
      builder.vertex(V(middle.x + px * reach * 0.72, middle.y + py * reach * 1.2, middle.z + reach * (1.04 - 0.35 * px * px)), V(0, 0, 1), new Color('#07090f'), [px, py], V(0, 0, 0.01));
    const centre = put(0, 0);
    const rim = WOUND.map(([px, py]) => put(px, py));
    rim.forEach((id, i) => builder.triangle(centre, rim[(i + 1) % rim.length], id));
  }
  // From the shade underneath, over the edge, to the flat top. Its edge goes in and out as leaves do.
  // Narrow from front to back: seen from above it is still the wide crown of the sheet, with its trunk below.
  const rings = [[0.24, -0.02], [0.86, -0.28], [1.04, -0.08], [0.94, 0.18], [0.54, 0.35], [0, 0.39]] as const;
  const side = lean < 0 ? Math.PI : 0;
  const ids = rings.map(([out, up], ring) =>
    Array.from({ length: sides + 1 }, (_, k) => {
      const theta = (k / sides) * Math.PI * 2;
      const lobes = 1 + 0.16 * Math.sin(theta * 3 + height * 9) + 0.08 * Math.cos(theta * 2 + x * 7);
      const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
      // Longer towards the side it leans to, and lower there.
      const reach = out * wide * lobes * (1 + 0.22 * Math.cos(theta - side));
      const p = V(top.x + cos * reach, top.y + up * wide - [0.6, 0.66, 0.6, 0.45, 0.3, 0][ring] * wide * out * out * (0.5 + 0.5 * Math.cos(theta - side)), top.z + sin * reach * 0.5);
      const normal = ring < 2 ? V(cos * 0.4, -1, sin * 0.4) : ring === 5 ? V(0, 1, 0) : V(cos * out, 0.35 + up * 2, sin * out * 1.6);
      builder.glow = [0.8, 0.8, 0.3, 0.05, 0, 0][ring];
      builder.light = [ring < 2 ? 0 : 1, 0];
      const moss = 0.5 + 0.5 * Math.sin(p.x * 9 + p.z * 6);
      const colour = mixInk('#113340', '#357a76', 0.18 + ring * 0.17).lerp(new Color('#6f9a52'), Math.max(0, ring - 2) * 0.16 * moss);
      return builder.vertex(p, normal.normalize(), colour, [p.x * 1.6, p.z * 1.6]);
    })
  );
  builder.light = [0, 0];
  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    for (let k = 0; k < sides; k += 1) {
      const [a, b, c, d] = [ids[ring][k], ids[ring][k + 1], ids[ring + 1][k], ids[ring + 1][k + 1]];
      builder.triangle(a, c, b);
      if (ring < rings.length - 2) builder.triangle(b, c, d);
    }
  }
  builder.glow = 0;
};

export const createGlade = () => {
  const builder = new ToyBuilder();
  for (const [x, z, height, wide, lean, sides] of [
    [0.1, 0, 0.68, 0.37, -0.2, 15], [-0.52, 0.16, 0.46, 0.23, -0.13, 10], [0.52, 0.2, 0.42, 0.21, 0.13, 10]
  ] as const) {
    addLittleTree(builder, x, z, height, wide, lean, sides);
  }
  return builder;
};

/** Height of the middle of the bulb: its eye is a piece of its own. */
export const BULB = { y: 0.6, size: 0.23 };

const addBlade = (builder: ToyBuilder, angle: number, length: number, wide: number) =>
  builder.loft({
    path: bow(V(0, -0.03, 0), V(Math.cos(angle) * length * 0.35, length * 0.62, Math.sin(angle) * length * 0.35), V(Math.cos(angle) * length, length * 0.3, Math.sin(angle) * length), 5),
    profile: (t) => [wide * Math.sin(Math.PI * Math.min(0.96, 0.16 + t * 0.84)) ** 0.8, 0.018],
    sides: 4,
    paint: (t) => mixInk('#1d4a4c', '#79b295', t),
    depth: V(Math.sin(angle), 0.2, -Math.cos(angle))
  });

export const createSprout = () => {
  const builder = new ToyBuilder();
  builder.loft({
    path: bow(V(0, -0.1, 0), V(-0.08, 0.2, 0), V(0, 0.46, 0), 4),
    profile: (t) => [0.075 - 0.02 * t, 0.075 - 0.02 * t],
    sides: 5,
    paint: (t) => mixInk('#2a5550', '#5f9a86', t)
  });
  addBlade(builder, 0.5, 0.46, 0.1);
  addBlade(builder, 2.5, 0.42, 0.095);
  addBlade(builder, 4.5, 0.34, 0.08);
  // The back of the head; lids and eye are drawn over the front of it.
  const { y, size } = BULB;
  builder.block({ a: size * 1.02, b: size * 1.0, c: size * 1.0, n: 2.1 }, 3, (p) => mixInk('#24555a', '#74ab94', 0.5 + p.y * 2), V(0, y, -0.02));
  // A little crown of leaf tips.
  for (const lean of [-0.5, 0, 0.5]) {
    builder.loft({
      path: [V(lean * 0.16, y + size * 0.8, -0.03), V(lean * 0.34, y + size * 1.95 - Math.abs(lean) * 0.12, -0.05)],
      profile: (t) => [0.055 * (1 - t) + 0.003, 0.03 * (1 - t) + 0.003],
      sides: 4,
      paint: (t) => mixInk('#3f7f72', '#a5cfa8', t)
    });
  }
  return builder;
};

export const createLantern = () => {
  const builder = new ToyBuilder();
  const stem = [V(0, -0.1, 0), V(-0.06, 0.32, 0), V(0, 0.68, 0), V(0.16, 0.86, 0), V(0.32, 0.8, 0), V(0.36, 0.68, 0)];
  builder.loft({ path: stem, profile: (t) => [0.055 - 0.028 * t, 0.055 - 0.028 * t], sides: 5, paint: (t) => mixInk('#2a4f4c', '#6d9c82', t) });
  addBlade(builder, 2.7, 0.42, 0.09);
  addBlade(builder, 0.7, 0.34, 0.08);
  // A closed flower that hangs its head: petals above, the light below.
  builder.loft({
    path: [V(0.36, 0.7, 0), V(0.36, 0.62, 0), V(0.36, 0.5, 0), V(0.36, 0.4, 0)],
    profile: (t) => [[0.05, 0.13, 0.17, 0.19][Math.round(t * 3)], [0.05, 0.13, 0.17, 0.19][Math.round(t * 3)]],
    sides: 8,
    paint: (t) => mixInk('#2c6466', '#8cc0a6', t)
  });
  builder.glow = 1.5;
  builder.block({ a: 0.135, b: 0.13, c: 0.135, n: 2 }, 3, '#d8f2dc', V(0.36, 0.38, 0));
  builder.glow = 0;
  return builder;
};

/**
 * The pointed grass along the bottom of the sheet: spears that lean apart, with
 * the small steps his pencil left on their sides, dark at the foot, pale at the tip.
 */
export const createSpears = () => {
  const builder = new ToyBuilder();
  const random = createRandom(12);
  for (const [x, z, height, wide, lean] of [[0, 0, 1.55, 0.23, 0.1], [-0.36, 0.1, 1.12, 0.19, -0.3], [0.37, 0.14, 1.2, 0.2, 0.34], [0.12, 0.34, 0.74, 0.15, -0.08]] as const) {
    const bend = between(random, -0.08, 0.08);
    builder.loft({
      path: bow(V(x, -0.12, z), V(x + lean * 0.35 + bend, height * 0.5, z), V(x + lean, height, z), 7),
      profile: (t) => {
        const step = 1 + 0.2 * (((t * 6) | 0) % 2 ? 1 : -0.4);
        const w = wide * (1 - t) ** 0.8 * step + 0.003;
        return [w, w * 0.62];
      },
      sides: 4,
      paint: (t, theta) => mixInk('#12313b', '#69ab93', t ** 1.25 * 0.95 + 0.1 * Math.sin(theta * 2))
    });
  }
  return builder;
};

/** Pushes a flat-made piece onto the curve of the ground. */
const onGround = (p: Vector3) => p.setY(p.y - (p.x * p.x + p.z * p.z) / (2 * PLANET_RADIUS));

export const createRoot = () => {
  const builder = new ToyBuilder();
  const main = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return onGround(V(t * 4.2 - 1.6, -0.16 + (0.19 + 0.08 * Math.sin(t * Math.PI * 2.4)) * Math.sin(Math.PI * Math.min(0.97, 0.03 + t)) ** 0.5, 0.42 * Math.sin(t * 5.2)));
  });
  builder.loft({
    path: main,
    // Both ends go down into the earth: a tip in the air would look like a thorn.
    profile: (t) => {
      const w = Math.min(1, t * 4 + 0.2) ** 0.6 * (1 - t) ** 0.6;
      return [0.05 + 0.16 * w, 0.05 + 0.13 * w];
    },
    sides: 7,
    paint: (t, theta) => mixInk('#25282f', '#5d6062', 0.4 + 0.35 * Math.sin(theta * 3 + t * 5) + t * 0.1),
    depth: V(0, 1, 0)
  });
  for (const [from, x, z] of [[3, 0.9, -0.9], [5, 1.0, 0.8]] as const) {
    const start = main[from];
    builder.loft({
      path: [0, 0.35, 0.7, 1].map((t) => onGround(V(start.x + x * t, start.y * (1 - t) - 0.17 * t, start.z + z * t ** 1.4))),
      profile: (t) => [0.09 * (1 - t) + 0.01, 0.08 * (1 - t) + 0.01],
      sides: 5,
      paint: () => new Color('#4b4f54'),
      depth: V(0, 1, 0)
    });
  }
  return builder;
};

/** A fallen leaf lying on the ground, curled a little, with its middle vein. */
export const createLeaf = () => {
  const builder = new ToyBuilder();
  const half = [0.02, 0.09, 0.13, 0.11, 0.06, 0.01];
  const up = V(0, 1, 0);
  const rows = half.map((w, i) => {
    const x = (i / 5) * 0.5 - 0.25;
    return [-1, 0, 1].map((side) =>
      builder.vertex(V(x, 0.05 + 0.06 * Math.abs(x) + (side ? 0.045 : 0), side * w), up, new Color(side ? '#8a5230' : '#4a2a1a'), [x * 3, side * w * 3])
    );
  });
  for (let i = 0; i < 5; i += 1) {
    for (const s of [0, 1]) {
      const [a, b, c, d] = [rows[i][s], rows[i][s + 1], rows[i + 1][s], rows[i + 1][s + 1]];
      builder.triangle(a, b, c);
      builder.triangle(b, d, c);
    }
  }
  return builder;
};
