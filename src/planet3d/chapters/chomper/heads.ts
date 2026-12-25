import { Color, Object3D, Vector3 } from 'three';
import type { Kit } from '../../contracts';
import { bow, createToy, mixInk, ToyBuilder, type Point, type Toy } from '../../render/toy';

/**
 * The two heads, never alike. Red: a flower of three jaws, teal and scaled
 * outside, red inside, around a grey ball. Gold: three claws like sickles, the
 * middle one a closed loop. Both face +z; their proportions come from the
 * drawing (`chomperArt.ts`, 89 pixels per unit).
 */
export interface ChomperHead {
  readonly toy: Toy;
  /** Stands where the neck ends; +z is where it looks. */
  readonly root: Object3D;
  /** 0 = shut, 1 = open as drawn. */
  open: number;
  /** What it watches, -1..1 across and up. */
  gazeX: number;
  gazeY: number;
  pose(): void;
}

const GOLD_DEEP = '#a8842a';
const GOLD_LIGHT = '#eac650';
const FANG = '#d9b53c';
const FANG_TIP = '#f7e59a';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** A curved tooth: from its root, over a point, to its tip. */
const fang = (builder: ToyBuilder, from: Vector3, over: Vector3, to: Vector3, width: number, parts = 4) =>
  builder.loft({
    path: bow(from, over, to, parts),
    profile: (t) => [t > 0.98 ? 0.005 : width * (1 - t * 0.72), t > 0.98 ? 0.005 : width * 0.72 * (1 - t * 0.72)],
    sides: 5,
    paint: (t) => mixInk(FANG, FANG_TIP, t * 1.1),
    depth: v(0.05, 0.02, 1)
  });

const along = (values: readonly number[], t: number) => {
  const f = t * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(f));
  return values[i] + (values[i + 1] - values[i]) * (f - i);
};

interface JawPlan {
  /** Where it points when open: turn from straight up. */
  turn: number;
  length: number;
  width: number;
  /** The edge with the long fangs, -1 or 1. */
  fangs: number;
  longFangs: number;
  /** Teeth lying across the red, as he drew them. */
  stripes: number;
}
const JAWS: readonly JawPlan[] = [
  { turn: 0.34, length: 1.34, width: 0.42, fangs: -1, longFangs: 5, stripes: 6 },
  { turn: -2.2, length: 1.0, width: 0.42, fangs: 1, longFangs: 3, stripes: 4 },
  { turn: 2.5, length: 1.14, width: 0.4, fangs: 1, longFangs: 4, stripes: 5 }
];

