import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { LOW_SHAPES } from '../../../game/course';
import { ToyBuilder } from '../../../render/toy';
import type { Creature, Moment } from './creature';
import { createHound } from './hound';
import { createSludge } from './sludge';
import { createSnag, createThorns } from './thorns';
import { createWarden } from './warden';

/** Every point of the drawing over four beats, near the middle of the path. */
const drawn = (create: () => Creature) => {
  const creature = create();
  const builder = new ToyBuilder();
  creature.build(builder);
  const { body } = builder.build();
  const points = body.getAttribute('position');
  const bones = body.getAttribute('aBone');
  const span = { low: Infinity, high: -Infinity, left: Infinity, right: -Infinity };
  const p = new Vector3();
  for (let beats = 0; beats < 4; beats += 0.125) {
    const moment: Moment = { beats, near: 2, calmed: 0, crumpled: 0, home: 0, life: 1, id: 1 };
    creature.bones[0].rotation.set(0, 0, 0);
    creature.move(moment);
    creature.bones[0].updateMatrixWorld(true);
    for (let i = 0; i < points.count; i += 1) {
      p.fromBufferAttribute(points, i).applyMatrix4(creature.bones[bones.getX(i)].matrixWorld);
      if (Math.abs(p.z) > 1.2) continue;
      span.low = Math.min(span.low, p.y);
      span.high = Math.max(span.high, p.y);
      span.left = Math.min(span.left, p.x);
      span.right = Math.max(span.right, p.x);
    }
  }
  return { ...span, triangles: builder.triangles };
};

describe('what is drawn agrees with what the rules touch', () => {
  it.each([
    ['thorns', createThorns, LOW_SHAPES[0]],
    ['sludge', createSludge, LOW_SHAPES[0]],
    ['snag', createSnag, LOW_SHAPES[1]],
    ['hound', createHound, LOW_SHAPES[1]]
  ] as const)('%s fills its box, stands on the ground and stays under a jump', (_, create, box) => {
    const { low, high, left, right, triangles } = drawn(create);
    expect(high).toBeGreaterThan(box.height);
    expect(high).toBeLessThanOrEqual(1.2);
    expect(low).toBeLessThanOrEqual(0);
    expect(left).toBeLessThan(-box.halfWidth);
    expect(right).toBeGreaterThan(box.halfWidth);
    expect(triangles).toBeLessThanOrEqual(1200);
  });

  it('the lamp never hangs lower than 2.2, however it swings', () => {
    const { low, left, right, triangles } = drawn(createWarden);
    expect(low).toBeGreaterThanOrEqual(2.2);
    expect(left).toBeLessThan(-0.4);
    expect(right).toBeGreaterThan(0.4);
    expect(triangles).toBeLessThanOrEqual(1500);
  });
});
