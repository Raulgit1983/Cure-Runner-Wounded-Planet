import { Color, Object3D, Vector3 } from 'three';
import { bow, mixInk, TOY_INK, ToyBuilder, type Block, type Point } from '../../render/toy';
import type { HeroPose } from '../poses';

/**
 * What the three share: the pivots they move by, and the few shapes Mateo
 * repeats on all of them. Each one has his own file with his own numbers, read
 * off his drawing: 1 = the height of his body, 0,0 = its middle.
 */
export const BONE = {
  /** On the ground, facing the lens. */
  root: 0,
  /** The bounce and the lean. */
  hop: 1,
  /** Everything squashes about the feet, so he never sinks or floats. */
  body: 2,
  hornL: 3,
  hornR: 4,
  handL: 5,
  handR: 6,
  eye: 7,
  mouth: 8,
  gem: 9
} as const;

/** The yellow of all three: eyes, teeth, horns, brow gem. Nobody else wears it. */
export const YELLOW = '#dbe510';
export const GEM: readonly [string, string, string, string] = ['#f0f838', '#c3cf12', '#dbe51c', '#a3ac12'];

/** Where each pivot sits, body heights from the middle. Left is left in the picture. */
export type Joint = readonly [number, number, number];
export type JointName = Exclude<keyof typeof BONE, 'root' | 'hop' | 'body'>;

export interface HeroModel {
  readonly builder: ToyBuilder;
  readonly body: Block;
  readonly joints: Readonly<Record<JointName, Joint>>;
  /** World units for one body height. */
  readonly size: number;
  /** The light of the finish: which pieces, which colour. */
  readonly lights: ReadonlyArray<{ bone: number; colour: string; strength: number }>;
}

/** The next pieces hang from that pivot. They are still drawn from the middle of the body. */
export const hangFrom = (toy: ToyBuilder, { body, joints }: Pick<HeroModel, 'body' | 'joints'>, name: JointName | 'body') => {
  toy.bone = BONE[name];
  if (name === 'body') toy.origin.set(0, -body.b, 0);
  else toy.origin.set(...joints[name]);
};

/** A soft horn along a bow, thinner towards the tip. */
export const horn = (
  toy: ToyBuilder,
  [from, over, to]: readonly [Vector3, Vector3, Vector3],
  width: number,
  paint: (t: number, theta: number) => Color,
  rings = 9,
  sides = 7
) =>
  toy.loft({
    path: bow(from, over, to, rings),
    profile: (t) => {
      const w = width * (1 - t) ** 0.8;
      return [w, w * 0.85];
    },
    sides,
    paint
  });

/**
 * A soft piece on a straight stem: a fist on its wrist, a mitt. `widths` are
 * its half widths from the stem to the end, where it closes by itself.
 */
export const knob = (
  toy: ToyBuilder,
  from: Vector3,
  to: Vector3,
  widths: readonly number[],
  paint: (t: number, theta: number) => Color,
  sides = 7
) =>
  toy.loft({
    path: [...widths, 0].map((_, i) => from.clone().lerp(to, Math.sin((i / widths.length) * Math.PI * 0.5))),
    profile: (t) => {
      const w = widths[Math.round(t * widths.length)] ?? 0;
      return [w, w];
    },
    sides,
    paint
  });

export const at = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/**
 * A paint that also marks the piece as one that can light up. The ink border
 * under it is laid first and stays dark.
 */
export const canLight = (toy: ToyBuilder, paint: (p: Vector3) => Color) => (p: Vector3) => {
  toy.glow = 1;
  return paint(p);
};

/** Olive below on the left, bright above: how he shades every yellow piece. */
export const shaded = ({ x, y }: { x: number; y: number }, reach = 0.12) => (p: Vector3) =>
  mixInk('#a3b00f', '#e9f31d', 0.62 + ((p.y - y) * 0.8 + (p.x - x) * 0.45) / (reach * 2));

/** A line of his marker: it lands with a point, is pressed in the middle and leaves with a point. */
export const swell = (half: number) => (t: number) => 0.003 + half * Math.sin(Math.PI * t) ** 0.55;
/** The same, pressed at the start and let go little by little. */
export const taper = (half: number) => (t: number) => 0.003 + half * Math.min(1, t * 9) * (1 - t) ** 0.6;

/**
 * A round line through the points, every `step` or closer. A point written
 * twice is a corner. `closed`: an outline, without repeating the first point.
 */
export const drawn = (points: readonly Point[], step = 0.06, closed = true): Point[] => {
  const count = points.length;
  const pick = (i: number) => (closed ? points[(i + count) % count] : points[Math.min(count - 1, Math.max(0, i))]);
  const line: Point[] = [];
  for (let i = 0; i < (closed ? count : count - 1); i += 1) {
    const [before, from, to, after] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length === 0) continue;
    const parts = Math.ceil(length / step);
    for (let j = 0; j < parts; j += 1) {
      const t = j / parts;
      const through = (k: 0 | 1) =>
        from[k] +
        0.5 * t * (to[k] - before[k] + t * (2 * before[k] - 5 * from[k] + 4 * to[k] - after[k] + t * (3 * (from[k] - to[k]) + after[k] - before[k])));
      line.push([through(0), through(1)]);
    }
  }
  if (!closed) line.push(points[count - 1]);
  return line;
};

