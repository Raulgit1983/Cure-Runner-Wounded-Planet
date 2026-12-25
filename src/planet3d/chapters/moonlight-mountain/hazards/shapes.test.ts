import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { createFan, createHangingCrown, createHangingMirror, createSaw, createSlab } from './shapes';

/** Heights of what stands over the path itself, within one hero of its middle. */
const heights = (geometry: BufferGeometry) => {
  const { position } = geometry.attributes;
  const found: number[] = [];
  for (let i = 0; i < position.count; i += 1) if (Math.abs(position.getZ(i)) < 0.9) found.push(position.getY(i));
  return found;
};

describe('the dangers of the mountain keep their promise', () => {
  it('low ones can be jumped: never drawn taller than 1.1', () => {
    for (const make of [createFan, createSaw]) {
      const tallest = Math.max(...heights(make()));
      expect(tallest).toBeLessThanOrEqual(1.12);
      expect(tallest).toBeGreaterThan(0.8);
    }
  });
  it('high ones leave room to run: nothing over the path below 2.2', () => {
    for (const make of [createHangingMirror, createHangingCrown]) expect(Math.min(...heights(make()))).toBeGreaterThanOrEqual(2.2);
  });
  it('a slab has its top exactly where he lands', () => {
    expect(Math.max(...heights(createSlab()))).toBeCloseTo(0);
  });
});
