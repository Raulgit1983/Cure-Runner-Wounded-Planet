import { Color, Vector3 } from 'three';
import { bow, mixInk, ToyBuilder, type Point } from '../../render/toy';
import { addPuff, fromSheet } from './puff';

/**
 * The three trees of Mateo's sheet. The outlines are traced from it, in its own
 * pixels, so each silhouette is the one he drew. One unit is 102 of his pixels.
 */
const PIXELS = 102;
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Parts the shader moves; see `forestMaterial.ts`. */
export const PART = { still: 0, canopy: 1, mouth: 2 } as const;

const BARK = ['#33251f', '#806250'] as const;
const LIP = '#80656c';

/** Where eyes sit on a tree, in the tree's own space. */
export interface EyeSeat {
  at: Vector3;
  size: number;
  tilt: number;
  /** 0 = the great eye with the blue iris, 1 = one of the small ones in the leaves. */
  kind: 0 | 1;
}
export interface TreeShape {
  builder: ToyBuilder;
  eyes: readonly EyeSeat[];
  /** Middle of the mouth, if it has one. */
  mouth?: Vector3;
  /** Middle and reach of the tree, to know whether it is in the picture. */
  middle: number;
  reach: number;
  ink: number;
}

/** Pencil hues of his canopies: teal, moss on the lit shoulder, blue below. */
const leaves = (height: number) => {
  const [low, teal, moss, blue] = ['#143540', '#3c7c74', '#5a8a62', '#23577a'].map((hex) => new Color(hex));
  return (x: number, y: number) => {
    const up = Math.min(1, Math.max(0, y / height + 0.5));
    const patch = 0.5 + 0.5 * Math.sin(x * 1.9 + 0.7) * Math.cos(y * 2.3 - x * 0.8 + 1);
    return low
      .clone()
      .lerp(teal, 0.18 + up * 0.92)
      .lerp(moss, up * patch * 0.62)
      .lerp(blue, (1 - up) * (1 - patch) * 0.6);
  };
};

const bark = (light = 0) => (t: number, theta: number) =>
  mixInk(BARK[0], BARK[1], 0.42 + 0.34 * Math.sin(theta * 5 + t * 2.4) + 0.12 * Math.sin(theta * 11) + light);

const newBuilder = () => {
  const builder = new ToyBuilder();
  // [how much this point follows the mouth, spare]. Nothing does unless it says so.
  builder.light = [0, 0];
  return builder;
};

/** A dark splintered hole in the bark, like the ones on his two smaller trees. */
const addWound = (builder: ToyBuilder, outline: readonly Point[], front: (x: number, y: number) => number, colour = '#07090f') => {
  const middle: Point = [
    outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
    outline.reduce((sum, [, y]) => sum + y, 0) / outline.length
  ];
  for (const [grow, lift, tone] of [[1.28, 0.02, '#a08a74'], [1, 0.035, colour]] as const) {
    const put = (x: number, y: number) => {
      const at: Point = [middle[0] + (x - middle[0]) * grow, middle[1] + (y - middle[1]) * grow];
      return builder.vertex(V(at[0], at[1], front(...at) + lift), V(0, 0, 1), new Color(tone), at, V(0, 0, 0.01));
    };
    const centre = put(...middle);
    const rim = outline.map(([x, y]) => put(x, y));
    if (outline.reduce((sum, [x, y], i) => sum + x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * y, 0) < 0) rim.reverse();
    rim.forEach((id, i) => builder.triangle(centre, id, rim[(i + 1) % rim.length]));
  }
};

// ---------------------------------------------------------------- great tree
const GREAT_CENTRE: Point = [470, 205];
const GREAT_CANOPY: readonly Point[] = [
  [500, 5], [450, 12], [412, 34], [378, 62], [338, 80], [296, 80], [240, 68], [180, 75], [125, 98], [95, 128], [84, 168],
  [100, 217], [132, 265], [180, 296], [230, 318], [265, 330], [312, 333], [362, 322], [410, 326], [450, 352], [520, 362],
  [590, 356], [640, 378], [682, 378], [722, 360], [758, 324], [796, 296], [842, 262], [857, 232], [836, 208], [802, 186],
  [786, 160], [740, 125], [692, 94], [660, 60], [618, 28], [560, 8]
];
const MOUTH = { y: 2.35, wide: 0.86, high: 0.9 };
const TRUNK = { wide: [1.95, 1.4, 1.14, 1.12, 1.2, 1.75], y: [-0.6, 0.6, 1.5, 2.6, 3.5, 4.5], deep: 0.84 };

