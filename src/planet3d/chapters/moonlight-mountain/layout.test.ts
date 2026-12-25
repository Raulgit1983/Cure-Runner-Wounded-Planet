import { describe, expect, it } from 'vitest';
import { songs } from '../../scores/songs';
import { LIGHT_SLOTS } from '../../render/worldUniforms';
import { CLEAR_DEGREES, createLayout, pickBud } from './layout';

const layout = createLayout();
const degrees = (z: number) => (Math.asin(z) * 180) / Math.PI;

describe('the ground of the mountain', () => {
  it('is the same mountain every time', () => {
    expect(createLayout()).toEqual(layout);
  });

  it('covers the whole ball with plates of 3 corners or more', () => {
    let area = 0;
    for (const { centre, outline } of layout.plates) {
      expect(outline.length).toBeGreaterThanOrEqual(3);
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const volume =
          centre[0] * (a[1] * b[2] - a[2] * b[1]) + centre[1] * (a[2] * b[0] - a[0] * b[2]) + centre[2] * (a[0] * b[1] - a[1] * b[0]);
        // Counter-clockwise from outside, so every slab faces the sky.
        expect(volume).toBeGreaterThan(0);
        const sum = 1 + centre[0] * a[0] + centre[1] * a[1] + centre[2] * a[2] + a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + centre[0] * b[0] + centre[1] * b[1] + centre[2] * b[2];
        area += 2 * Math.atan2(volume, sum);
      });
    }
    // What is missing from the full 4π is the cracks.
    expect(area / (4 * Math.PI)).toBeGreaterThan(0.88);
    expect(area / (4 * Math.PI)).toBeLessThan(0.99);
  });
});

describe('what stands on it', () => {
  it('has a light for every note the ground can hold', () => {
    const { form, phrases } = songs['moonlight-mountain'];
    const written = form.reduce((sum, id) => sum + (phrases[id]?.notes.length ?? 0), 0);
    expect(layout.lights.length).toBe(LIGHT_SLOTS);
    // A longer song shares the lights out by proportion: the ground holds LIGHT_SLOTS and no more.
    expect(layout.lights.length).toBeGreaterThanOrEqual(Math.min(written, LIGHT_SLOTS));
    expect([...layout.wakeOrder].sort((a, b) => a - b)).toEqual(layout.lights.map((_, index) => index));
  });

  it('leaves the running line free', () => {
    for (const { latitude } of [...layout.clusters, ...layout.buds]) expect(Math.abs(latitude)).toBeGreaterThanOrEqual(CLEAR_DEGREES);
    for (const light of layout.lights) expect(Math.abs(degrees(light[2]))).toBeGreaterThan(CLEAR_DEGREES);
  });

  it('answers everywhere on the lap, even when every small crystal is awake', () => {
    for (let travel = 0; travel < 40; travel += 0.21) {
      expect(pickBud(layout.buds, () => false, () => 0, travel)).not.toBeNull();
      expect(pickBud(layout.buds, () => true, (index) => index, travel)).not.toBeNull();
    }
  });
});
