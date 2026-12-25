import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { COIL, COIL_POINT, CONTROLS, createBodySampler, poses } from './bodyCurve';

const sampler = createBodySampler();

describe('the poses of Chomper', () => {
  sampler.measure(poses.rest);
  const rest = sampler.length;

  it('keep his body as long as it was drawn', () => {
    for (const [name, points] of Object.entries(poses)) {
      sampler.measure(points);
      expect(sampler.length / rest, name).toBeGreaterThan(0.8);
      expect(sampler.length / rest, name).toBeLessThan(1.2);
    }
  });

  it('turn around one coil in the water while he is awake', () => {
    for (const [name, points] of Object.entries(poses)) {
      expect(points.length, name).toBe(CONTROLS * 3);
      if (name === 'asleep') continue;
      expect([...points.slice(COIL_POINT * 3, COIL_POINT * 3 + 3)].map((n) => +n.toFixed(3)), name).toEqual([...COIL]);
    }
  });

  it('can be read from one head to the other', () => {
    const place = new Vector3();
    const way = new Vector3();
    sampler.measure(poses.rest);
    sampler.at(0, place, way);
    const [x, y, z] = poses.rest;
    expect(place.distanceTo(new Vector3(x, y, z))).toBeLessThan(1e-3);
    for (let share = 0; share <= 1; share += 0.05) {
      sampler.at(share, place, way);
      expect(way.length()).toBeCloseTo(1, 5);
    }
  });
});