/** The stone on his brow, inside its own ink line like everything Mateo cut out. */
export const browGem = (toy: ToyBuilder, body: Block, [x, y]: Point, halfWidth: number, halfHeight: number, depth: number) => {
  const [w, h] = [halfWidth + 0.018, halfHeight + 0.028];
  // Above the top of the head there is no skin to draw on: there the outline does it.
  const top = Math.min(y + h, body.b * 0.94);
  // Narrower there: the stone leans out over it.
  const half = Math.max(w * (1 - (top - y - 0.02) / h) * 0.7, 0.004);
  const around: Point[] = [[x - w, y + 0.02], [x - w / 2, y - h / 2], [x, y - h], [x + w / 2, y - h / 2], [x + w, y + 0.02], [x + half, top], [x - half, top]];
  toy.sticker(body, around, TOY_INK, { lift: 0.016, border: 0, middle: [x, y] });
  toy.glow = 1;
  toy.gem(body, [x, y], halfWidth, halfHeight, depth, GEM);
  toy.glow = 0;
};

export const oval = (x: number, y: number, halfWidth: number, halfHeight: number, points = 12): Point[] =>
  Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * Math.PI * 2;
    return [x + Math.cos(angle) * halfWidth, y + Math.sin(angle) * halfHeight];
  });

/** A colour that runs across the body the way his pencil did. */
export const washed = (dark: string, middle: string, light: string, along: (p: Vector3) => number) => (p: Vector3) => {
  const t = along(p);
  return t < 0.5 ? mixInk(dark, middle, t * 2) : mixInk(middle, light, t * 2 - 1);
};

export interface HeroRig {
  readonly bones: readonly Object3D[];
  /** Puts one pose on the pivots. `scale` grows from the feet. */
  apply(pose: Readonly<HeroPose>, height: number, scale: number, lens: number, tilt: number): void;
}

/** Flatter than any pose: a body of no height would be endlessly wide. */
const FLATTEST = 0.05;
/** From the shoulder to the cheek, body heights. */
const CHEEK = { x: 0.13, y: 0.05, z: 0.62 };

/** `ground` is the height of the track inside the actor's node. */
export const createHeroRig = ({ joints, size, body: { b: feet } }: HeroModel, ground: number): HeroRig => {
  const pivot = (parent: Object3D | null) => {
    const bone = new Object3D();
    parent?.add(bone);
    return bone;
  };
  const root = pivot(null);
  const hop = pivot(root);
  const body = pivot(hop);
  // Joints are measured from the middle of the body, pivots from the feet.
  const joint = (name: JointName) => {
    const bone = pivot(body);
    const [x, y, z] = joints[name];
    bone.position.set(x, y + feet, z);
    return bone;
  };
  const hornL = joint('hornL');
  const hornR = joint('hornR');
  const handL = joint('handL');
  const handR = joint('handR');
  const eye = joint('eye');
  const mouth = joint('mouth');
  const gem = joint('gem');
  const [handX, handY, handZ] = joints.handL;
  for (const bone of [hornL, hornR, handL, handR]) bone.rotation.order = 'ZXY';
  // Turn first, tilt towards the lens after.
  body.rotation.order = 'XYZ';

  return {
    bones: [root, hop, body, hornL, hornR, handL, handR, eye, mouth, gem],
    apply(pose, height, scale, lens, tilt) {
      const unit = size * scale;
      root.position.set(0, ground + height * scale, 0);
      root.rotation.y = lens;
      root.scale.setScalar(unit);

      // Leaning tips him about his feet, rolling turns him about his middle.
      const { lean, roll } = pose;
      const stretch = pose.stretch > FLATTEST ? pose.stretch : FLATTEST;
      const middle = feet * stretch;
      hop.rotation.z = -(lean + roll);
      const outOfTheWay = Math.abs(Math.sin(lean)) * 0.12;
      hop.position.set(
        -Math.sin(roll) * middle * Math.cos(lean),
        pose.hop / size + outOfTheWay + (1 - Math.cos(roll)) * middle,
        0
      );
      const wide = 1 / Math.sqrt(stretch);
      body.scale.set(wide, stretch, wide);
      body.rotation.y = pose.turn;
      body.rotation.x = -tilt;

      // The horns take only half of the squash, or they would look melted.
      hornL.scale.y = hornR.scale.y = wide;
      hornL.rotation.z = pose.hornsOpen - pose.hornsLag;
      hornR.rotation.z = -pose.hornsOpen - pose.hornsLag;
      hornL.rotation.x = hornR.rotation.x = -pose.hornsBack;
      handL.scale.y = handR.scale.y = wide;
      handL.rotation.z = -pose.handL;
      handR.rotation.z = pose.handR;
      handL.rotation.y = pose.reachL;
      handR.rotation.y = -pose.reachR;
      // To his cheek: round the edge of the body and onto the front of it.
      handL.position.set(
        handX + CHEEK.x * pose.cheek - Math.sin(pose.cheek * Math.PI) * 0.08,
        handY + feet + CHEEK.y * pose.cheek,
        handZ + CHEEK.z * pose.cheek
      );
      eye.scale.y = pose.eye;
      mouth.scale.y = pose.mouth;
      gem.rotation.z = -pose.gem;
    }
  };
};
