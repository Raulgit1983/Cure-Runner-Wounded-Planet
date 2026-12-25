import { Color } from 'three';
import { mixInk, ToyBuilder, type Block, type Point } from '../../render/toy';
import { at, BONE, canLight, GEM, hangFrom, horn, oval, shaded, swell, taper, washed, YELLOW, type HeroModel } from './rig';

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

const LAUGH: Point[] = [[0.1, -0.075], [0.135, 0.005], [0.2, 0.06], [0.28, 0.078], [0.36, 0.065], [0.415, 0.015], [0.43, -0.06]];
const SMILE: Point[] = [[-0.125, -0.195], [-0.06, -0.247], [0.01, -0.28], [0.07, -0.29], [0.13, -0.315], [0.195, -0.35]];

export const createDivu = (): HeroModel => {
  const toy = new ToyBuilder();
  const parts = { body, joints };

  // Violet from below on the left, coral on the brow.
  hangFrom(toy, parts, 'body');
  toy.block(body, 8, washed('#7d2160', '#e23a69', '#ff6f80', (p) => 0.56 + p.y * 0.75 + p.x * 0.5));

  const hornPaint = (t: number, theta: number) => (Math.sin(theta) > -0.2 && t < 0.9 ? new Color('#dbe510') : mixInk('#8a2a55', '#b03462', t));
  hangFrom(toy, parts, 'hornL');
  horn(toy, [at(-0.32, 0.31, -0.14), at(-0.37, 0.45, -0.14), at(-0.36, 0.585, -0.1)], 0.095, hornPaint, 5, 7);
  hangFrom(toy, parts, 'hornR');
  horn(toy, [at(0.36, 0.27, -0.14), at(0.41, 0.42, -0.14), at(0.42, 0.545, -0.1)], 0.09, hornPaint, 5, 7);

  toy.glow = 1;
  hangFrom(toy, parts, 'gem');
  toy.gem(body, [0.03, 0.385], 0.082, 0.2, 0.1, GEM);
  toy.glow = 0;

  hangFrom(toy, parts, 'body');
  toy.stroke(body, [[-0.45, 0.13], [-0.35, 0.135], [-0.25, 0.085], [-0.17, 0.025], [-0.095, -0.035]], swell(0.018));
  toy.stroke(body, [[-0.125, 0.16], [-0.2, 0.125], [-0.28, 0.06], [-0.41, -0.025]], taper(0.018), undefined, 0.028);
  toy.stroke(body, [[0.23, 0.325], [0.31, 0.28], [0.37, 0.215], [0.385, 0.15]], (t) => 0.008 + 0.005 * t);

  hangFrom(toy, parts, 'handL');
  toy.patch(body, oval(-0.32, -0.225, 0.128, 0.115, 12), canLight(toy, shaded({ x: -0.32, y: -0.2 }, 0.13)), 0.045);
  toy.glow = 0;
  hangFrom(toy, parts, 'handR');
  toy.patch(body, oval(0.375, -0.215, 0.108, 0.104, 12), canLight(toy, shaded({ x: 0.375, y: -0.2 }, 0.13)), 0.03);
  toy.glow = 0;

  hangFrom(toy, parts, 'mouth');
  toy.stroke(body, SMILE, () => 0.0145);
  toy.patch(body, [[0.06, -0.275], [0.105, -0.235], [0.155, -0.165], [0.175, -0.25], [0.192, -0.34], [0.13, -0.31]], YELLOW, 0.05);

  // The eye is shut from laughing: a fat crescent, thinner where it begins.
  hangFrom(toy, parts, 'eye');
  const crescent = (t: number) => 0.074 * Math.sin(Math.PI * (0.08 + t * 0.78)) ** 0.8;
  const ends: Point[] = [[0.09, -0.1], ...LAUGH, [0.432, -0.082]];
  toy.stroke(body, ends, (t) => crescent(t) + 0.02, undefined, 0.024);
  toy.glow = 1;
  toy.stroke(body, LAUGH, crescent, YELLOW, 0.036);

  const light = (bone: number) => ({ bone, colour: YELLOW, strength: 0.5 });
  return { builder: toy, body, joints, size: 1.38 / 1.1, lights: [BONE.handL, BONE.handR].map(light) };
};