const trunkHalf = (y: number) => {
  const { wide, y: at } = TRUNK;
  let i = 0;
  while (i < at.length - 2 && y > at[i + 1]) i += 1;
  return wide[i] + ((wide[i + 1] - wide[i]) * (y - at[i])) / (at[i + 1] - at[i]);
};
/** Front of the great trunk over x, near the mouth. */
const trunkFront = (x: number, y: number) => {
  const half = trunkHalf(y);
  return half * TRUNK.deep * Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
};

/**
 * The mouth: a lip all round, teeth above and below, two long fangs at the top
 * corners, ember light at the bottom. Each point says how much of its height
 * belongs to the opening, and the shader closes the whole of it to a slit.
 */
const addMouth = (builder: ToyBuilder) => {
  const { y, wide, high } = MOUTH;
  builder.bone = PART.mouth;
  const front = (x: number) => trunkFront(Math.min(1, Math.abs(x) / 1.0) * 0.98 * Math.sign(x), y);
  // Soft corners: closer to a pressed block than to a circle.
  const corner = (v: number) => Math.sign(v) * Math.abs(v) ** 0.74;
  const place = (x: number, follow: number, lift: number, up = 0) => {
    builder.light = [follow, 0];
    return V(x, y + up, front(x) + lift);
  };

  // Inside: dark above, a glow at the bottom, as in his coloured sheet.
  const columns = 10;
  const rows = 8;
  const inside: number[] = [];
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c <= columns; c += 1) {
      const theta = Math.PI * (1 - c / columns);
      const x = corner(Math.cos(theta)) * wide;
      const reach = corner(Math.sin(theta)) * high;
      const v = 1 - (2 * r) / rows;
      const low = Math.max(0, -v * 0.62 + 0.38) ** 1.4;
      const at = place(x, v * reach, 0.03);
      builder.glow = low;
      inside.push(builder.vertex(at, V(0, 0, 1), mixInk('#120a0d', '#c8541a', low), [x, v * reach], V(0, 0, 0.01)));
    }
  }
  builder.glow = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const a = r * (columns + 1) + c;
      const b = a + columns + 1;
      builder.triangle(inside[a], inside[b], inside[a + 1]);
      builder.triangle(inside[a + 1], inside[b], inside[b + 1]);
    }
  }

  const tooth = (x: number, half: number, length: number, up: boolean) => {
    const side = up ? 1 : -1;
    const root = side * corner(Math.sqrt(Math.max(0, 1 - (x / wide) ** 2))) * high;
    const [ivory, shade] = [new Color('#ece0c2'), new Color('#b49a78')];
    const ids = ([[-half, 0], [half, 0], [0, -length * side]] as const).map(([dx, dy], i) =>
      builder.vertex(
        place(x + dx, root + dy, i === 2 ? 0.16 : 0.09),
        V(dx * 2, 0, 1).normalize(),
        i === 2 ? ivory : shade,
        [x + dx, root + dy],
        V(0, 0, 0.01)
      )
    );
    const middle = builder.vertex(place(x, root - length * side * 0.2, 0.2), V(0, 0, 1), ivory, [x, root], V(0, 0, 0.01));
    const turn = up ? [ids[0], ids[2], ids[1]] : [ids[0], ids[1], ids[2]];
    for (let i = 0; i < 3; i += 1) builder.triangle(turn[i], turn[(i + 1) % 3], middle);
  };
  for (let i = 0; i < 8; i += 1) {
    const x = -0.63 + i * 0.18;
    const fang = i === 1 || i === 6;
    tooth(x, fang ? 0.13 : 0.092, fang ? 0.66 : 0.24 + (i % 2) * 0.07, true);
    tooth(x + 0.02, 0.092, 0.22 + ((i + 1) % 2) * 0.1, false);
  }

  // The lip goes all the way round, thicker below.
  const around = 26;
  const sides = 5;
  const rings = Array.from({ length: around + 1 }, (_, i) => {
    const theta = (i / around) * Math.PI * 2;
    const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
    const x = corner(cos) * (wide + 0.05);
    const follow = corner(sin) * (high + 0.04);
    const thick = 0.115 + 0.03 * Math.max(0, -sin);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const turn = (k / sides) * Math.PI * 2;
      const [out, forward] = [Math.cos(turn), Math.sin(turn)];
      const at = place(x + cos * out * thick, follow, 0.05 + forward * thick, sin * out * thick);
      const normal = V(cos * out, sin * out, forward).normalize();
      return builder.vertex(at, normal, mixInk('#4b373c', LIP, 0.5 + 0.5 * out + 0.2 * Math.sin(theta * 9)), [theta, out * 0.2]);
    });
  });
  for (let i = 0; i < around; i += 1) {
    for (let k = 0; k < sides; k += 1) {
      const [a, b, c, d] = [rings[i][k], rings[i + 1][k], rings[i][k + 1], rings[i + 1][k + 1]];
      builder.triangle(a, b, c);
      builder.triangle(b, d, c);
    }
  }
  builder.light = [0, 0];
  builder.bone = PART.still;
};

