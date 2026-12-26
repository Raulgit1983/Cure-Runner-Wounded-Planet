import type { Object3D } from 'three';
import { washed } from '../../characters/hero/rig';
import type { HeroActor, Kit } from '../../contracts';
import { createToy, ToyBuilder, type Block, type Paint, type Toy } from '../../render/toy';

/**
 * The three never turn their back in the whole journey, so their models leave it
 * out. Here, for once, they look at the sky: this is the missing half, the same
 * block in the same colours, a hair smaller, so that it only shows where the
 * other one is open. `gathering.test.ts` keeps the shapes equal to the models'.
 */
export const BACKS: Readonly<Record<'devi' | 'lovu' | 'divu', { body: Block; paint: Paint }>> = {
  devi: { body: { a: 0.525, b: 0.5, c: 0.47, n: 3.2, crown: 1.65 }, paint: washed('#c93a2b', '#f9543c', '#ff8a68', (p) => 0.55 + p.y * 0.95 + p.x * 0.3) },
  lovu: { body: { a: 0.53, b: 0.5, c: 0.45, n: 3.3, crown: 1.8 }, paint: washed('#e0482c', '#ffa51a', '#ffc645', (p) => 0.42 + p.x * 0.66 + p.y * 0.82) },
  divu: { body: { a: 0.57, b: 0.5, c: 0.51, n: 2.15 }, paint: washed('#6b1f62', '#d4306b', '#fb6a7e', (p) => 0.56 + p.y * 0.75 + p.x * 0.5) }
};
const INSIDE = 0.985;
const CELLS = 7;

/** The pivot that squashes and leans, whose zero is at his feet. */
export const bodyPivotOf = (root: Object3D) => root.children[0].children[0];

export const createBack = (actor: HeroActor, kit: Kit): Toy | null => {
  const { body, paint } = BACKS[actor.id === 'hero' ? 'devi' : actor.id];
  // His first pivot is the only plain object that hangs from his node.
  const root = actor.node.children.find(({ type }) => type === 'Object3D');
  if (!root) return null;
  const builder = new ToyBuilder();
  builder.origin.set(0, -body.b, 0);
  const { a, b, c } = body;
  builder.block({ ...body, a: a * INSIDE, b: b * INSIDE, c: c * INSIDE }, CELLS, paint);
  const toy = createToy(kit, builder, { bones: [bodyPivotOf(root)], press: 0.95, wax: 1, marks: 0.8 });
  toy.node.visible = false;
  return toy;
};
