import { Matrix4 } from 'three';
import { bow, mixInk, type ToyBuilder } from '../../../render/toy';
import { clamp01, smoothstep } from '../../../core/random';
import { addCrack, at, pivot, POINT, strike, swing, type Creature } from './creature';

const DARK = '#1f2933';
const COAT = '#6a7c8b';
const BONE = '#ece0d6';
const CORAL = '#ff7b72';
/** Half height and half width of the head, from the neck to the nose. */
const HEAD: ReadonlyArray<readonly [number, number]> = [[0.13, 0.12], [0.21, 0.21], [0.2, 0.215], [0.125, 0.14], [0.105, 0.115], [0.075, 0.085], [0.03, 0.035]];
type Place = readonly [number, number, number];
/** Height of his back bone. Low and broad, or he would look like a colt. */
const HIGH = 0.4;

/**
 * Low and wide: a scrap-metal dog that guards the path. He faces whoever comes,
 * treads on the beat and lays his ears back just before he is jumped over. He
 * never leaps: to go over him is always the same jump. After it he wags.
 */
export const createHound = (): Creature => {
  const root = pivot(null);
  const body = pivot(root, at(0, HIGH, 0));
  const head = pivot(body, at(-0.36, 0.13, 0));
  const ears = pivot(head, at(0.03, 0.15, 0));
  const tail = pivot(body, at(0.42, 0.06, 0));
  /** Trot pairs: one front and the opposite back leg. */
  const pairs = [pivot(root), pivot(root)];

  const leg = (builder: ToyBuilder, x: number, z: number) =>
    builder.loft({
      path: [at(x + 0.01, 0.52, z * 0.7), at(x + 0.02, 0.42, z), at(x + 0.04, 0.2, z), at(x, 0.1, z), at(x - 0.06, -0.02, z)],
      profile: (t) => (t < 0.1 ? [0.05, 0.04] : t < 0.3 ? [0.15, 0.1] : t < 0.6 ? [0.085, 0.08] : t < 0.8 ? [0.105, 0.095] : [0.15, 0.115]),
      sides: 5,
      paint: (t) => mixInk(COAT, DARK, t * 2)
    });
  const spike = (builder: ToyBuilder, from: Place, to: Place, thick: number, ember: number) => {
    builder.sway = ember;
    const [foot, tip] = [at(...from), at(...to)];
    builder.loft({
      path: bow(foot, foot.clone().lerp(tip, 0.5).add(at(-0.03, 0.03, 0)), tip, 3),
      profile: (t) => (t === 1 ? [POINT, POINT] : [thick * (1 - t * 0.7), thick * (1 - t * 0.7) * 0.7]),
      sides: 4,
      paint: (t) => mixInk(DARK, COAT, 0.3 + t * 0.7)
    });
    builder.sway = 0;
  };

  return {
    bones: [root, body, head, ears, tail, ...pairs],
    build(builder) {
      builder.bone = 0;
      addCrack(builder, 0.9, 34, 0.35);
      builder.bone = 1;
      // Heavy in the shoulders, thin in the loins: a dog that has been hungry.
      builder.loft({
        path: [at(0.47, 0.04, 0), at(0.4, 0.05, 0), at(0.14, 0.05, 0), at(-0.18, 0.08, 0), at(-0.4, 0.13, 0), at(-0.47, 0.14, 0)],
        profile: (t) => (t < 0.1 ? [0.07, 0.07] : t < 0.3 ? [0.19, 0.17] : t < 0.5 ? [0.17, 0.16] : t < 0.7 ? [0.26, 0.24] : t < 0.9 ? [0.23, 0.2] : [0.08, 0.08]),
        sides: 7,
        depth: at(0, 0, 1),
        paint: (_, theta) => mixInk(DARK, COAT, 0.5 + 0.5 * Math.sin(theta))
      });
      spike(builder, [-0.16, 0.26, 0], [-0.04, 0.58, 0], 0.11, 1);
      spike(builder, [0.08, 0.2, 0], [0.2, 0.46, 0], 0.09, 1);
      spike(builder, [0.28, 0.17, 0], [0.38, 0.36, 0], 0.07, 1);

      builder.bone = 2;
      // A broad forehead, a step down, a short blunt muzzle: a dog, not a wolf from a tale.
      builder.loft({
        path: [at(0.18, -0.02, 0), at(0.08, 0.05, 0), at(-0.08, 0.07, 0), at(-0.17, 0.02, 0), at(-0.32, -0.01, 0), at(-0.41, -0.02, 0), at(-0.45, -0.02, 0)],
        profile: (t) => HEAD[Math.round(t * 6)],
        sides: 7,
        depth: at(0, 0, 1),
        paint: (t, theta) => mixInk(DARK, COAT, 0.5 + 0.5 * Math.sin(theta) - (t > 0.9 ? 0.6 : 0))
      });
      // The jaw hangs a little open, with a row of teeth like Mateo's.
      builder.loft({
        path: [at(0, -0.14, 0), at(-0.18, -0.21, 0), at(-0.38, -0.21, 0)],
        profile: (t) => (t < 0.3 ? [0.05, 0.1] : t < 0.8 ? [0.045, 0.085] : [POINT, POINT]),
        sides: 5,
        depth: at(0, 0, 1),
        paint: DARK
      });
      for (const x of [-0.38, -0.29, -0.2]) {
        builder.loft({
          path: [at(x, -0.06, 0.09 + (x + 0.38) * 0.3), at(x, -0.17, 0.1 + (x + 0.38) * 0.3)],
          profile: (t) => (t === 1 ? [POINT, POINT] : [0.042, 0.022]),
          sides: 3,
          paint: BONE
        });
      }
      builder.glow = 1;
      for (const side of [1, -1]) {
        builder.block({ a: 0.078, b: 0.046, c: 0.035, n: 2 }, 2, CORAL, at(-0.1, 0.1, 0.19 * side), new Matrix4().makeRotationZ(0.42));
      }
      builder.glow = 0;
      // The brow comes down over it: that is what makes him a guard.
      for (const side of [1, -1]) spike(builder, [0.03, 0.2, 0.175 * side], [-0.21, 0.1, 0.17 * side], 0.05, 0);

      builder.bone = 3;
      spike(builder, [0, -0.02, 0.13], [0.07, 0.27, 0.2], 0.105, 0);
      spike(builder, [0, -0.02, -0.13], [0.07, 0.27, -0.2], 0.105, 0);
      builder.bone = 4;
      spike(builder, [-0.05, -0.03, 0], [0.33, 0.26, 0], 0.085, 1);
      builder.bone = 5;
      leg(builder, -0.28, 0.15);
      leg(builder, 0.3, -0.13);
      builder.bone = 6;
      leg(builder, -0.28, -0.15);
      leg(builder, 0.3, 0.13);
    },
    move({ beats, near, life, crumpled, calmed, id }) {
      head.scale.setScalar(1.2);
      // Turned a little across the path, so we see his flank and not only his nose.
      root.rotateY(id % 2 ? -0.38 : -0.24);
      const step = beats * Math.PI;
      const down = crumpled * 0.24 + calmed * 0.07;
      body.position.y = HIGH - down + Math.abs(Math.sin(step)) * 0.025 * life;
      body.rotation.z = crumpled * 0.1;
      for (let i = 0; i < pairs.length; i += 1) {
        pairs[i].position.y = Math.max(0, Math.sin(step + i * Math.PI)) * 0.09 * life * (1 - crumpled) * (1 - calmed);
        pairs[i].scale.y = 1 - down * 1.6;
      }
      // Watching, and then flat: he knows somebody is about to fly over him.
      const duck = near > -0.4 ? smoothstep(0.95, 0.35, near) : 1 - clamp01((-near - 0.4) * 2);
      head.rotation.z = -swing(beats) * 0.05 * life + duck * 0.2 - crumpled * 0.2;
      ears.rotation.z = -duck * 0.95 - crumpled * 1.1 - strike(beats) * 0.12 * life;
      tail.rotation.z = swing(beats * 2) * 0.09 * life - crumpled * 0.7;
      tail.rotation.y = Math.sin(beats * Math.PI * 2) * 0.6 * calmed * life;
    }
  };
};