const buildJaw = (builder: ToyBuilder, { length, width, fangs, longFangs, stripes }: JawPlan) => {
  const wide = [0.5, 0.86, 1, 0.98, 0.84, 0.52, 0.02];
  const cup = [0, -0.07, -0.08, -0.05, 0.03, 0.14, 0.24];
  const thick = [0.13, 0.17, 0.18, 0.17, 0.14, 0.09, 0.01];
  const spine = (t: number) => v(0, t * length, along(cup, t) * length);
  // The shell: scales outside, as on the body.
  builder.loft({
    path: Array.from({ length: 8 }, (_, i) => spine(i / 7)),
    profile: (t) => [along(wide, t) * width, along(thick, t)],
    sides: 12,
    paint: (t, theta) => mixInk('#1b6f73', '#46aaa2', 0.45 + 0.35 * Math.cos(theta * 2) + (Math.round(t * 7) % 2) * 0.16)
  });
  // The red inside, a cushion standing a little above the shell.
  builder.loft({
    path: Array.from({ length: 7 }, (_, i) => spine(0.02 + (i / 6) * 0.93).add(v(0, 0, 0.1))),
    profile: (t) => [along([0.42, 0.72, 0.82, 0.8, 0.66, 0.36, 0.02], t) * width, along([0.08, 0.1, 0.11, 0.11, 0.1, 0.07, 0.01], t)],
    sides: 10,
    paint: (t, theta) => mixInk('#8f1420', '#dc3230', 0.35 + 0.6 * Math.max(0, Math.sin(theta)) - Math.abs(t - 0.5) * 0.35)
  });
  const surface = (t: number, side: number) => spine(t).add(v(side * width * along([0.42, 0.72, 0.82, 0.8, 0.66, 0.36, 0.02], t), 0, 0.17));
  for (let i = 0; i < stripes; i += 1) {
    const t = 0.2 + (0.62 * i) / Math.max(1, stripes - 1);
    const side = i % 2 === 0 ? 1 : -1;
    const from = surface(t, side * 0.92);
    fang(builder, from, surface(t + 0.03, side * 0.4).add(v(0, 0, 0.13)), surface(t - 0.02, -side * 0.12).add(v(0, 0, 0.06)), 0.062, 3);
  }
  for (let i = 0; i < longFangs; i += 1) {
    const t = 0.3 + (0.52 * i) / Math.max(1, longFangs - 1);
    const from = spine(t).add(v(fangs * width * along(wide, t) * 0.86, 0, 0.1));
    const reach = 0.26 + 0.12 * (i / longFangs);
    fang(builder, from, from.clone().add(v(fangs * 0.2, 0.04, 0.12)), from.clone().add(v(fangs * reach, -0.1, 0.26)), 0.078);
  }
  for (const t of [0.36, 0.6]) {
    const from = spine(t).add(v(-fangs * width * along(wide, t) * 0.86, 0, 0.1));
    fang(builder, from, from.clone().add(v(-fangs * 0.09, 0.02, 0.12)), from.clone().add(v(-fangs * 0.1, -0.04, 0.24)), 0.06, 3);
  }
  // The largest one hooks over the tip.
  const tip = spine(0.9).add(v(0, 0, 0.06));
  fang(builder, tip, tip.clone().add(v(fangs * 0.06, 0.22, 0.12)), tip.clone().add(v(fangs * 0.22, 0.12, 0.44)), 0.115);
};

export const createRedHead = (kit: Kit): ChomperHead => {
  const root = new Object3D();
  root.scale.setScalar(1.06);
  const hinges = JAWS.map(({ turn }) => {
    const arm = new Object3D();
    arm.rotation.z = turn;
    const hinge = new Object3D();
    hinge.position.y = 0.13;
    arm.add(hinge);
    root.add(arm);
    return hinge;
  });
  const gaze = new Object3D();
  root.add(gaze);

  const builder = new ToyBuilder();
  builder.glow = 1;
  // The throat: closes the neck behind the jaws.
  builder.block({ a: 0.31, b: 0.31, c: 0.34, n: 2.6 }, 3, () => new Color('#237c7f'), v(0, 0, -0.2));
  const ball = { a: 0.25, b: 0.25, c: 0.22, n: 2.1 };
  builder.block(ball, 4, (p) => mixInk('#6f6e70', '#b5b3b0', 0.5 + p.y * 1.8), v(0, 0, 0.16));
  JAWS.forEach((plan, i) => {
    builder.bone = i + 1;
    buildJaw(builder, plan);
  });
  // He scribbled the ball round and round: that swirl is what looks at us.
  builder.bone = JAWS.length + 1;
  const swirl: Point[] = Array.from({ length: 22 }, (_, i) => {
    const angle = i * 0.62;
    const r = 0.015 + i * 0.0052;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });
  builder.stroke(ball, swirl, (t) => 0.013 + 0.006 * Math.sin(t * Math.PI), '#1f2026', 0.014);

  const toy = createToy(kit, builder, { bones: [root, ...hinges, gaze], thickness: 0.026, marks: 0.8, ink: '#050b14' });
  toy.node.add(root);
  const head: ChomperHead = {
    toy, root, open: 1, gazeX: 0, gazeY: 0,
    pose() {
      hinges.forEach((hinge, i) => {
        // Not quite together: three jaws, not a machine.
        hinge.rotation.x = 1.28 - head.open * (1.2 - i * 0.05);
      });
      gaze.position.set(head.gazeX * 0.07, head.gazeY * 0.07, 0.16 - Math.hypot(head.gazeX, head.gazeY) * 0.012);
      toy.pose();
    }
  };
  return head;
};