export const createGreatTree = (): TreeShape => {
  const builder = newBuilder();
  const { wide, y, deep } = TRUNK;
  builder.loft({
    path: y.map((height, i) => V([0.12, 0.04, 0, 0, 0.04, 0.1][i], height, 0)),
    profile: (t) => {
      const w = wide[Math.round(t * 5)];
      return [w, w * deep];
    },
    sides: 13,
    paint: bark()
  });
  // Two roots that hold the ground, so the trunk grows out of it.
  for (const [side, z] of [[-1, 0.5], [1, 0.7]] as const) {
    builder.loft({
      path: bow(V(side * 0.7, 1.1, z), V(side * 1.7, 0.5, z + 0.5), V(side * 2.8, -0.7, z + 0.7), 5),
      profile: (t) => [0.5 * (1 - t) + 0.06, 0.4 * (1 - t) + 0.06],
      sides: 6,
      paint: bark(0.05)
    });
  }
  const canopyY = 5.35;
  builder.bone = PART.canopy;
  builder.sway = 1;
  addPuff(builder, {
    outline: fromSheet(GREAT_CANOPY, GREAT_CENTRE, PIXELS),
    depth: 1.75,
    around: 44,
    rings: 5,
    at: V(0, canopyY, -0.1),
    paint: leaves(3.7)
  });
  builder.sway = 0;
  builder.bone = PART.still;
  // The branches that fan out under the leaves, like veins.
  for (const [x, up, z, r] of [
    [-1.7, 5.5, 1.62, 0.2], [-0.95, 6.05, 1.72, 0.17], [-0.2, 6.2, 1.76, 0.18], [0.6, 6.15, 1.74, 0.17], [1.35, 5.75, 1.66, 0.19], [2.0, 5.25, 1.45, 0.16]
  ] as const) {
    builder.loft({
      path: bow(V(x * 0.42, 3.55, 0.82), V(x * 0.55, 4.5, 1.7), V(x, up, z), 5),
      profile: (t) => [r * (1 - t) ** 0.7 + 0.01, r * 0.8 * (1 - t) ** 0.7 + 0.01],
      sides: 5,
      paint: bark(0.02)
    });
  }
  addMouth(builder);
  const seat = (px: number, py: number, z: number, size: number, tilt: number): EyeSeat => ({
    at: V((px - GREAT_CENTRE[0]) / PIXELS, canopyY + (GREAT_CENTRE[1] - py) / PIXELS, z),
    size,
    tilt,
    kind: 1
  });
  return {
    builder,
    // His five small eyes in the leaves, where he drew them.
    eyes: [
      seat(140, 145, 0.95, 0.21, 0.5), seat(300, 292, 0.86, 0.23, 0.1), seat(414, 70, 1.05, 0.22, 0.45),
      seat(690, 150, 1.1, 0.24, 0.12), seat(765, 262, 0.72, 0.19, -0.1)
    ],
    mouth: V(0, MOUTH.y, trunkFront(0, MOUTH.y) + 0.15),
    middle: 4.2,
    reach: 4.7,
    ink: 0.034
  };
};

