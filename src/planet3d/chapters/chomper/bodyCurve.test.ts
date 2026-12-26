import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { COIL, COIL_POINT, CONTROLS, createBodySampler, poses } from './bodyCurve';
import { SHOT } from './shot';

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

  it('show two heads apart, and whole, on an upright phone', () => {
    for (const [width, height] of [[390, 844], [360, 640]]) {
      const { position, target, fov } = SHOT.portrait;
      const camera = new PerspectiveCamera(fov, width / height, 0.1, 400);
      camera.position.set(...position);
      camera.lookAt(...target);
      camera.updateMatrixWorld();
      const seen = (points: Float32Array, i: number) => {
        const at = new Vector3(points[i * 3], points[i * 3 + 1] + PLANET_RADIUS, points[i * 3 + 2]).project(camera);
        return [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height] as const;
      };
      for (const [name, points] of Object.entries(poses)) {
        // The entry card has its own camera, and these two are the bite itself.
        if (['curious', 'asleep', 'redStage', 'redBitten'].includes(name)) continue;
        const red = seen(points, 0);
        const gold = seen(points, CONTROLS - 1);
        const head = height * 0.075;
        expect(Math.hypot(red[0] - gold[0], red[1] - gold[1]), name).toBeGreaterThan(head * 1.8);
        for (const [x] of [red, gold]) expect(x, name).toBeLessThan(width - head * 0.6);
      }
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
