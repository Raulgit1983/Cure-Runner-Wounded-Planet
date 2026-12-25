import { bow, mixInk, type ToyBuilder } from '../../../render/toy';
import { addCrack, at, pivot, POINT, strike, swing, type Creature } from './creature';

const DARK = '#2c1a36';
const BODY = '#6a3560';

/** One crooked thorn: thick foot, bent point, ember at the tip. */
export const addThorn = (
  builder: ToyBuilder,
  [x, y, z]: readonly [number, number, number],
  lean: number,
  depth: number,
  long: number,
  thick: number,
  rings = 5
) => {
  builder.sway = 1;
  const foot = at(x, y, z);
  const tip = at(x + Math.sin(lean) * long, y + Math.cos(lean) * long, z + depth * long);
  // It leaves the ground upright and bends on the way.
  const over = at(x + Math.sin(lean) * long * 0.22, y + long * 0.62, z + depth * long * 0.2);
  builder.loft({
    path: bow(foot, over, tip, rings),
    profile: (t) => {
      const half = t === 1 ? POINT : thick * (1 - t) ** 0.72;
      return [half, half * 0.82];
    },
    sides: 6,
    paint: (t) => mixInk(DARK, BODY, t * 1.6 + 0.1)
  });
  builder.sway = 0;
};

/** Low and narrow: a tuft of thorns that has pushed up through the crust. */
export const createThorns = (): Creature => {
  const root = pivot(null);
  const middle = pivot(root);
  const outer = pivot(root);
  return {
    bones: [root, middle, outer],
    build(builder) {
      builder.bone = 0;
      addCrack(builder, 0.74, 5, 1);
      builder.bone = 1;
      addThorn(builder, [0.02, -0.06, 0], 0.04, 0.02, 1.13, 0.2);
      addThorn(builder, [-0.12, -0.06, 0.26], -0.2, 0.2, 0.7, 0.14, 4);
      addThorn(builder, [0.16, -0.06, -0.26], 0.16, -0.2, 0.78, 0.145, 4);
      builder.bone = 2;
      addThorn(builder, [-0.26, -0.06, 0.04], -0.4, 0.08, 0.86, 0.165);
      addThorn(builder, [0.29, -0.06, 0.1], 0.42, 0.1, 0.84, 0.165);
      addThorn(builder, [-0.42, -0.05, -0.12], -0.72, -0.05, 0.5, 0.115, 4);
    },
    move({ beats, life, crumpled, home, id }) {
      if (id % 2) root.rotateY(0.5);
      const flat = 1 - crumpled * 0.76;
      const there = 1 - home;
      // They stretch in turns: the tall ones on the beat, the others after it.
      middle.scale.set(there, Math.max(0.001, there * flat * (0.97 + 0.07 * strike(beats) * life)), there);
      outer.scale.set(there, Math.max(0.001, there * flat * (0.97 + 0.07 * strike(beats + 0.5) * life)), there);
      middle.rotation.z = swing(beats) * 0.025 * life + crumpled * 0.25;
      outer.rotation.z = -swing(beats) * 0.02 * life - crumpled * 0.2;
    }
  };
};

/** Low and wide: two roots knotted over the path, with thorns on their backs. */
export const createSnag = (): Creature => {
  const root = pivot(null);
  const knot = pivot(root);
  const thorns = pivot(knot);
  const arch = (builder: ToyBuilder, reach: number, rise: number, thick: number, depth: number, twist: number) =>
    builder.loft({
      path: Array.from({ length: 10 }, (_, i) => {
        const angle = (Math.PI * i) / 9;
        return at(-Math.cos(angle) * reach, Math.sin(angle) * rise - 0.08, depth + Math.sin(angle * 2 + twist) * 0.13);
      }),
      profile: (t) => {
        const half = thick * (0.78 + 0.34 * Math.sin(Math.PI * t));
        return [half, half];
      },
      sides: 6,
      paint: (t, theta) => mixInk(DARK, BODY, 0.2 + 0.4 * Math.sin(Math.PI * t) + 0.2 * Math.sin(theta))
    });
  return {
    bones: [root, knot, thorns],
    build(builder) {
      builder.bone = 0;
      addCrack(builder, 0.98, 8, 1);
      builder.bone = 1;
      builder.sway = 0;
      arch(builder, 0.66, 0.52, 0.135, 0.1, 0.4);
      arch(builder, 0.52, 0.36, 0.115, -0.17, 2.6);
      builder.bone = 2;
      addThorn(builder, [-0.38, 0.32, 0.08], -0.5, 0.1, 0.52, 0.12, 4);
      addThorn(builder, [-0.08, 0.42, 0.08], -0.08, 0, 0.66, 0.14, 4);
      addThorn(builder, [0.25, 0.38, 0.06], 0.32, -0.08, 0.6, 0.13, 4);
      addThorn(builder, [0.52, 0.16, 0.08], 0.85, 0.1, 0.44, 0.11, 4);
      addThorn(builder, [-0.58, 0.1, 0.02], -0.95, 0.1, 0.42, 0.105, 4);
    },
    move({ beats, life, crumpled, home, id }) {
      if (id % 2) root.rotateY(Math.PI);
      const there = 1 - home;
      const flat = 1 - crumpled * 0.68;
      knot.scale.set(there, Math.max(0.001, there * flat * (0.98 + 0.05 * strike(beats) * life)), there);
      thorns.scale.y = 1 + 0.09 * strike(beats) * life;
      thorns.rotation.z = swing(beats) * 0.03 * life;
    }
  };
};
