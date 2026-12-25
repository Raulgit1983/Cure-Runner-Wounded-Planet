import { describe, expect, it } from 'vitest';
import { createDevi } from './devi';
import { createDivu } from './divu';
import { createLovu } from './lovu';
import { drawn } from './rig';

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

describe('a drawn line', () => {
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

  it('passes through every point, without gaps', () => {
    const line = drawn(square, 0.1);
    for (const [x, y] of square) expect(line.some(([px, py]) => Math.hypot(px - x, py - y) < 1e-9)).toBe(true);
    line.forEach(([x, y], i) => {
      const [toX, toY] = line[(i + 1) % line.length];
      expect(Math.hypot(toX - x, toY - y)).toBeLessThan(0.2);
    });
  });

  it('keeps a corner where a point is written twice', () => {
    const bend = (line: ReturnType<typeof drawn>) => {
      const i = line.findIndex(([x, y]) => x === 1 && y === 1);
      const [before, after] = [line[i - 1], line[i + 1]];
      const angle = Math.atan2(after[1] - 1, after[0] - 1) - Math.atan2(1 - before[1], 1 - before[0]);
      return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    };
    expect(bend(drawn(square, 0.1))).toBeLessThan(0.5);
    expect(bend(drawn([[0, 0], [1, 0], [1, 1], [1, 1], [0, 1]], 0.1))).toBeGreaterThan(0.8);
  });
});
