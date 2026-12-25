import { bow, mixInk, type Block } from '../../../render/toy';
import { at, pivot, POINT, strike, swing, type Creature } from './creature';

const IRON = '#39424a';
const IRON_LIGHT = '#79858c';
const LAMP_DARK = '#2a2029';
const LAMP = '#6a4c55';
const LAMP_BLOCK: Block = { a: 0.4, b: 0.36, c: 0.4, n: 3.4 };
/** Where the arm ends, over the middle of the path, and where the lamp hangs from it. */
const HOOK = at(0, 4.5, 0);
const DROP = 1.22;
/** Its light looks down the path at the runner. */
const TURN = -0.72;

/**
 * High: an iron lamp that watches the path from a bent post on the far side.
 * Its lowest point stays above 2.2, so whoever runs under it never touches it.
 * It swings once to each side in two beats, always the same.
 */
export const createWarden = (): Creature => {
  const root = pivot(null);
  const post = pivot(root);
  const chain = pivot(post, HOOK);
  const lamp = pivot(chain, at(0, -DROP, 0));
  const claws = pivot(lamp, at(0, -0.3, 0));
  return {
    bones: [root, post, chain, lamp, claws],
    build(builder) {
      builder.bone = 1;
      builder.loft({
        path: [at(0.12, -1.1, -3.35), at(0.06, 1.2, -3.4), at(0.02, 3.0, -3.3), at(0, 4.2, -2.75), at(0, 4.72, -1.7), at(0, 4.76, -0.7), at(0, 4.58, 0.05), at(0, 4.4, 0.2)],
        profile: (t) => (t === 1 ? [0.02, 0.02] : [0.2 - 0.11 * t, 0.2 - 0.11 * t]),
        sides: 6,
        depth: at(1, 0, 0),
        paint: (t, theta) => mixInk(IRON, IRON_LIGHT, 0.45 + 0.4 * Math.sin(theta) + t * 0.15)
      });
      // Two rivets of scrap where the post was mended.
      builder.block({ a: 0.27, b: 0.12, c: 0.27, n: 3 }, 2, IRON_LIGHT, at(0.04, 1.9, -3.38));

      builder.bone = 2;
      for (const [y, wide] of [[-0.1, 0.075], [-0.31, 0.05], [-0.52, 0.075], [-0.73, 0.05]]) {
        builder.block({ a: wide, b: 0.13, c: 0.125 - wide, n: 2.6 }, 2, IRON_LIGHT, at(0, y, 0));
      }

      builder.bone = 3;
      builder.block(LAMP_BLOCK, 4, (p) => mixInk(LAMP_DARK, LAMP, p.y * 1.2 + 0.5));
      // The pointed cap.
      builder.loft({
        path: [at(0, 0.24, 0), at(0, 0.42, 0), at(0, 0.78, 0)],
        profile: (t) => (t === 1 ? [POINT, POINT] : t > 0.3 ? [0.24, 0.24] : [0.5, 0.5]),
        sides: 6,
        paint: (t) => mixInk(LAMP_DARK, LAMP, 0.9 - t)
      });
      const eye = Array.from({ length: 12 }, (_, i): [number, number] => {
        const angle = (i / 12) * Math.PI * 2;
        return [Math.cos(angle) * 0.17, Math.sin(angle) * 0.17 + 0.01];
      });
      builder.patch(LAMP_BLOCK, eye.map(([x, y]) => [x * 1.4, y * 1.4]), '#1c1219', 0.02, 0);
      builder.glow = 1;
      builder.patch(LAMP_BLOCK, eye, '#ff7b72', 0.05, 0.026);
      builder.glow = 0;

      builder.bone = 4;
      builder.sway = 1;
      for (const [x, z, long, lean] of [[0, 0.04, 0.68, 0], [-0.26, 0, 0.52, -0.2], [0.26, 0, 0.52, 0.2]] as const) {
        builder.loft({
          path: bow(at(x, 0.08, z), at(x + lean * 1.5, -long * 0.45, z), at(x + lean * 0.7, -long, z), 5),
          profile: (t) => {
            const half = t === 1 ? POINT : 0.145 * (1 - t) ** 0.75;
            return [half, half];
          },
          sides: 5,
          paint: (t) => mixInk(LAMP_DARK, LAMP, t + 0.2)
        });
      }
      builder.sway = 0;
    },
    move({ beats, life, crumpled, calmed, home }) {
      // Home: the post sinks back behind the edge of the path.
      const there = 1 - home;
      root.scale.y *= Math.max(0.001, there);
      post.rotation.x = -home * 0.5;
      const push = swing(beats) * (0.1 + crumpled * 0.12) * life;
      chain.rotation.z = push;
      chain.rotation.x = Math.sin(beats * Math.PI) * 0.03 * life;
      // The lamp hangs back a little behind its chain.
      lamp.rotation.set(0, TURN, 0);
      lamp.rotateZ(-push * 0.55);
      claws.scale.y = 1 + 0.05 * strike(beats) * life - calmed * 0.25;
    }
  };
};