/** One sickle in the plane the head looks along: points are (forward, up). */
const sickle = (builder: ToyBuilder, line: readonly Point[], width: readonly number[], teeth: readonly number[], inside: number) => {
  const path = line.map(([forward, up]) => v(0, up, forward));
  builder.loft({
    path,
    profile: (t) => [along(width, t), 0.03 + 0.075 * along([1, 1.15, 1, 0.7, 0], t)],
    sides: 8,
    paint: (t, theta) => mixInk(GOLD_DEEP, GOLD_LIGHT, 0.35 + t * 0.35 + 0.35 * Math.cos(theta) * inside),
    depth: v(1, 0, 0)
  });
  for (const t of teeth) {
    const f = t * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(f));
    const at = path[i].clone().lerp(path[i + 1], f - i);
    const way = path[i + 1].clone().sub(path[i]).normalize();
    // Square to the claw, towards its hollow side, and swept forward.
    const into = v(1, 0, 0).cross(way).multiplyScalar(inside);
    const from = at.clone().addScaledVector(into, along(width, t) * 0.7);
    builder.loft({
      path: [from, from.clone().addScaledVector(into, 0.09).addScaledVector(way, 0.03), from.clone().addScaledVector(into, 0.19).addScaledVector(way, 0.14)],
      profile: (s) => [s > 0.9 ? 0.005 : 0.085 - s * 0.05, s > 0.9 ? 0.005 : 0.05],
      sides: 4,
      paint: (s) => mixInk(FANG, FANG_TIP, s),
      depth: v(1, 0, 0)
    });
  }
};

export const createGoldHead = (kit: Kit): ChomperHead => {
  const root = new Object3D();
  root.scale.setScalar(1.02);
  const upper = new Object3D();
  const middle = new Object3D();
  const lower = new Object3D();
  root.add(upper, middle, lower);

  const builder = new ToyBuilder();
  builder.glow = 1;
  builder.block({ a: 0.24, b: 0.25, c: 0.3, n: 2.6 }, 3, () => new Color('#237c7f'), v(0, 0, -0.16));
  builder.block({ a: 0.18, b: 0.19, c: 0.16, n: 2.4 }, 3, (p) => mixInk('#8a6b22', '#c9a43a', 0.5 + p.y * 2), v(0, 0.02, 0.08));
  builder.bone = 1;
  sickle(builder, [[0.02, 0.08], [-0.12, 0.38], [-0.17, 0.7], [-0.03, 1.0], [0.26, 1.1], [0.55, 0.98], [0.7, 0.76]], [0.08, 0.14, 0.165, 0.145, 0.085, 0.005], [0.4, 0.55, 0.7], 1);
  builder.bone = 2;
  // The loop: two thin sickles that meet at the tip, hollow between them.
  sickle(builder, [[0.08, 0.05], [0.24, 0.34], [0.52, 0.55], [0.82, 0.63], [1.18, 0.56]], [0.07, 0.1, 0.11, 0.085, 0.005], [0.42, 0.62], 1);
  sickle(builder, [[0.1, 0.0], [0.34, -0.03], [0.62, 0.1], [0.84, 0.32], [1.0, 0.54]], [0.05, 0.07, 0.08, 0.065, 0.005], [0.45, 0.7], -1);
  builder.bone = 3;
  sickle(builder, [[0.02, -0.04], [0.02, -0.34], [0.2, -0.62], [0.5, -0.72], [0.78, -0.58], [0.93, -0.32], [0.92, -0.04]], [0.07, 0.13, 0.16, 0.145, 0.09, 0.005], [0.42, 0.58, 0.74], -1);

  const toy = createToy(kit, builder, { bones: [root, upper, middle, lower], thickness: 0.026, marks: 0.8, ink: '#050b14' });
  toy.node.add(root);
  const head: ChomperHead = {
    toy, root, open: 1, gazeX: 0, gazeY: 0,
    pose() {
      const shut = 1 - head.open;
      upper.rotation.x = shut * 0.62 - 0.05;
      middle.rotation.x = head.gazeY * -0.12;
      lower.rotation.x = shut * -0.5;
      toy.pose();
    }
  };
  return head;
};
