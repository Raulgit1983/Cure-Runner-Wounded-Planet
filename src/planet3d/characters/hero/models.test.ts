import { describe, expect, it } from 'vitest';
import { createDevi } from './devi';
import { createDivu } from './divu';
import { createLovu } from './lovu';

const cast = { devi: createDevi, lovu: createLovu, divu: createDivu };

describe.each(Object.entries(cast))('%s', (_name, build) => {
  const model = build();
  const { body } = model.builder.build();

  it('stays inside the budget of a hero, ink included', () => {
    expect(model.builder.triangles).toBeLessThanOrEqual(2500);
  });

  it('has every point and every slope', () => {
    for (const attribute of Object.values(body.attributes)) {
      expect(Array.from(attribute.array).every(Number.isFinite)).toBe(true);
    }
    const { normal } = body.attributes;
    for (let i = 0; i < normal.count; i += 1) {
      expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 3);
    }
  });

  it('has something that lights up at the finish', () => {
    const { aBone, aGlow } = body.attributes;
    for (const { bone } of model.lights) {
      let lit = false;
      for (let i = 0; i < aBone.count; i += 1) lit ||= aBone.getX(i) === bone && aGlow.getX(i) > 0;
      expect(lit, `pivot ${bone}`).toBe(true);
    }
  });
});
