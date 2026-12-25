import { Color } from 'three';
import { mixInk, ToyBuilder, type Block, type Point } from '../../render/toy';
import { at, BONE, browGem, canLight, drawn, hangFrom, horn, oval, shaded, swell, washed, YELLOW, type HeroModel } from './rig';

/** The giggle: a ball with three small horns, two big cheeks and the only smile of the three. */
const body: Block = { a: 0.57, b: 0.5, c: 0.51, n: 2.15 };

/** He has no hands in any drawing. His cheeks use their pivots: they arrive late when he lands. */
const joints: HeroModel['joints'] = {
  hornL: [-0.33, 0.37, -0.14],
  hornR: [0.38, 0.33, -0.14],
  handL: [-0.32, -0.225, 0.4],
  handR: [0.375, -0.215, 0.4],
  eye: [0.28, 0.03, 0.42],
  mouth: [0.05, -0.27, 0.42],
  gem: [0.03, 0.3, 0.36]
};

/** Shut from laughing: a fat crescent on two short feet. */
const LAUGH = drawn(
  [
    [0.105, -0.062], [0.105, -0.062], [0.125, 0.03], [0.18, 0.1], [0.265, 0.133], [0.35, 0.125], [0.413, 0.085], [0.44, 0.02], [0.42, -0.045], [0.42, -0.045],
    [0.36, -0.018], [0.29, -0.005], [0.2, -0.025]
  ],
  0.07
);
const SMILE: Point[] = [[-0.125, -0.195], [-0.06, -0.247], [0.01, -0.28], [0.07, -0.29], [0.13, -0.315], [0.195, -0.35]];

export const createDivu = (): HeroModel => {
  const toy = new ToyBuilder();
  const parts = { body, joints };

  // Violet from below on the left, coral on the brow.
  toy.facesLens = true;
  hangFrom(toy, parts, 'body');
  toy.block(body, 9, washed('#6b1f62', '#d4306b', '#fb6a7e', (p) => 0.56 + p.y * 0.75 + p.x * 0.5));

  const hornPaint = (t: number, theta: number) => (Math.sin(theta) > -0.2 && t < 0.9 ? new Color('#dbe510') : mixInk('#8a2a55', '#b03462', t));
  hangFrom(toy, parts, 'hornL');
  horn(toy, [at(-0.32, 0.31, -0.14), at(-0.37, 0.45, -0.14), at(-0.36, 0.585, -0.1)], 0.095, hornPaint, 6, 7);
  hangFrom(toy, parts, 'hornR');
  horn(toy, [at(0.36, 0.27, -0.14), at(0.41, 0.42, -0.14), at(0.42, 0.545, -0.1)], 0.09, hornPaint, 6, 7);

  hangFrom(toy, parts, 'gem');
  browGem(toy, body, [0.03, 0.385], 0.074, 0.195, 0.09);

  hangFrom(toy, parts, 'body');
  toy.stroke(body, [[-0.45, 0.13], [-0.35, 0.135], [-0.25, 0.085], [-0.17, 0.025], [-0.095, -0.035]], swell(0.017));
  toy.stroke(body, [[-0.125, 0.16], [-0.2, 0.125], [-0.28, 0.06], [-0.415, -0.03]], swell(0.017));
  toy.stroke(body, drawn([[0.24, 0.325], [0.32, 0.28], [0.372, 0.225], [0.383, 0.16]], 0.05, false), swell(0.012));

  hangFrom(toy, parts, 'handL');
  toy.sticker(body, oval(-0.325, -0.23, 0.118, 0.11, 18), canLight(toy, shaded({ x: -0.32, y: -0.2 }, 0.13)), { lift: 0.03 });
  toy.glow = 0;
  hangFrom(toy, parts, 'handR');
  toy.sticker(body, oval(0.36, -0.222, 0.1, 0.1, 18), canLight(toy, shaded({ x: 0.36, y: -0.2 }, 0.13)), { lift: 0.03 });
  toy.glow = 0;

  hangFrom(toy, parts, 'mouth');
  toy.stroke(body, SMILE, (t) => 0.004 + 0.0105 * Math.min(1, t * 6));
  toy.sticker(body, [[0.06, -0.278], [0.11, -0.232], [0.152, -0.17], [0.172, -0.25], [0.194, -0.342], [0.13, -0.308]], shaded({ x: 0.13, y: -0.26 }, 0.09), { lift: 0.034, border: 0.016 });

  hangFrom(toy, parts, 'eye');
  toy.sticker(body, LAUGH, canLight(toy, shaded({ x: 0.28, y: 0.05 }, 0.14)), { lift: 0.032, rings: 2, middle: [0.27, 0.055] });
  toy.glow = 0;
  toy.stroke(body, [[0.085, -0.098], [0.12, -0.092], [0.15, -0.108]], swell(0.009));

  const light = (bone: number) => ({ bone, colour: YELLOW, strength: 0.5 });
  return { builder: toy, body, joints, size: 1.38 / 1.1, lights: [BONE.handL, BONE.handR].map(light) };
};
