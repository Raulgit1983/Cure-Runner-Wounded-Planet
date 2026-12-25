import { bow, mixInk, type Block } from '../../../render/toy';
import { addCrack, at, pivot, POINT, strike, swing, type Creature } from './creature';

const LOW = '#1b2128';
const HIGH = '#59616c';
const MOUND: Block = { a: 0.6, b: 0.32, c: 0.42, n: 2.4 };
/** Turned to the runner, who sees it from ahead and a little to the side. */
const TURN = -0.62;

/** Low and narrow: a heap of dark mud with three horns, awake under its brow. */
export const createSludge = (): Creature => {
  const root = pivot(null);
  const mound = pivot(root);
  const heap = pivot(mound, at(0, 0.14, 0));
  const lumps = [pivot(mound), pivot(mound), pivot(mound)];
  return {
    bones: [root, heap, ...lumps],
    build(builder) {
      builder.bone = 0;
      addCrack(builder, 0.98, 21, 0.35);
      builder.bone = 1;
      builder.sway = 0;
      builder.block(MOUND, 4, (p) => mixInk(LOW, HIGH, p.y * 1.7 + 0.35));
      // Two slanted slits under a brow: it watches, but it does not chase.
      builder.glow = 1;
      builder.patch(MOUND, [[-0.34, 0.1], [-0.13, 0.03], [-0.15, -0.045], [-0.3, 0.0]], '#ff7b72', 0.03, 0.022);
      builder.patch(MOUND, [[0.1, 0.03], [0.31, 0.11], [0.28, 0.0], [0.13, -0.045]], '#ff7b72', 0.03, 0.022);
      builder.glow = 0;
      builder.sway = 1;
      const horns = [[-0.33, 0.66, -0.12, 0.17], [0.02, 0.98, 0.04, 0.2], [0.35, 0.62, 0.13, 0.16]] as const;
      horns.forEach(([x, top, lean, thick], i) => {
        builder.bone = 2 + i;
        builder.loft({
          path: bow(at(x, 0.22, 0), at(x, top * 0.75, 0), at(x + lean, top, 0.02), 5),
          profile: (t) => {
            const half = t === 1 ? POINT : thick * (1 - t) ** 0.6;
            return [half, half];
          },
          sides: 6,
          paint: (t) => mixInk('#343c45', HIGH, t)
        });
      });
      builder.sway = 0;
    },
    move({ beats, life, crumpled, calmed, home }) {
      const there = 1 - home;
      const press = strike(beats) * 0.1 * life;
      // It sits down on every beat, and spreads when somebody runs through it.
      const tall = Math.max(0.001, there * (1.04 - press - crumpled * 0.66 - calmed * 0.16));
      const wide = there * (1 + press * 0.6 + crumpled * 0.3 + calmed * 0.06);
      mound.rotation.y = TURN;
      mound.scale.set(wide, tall, wide);
      for (let i = 0; i < lumps.length; i += 1) {
        lumps[i].rotation.z = swing(beats - i * 0.35) * 0.07 * life;
        lumps[i].scale.y = 1 + 0.08 * strike(beats - 0.25 * (i + 1)) * life;
      }
    }
  };
};