// ------------------------------------------------------------------ eye tree
const EYE_CENTRE: Point = [915, 172];
const EYE_CANOPY: readonly Point[] = [
  [935, 44], [890, 47], [848, 68], [815, 110], [801, 165], [809, 225], [835, 270], [880, 298], [932, 300], [984, 272],
  [1015, 226], [1030, 166], [1018, 110], [985, 62]
];

export const createEyeTree = (): TreeShape => {
  const builder = newBuilder();
  // Pixels of the sheet, measured from the foot of the trunk.
  const at = (px: number, py: number, z = 0) => V((px - 860) / PIXELS, (640 - py) / PIXELS, z);
  const path = [at(752, 700), at(772, 625), at(812, 545), at(852, 470), at(872, 405), at(846, 345), at(884, 262)];
  const half = [0.86, 0.72, 0.5, 0.42, 0.42, 0.36, 0.26];
  builder.loft({ path, profile: (t) => [half[Math.round(t * 6)], half[Math.round(t * 6)] * 0.82], sides: 9, paint: bark(0.02) });
  // The broken branch that sticks out at the neck.
  builder.loft({
    path: [at(850, 392), at(895, 392, 0.04), at(944, 402, 0.1)],
    profile: (t) => [0.4 * (1 - t) ** 0.9 + 0.005, 0.3 * (1 - t) + 0.005],
    sides: 6,
    paint: bark(0.1)
  });
  const wound = ([[852, 384], [866, 402], [874, 386], [884, 410], [898, 404], [876, 446], [862, 470], [856, 496], [848, 480], [840, 492], [836, 474], [846, 440]] as const).map(
    ([x, y]): Point => {
      const p = at(x, y);
      return [p.x, p.y];
    }
  );
  addWound(builder, wound, () => 0.34);
  const centre = at(...(EYE_CENTRE as [number, number]));
  builder.bone = PART.canopy;
  builder.sway = 1;
  addPuff(builder, {
    outline: fromSheet(EYE_CANOPY, EYE_CENTRE, PIXELS),
    depth: 1.12,
    around: 26,
    rings: 5,
    at: centre,
    paint: leaves(2.6)
  });
  return {
    builder,
    eyes: [{ at: V(centre.x + 0.2, centre.y - 0.36, 0.76), size: 0.66, tilt: 0.14, kind: 0 }],
    middle: 3.4,
    reach: 3.4,
    ink: 0.032
  };
};

// ------------------------------------------------------------- mushroom tree
const MUSHROOM_CENTRE: Point = [145, 384];
const MUSHROOM_CANOPY: readonly Point[] = [
  [170, 305], [110, 312], [65, 335], [35, 365], [20, 402], [26, 440], [60, 465], [100, 463], [130, 442], [150, 412],
  [190, 404], [215, 396], [246, 392], [270, 370], [268, 345], [245, 330], [212, 312]
];

export const createMushroomTree = (): TreeShape => {
  const builder = newBuilder();
  const at = (px: number, py: number, z = 0) => V((px - 190) / PIXELS, (640 - py) / PIXELS, z);
  const half = [0.74, 0.52, 0.34, 0.3, 0.32];
  builder.loft({
    path: [at(268, 700), at(240, 610), at(205, 520), at(176, 440), at(150, 385)],
    profile: (t) => [half[Math.round(t * 4)], half[Math.round(t * 4)] * 0.85],
    sides: 8,
    paint: bark(0.04)
  });
  const wound = ([[156, 480], [172, 488], [180, 466], [190, 482], [206, 484], [204, 498], [212, 512], [192, 504], [180, 514], [172, 502], [160, 498]] as const).map(
    ([x, y]): Point => {
      const p = at(x, y);
      return [p.x, p.y];
    }
  );
  addWound(builder, wound, () => 0.27);
  const centre = at(...(MUSHROOM_CENTRE as [number, number]));
  builder.bone = PART.canopy;
  builder.sway = 1;
  addPuff(builder, {
    outline: fromSheet(MUSHROOM_CANOPY, MUSHROOM_CENTRE, PIXELS),
    depth: 0.92,
    around: 28,
    rings: 4,
    at: centre,
    paint: leaves(1.7)
  });
  return {
    builder,
    eyes: [{ at: V(centre.x - 0.62, centre.y + 0.12, 0.7), size: 0.2, tilt: 0.1, kind: 1 }],
    middle: 2.2,
    reach: 2.4,
    ink: 0.03
  };
};
