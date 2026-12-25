import { Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bow, frontOf, ToyBuilder } from '.';

const body = { a: 0.54, b: 0.5, c: 0.44, n: 3.1 };

/** Every triangle of a closed convex piece must look away from its middle. */
const facesOut = (builder: ToyBuilder, middle: Vector3) => {
  const { hull } = builder.build();
  const { position } = hull.attributes;
  const index = hull.index!;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i + 1));
    c.fromBufferAttribute(position, index.getX(i + 2));
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.lengthSq() > 1e-12 && normal.dot(a.clone().add(b).add(c).divideScalar(3).sub(middle)) < 0) return false;
  }
  return true;
};

describe('ToyBuilder', () => {
  it('makes a block of 12 cells² triangles, all facing out', () => {
    const toy = new ToyBuilder();
    toy.block(body, 6, '#fdb31a');
    expect(toy.triangles).toBe(12 * 36 * 2);
    expect(facesOut(toy, new Vector3())).toBe(true);
  });

  it.each([true, false])('closes a loft at the tip (cut: %s)', (cut) => {
    const toy = new ToyBuilder();
    const path = bow(new Vector3(0, 0, 0), new Vector3(0, 0.5, 0), new Vector3(0, 1, 0), 5);
    toy.loft({ path, profile: (t) => [0.2 * (1 - t), 0.15 * (1 - t)], sides: 7, paint: '#9cc0c0', cut, cap: true });
    expect(facesOut(toy, new Vector3(0, 0.3, 0))).toBe(true);
  });

  it('lays cut-outs just above the surface, facing the viewer whichever way they are drawn', () => {
    const square = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]] as const;
    for (const outline of [square, [...square].reverse()]) {
      const toy = new ToyBuilder();
      toy.patch(body, outline, '#dbe510', 0.05, 0);
      const { body: geometry } = toy.build();
      const { position, normal } = geometry.attributes;
      const index = geometry.index!;
      const at = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i));
      const face = at(1).sub(at(0)).cross(at(2).sub(at(0)));
      expect(face.z).toBeGreaterThan(0);
      expect(position.getZ(0)).toBeCloseTo(frontOf(body, -0.1, -0.1) + 0.05 * normal.getZ(0), 5);
    }
  });

  it('never leaves a number out', () => {
    const toy = new ToyBuilder();
    toy.block(body, 3, '#fff');
    toy.stroke(body, [[-0.3, 0.1], [0, 0], [0.3, 0.1]], () => 0.02);
    toy.gem(body, [0.05, 0.29], 0.06, 0.125, 0.07, ['#e8f21e', '#c3cf12', '#cfda12', '#a3ac12']);
    for (const attribute of Object.values(toy.build().body.attributes)) {
      expect(Array.from(attribute.array).every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the crown of a block', () => {
  const skull = { ...body, crown: 1.8 };

  it('is rounder above and leaves the jaw as it was', () => {
    expect(frontOf(skull, 0.3, 0.4)).toBeLessThan(frontOf(body, 0.3, 0.4));
    expect(frontOf(skull, 0.3, -0.4)).toBe(frontOf(body, 0.3, -0.4));
    expect(frontOf(skull, 0.3, 0)).toBe(frontOf(body, 0.3, 0));
  });

  it('is the same surface for the block and for what is laid on it', () => {
    const toy = new ToyBuilder();
    toy.block(skull, 8, '#f34533');
    const { position } = toy.build().body.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const z = position.getZ(i);
      if (z > 0.05) expect(frontOf(skull, position.getX(i), position.getY(i))).toBeCloseTo(z, 3);
    }
    expect(facesOut(toy, new Vector3())).toBe(true);
  });
});

it('keeps the pieces of a pivot from where it sits', () => {
  const toy = new ToyBuilder();
  toy.origin.set(0.2, -0.5, 0);
  toy.vertex(new Vector3(0.3, 0.1, 0.4), new Vector3(0, 0, 1), new Color('#fff'));
  const { position } = toy.build().body.attributes;
  expect([position.getX(0), position.getY(0), position.getZ(0)].map((v) => Math.round(v * 1000) / 1000)).toEqual([0.1, 0.6, 0.4]);
});

it('gives a tip without width a slope, so that it is never black', () => {
  const toy = new ToyBuilder();
  const path = bow(new Vector3(0, 0, 0), new Vector3(0, 0.5, 0), new Vector3(0, 1, 0), 4);
  toy.loft({ path, profile: (t) => [0.2 * (1 - t), 0.2 * (1 - t)], sides: 6, paint: '#dbe510' });
  const { normal } = toy.build().body.attributes;
  for (let i = 0; i < normal.count; i += 1) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 5);
});

describe('pieces that always face the lens', () => {
  it('leave out only what cannot be seen from up to 50 degrees aside', () => {
    const [whole, facing] = [new ToyBuilder(), new ToyBuilder()];
    facing.facesLens = true;
    for (const toy of [whole, facing]) toy.block(body, 7, '#f34533');
    expect(facing.triangles).toBeLessThan(whole.triangles * 0.9);
    const lens = new Vector3(Math.sin(0.87), 0, Math.cos(0.87));
    /** Area of the triangles that look towards the lens (or away from it), as the lens sees it. */
    const seen = (toy: ToyBuilder, part: 'body' | 'hull', side: 1 | -1) => {
      const geometry = toy.build()[part];
      const index = geometry.index!;
      const at = (i: number) => new Vector3().fromBufferAttribute(geometry.attributes.position, index.getX(i));
      let area = 0;
      for (let i = 0; i < index.count; i += 3) area += Math.max(0, side * at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i))).dot(lens));
      return area;
    };
    expect(seen(facing, 'body', 1)).toBeCloseTo(seen(whole, 'body', 1), 2);
    expect(seen(facing, 'hull', -1)).toBeGreaterThan(seen(whole, 'hull', -1) * 0.5);
  });
});

it('makes a sticker that faces the viewer, whichever way it is drawn, for less than a patch', () => {
  const square = [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1]] as const;
  for (const outline of [square, [...square].reverse()]) {
    const [toy, patch] = [new ToyBuilder(), new ToyBuilder()];
    toy.sticker(body, outline, '#dbe510', { lift: 0.03 });
    patch.patch(body, outline, '#dbe510', 0.03);
    expect(toy.triangles).toBeLessThan(patch.triangles / 2);
    const { body: geometry } = toy.build();
    const index = geometry.index!;
    const at = (i: number) => new Vector3().fromBufferAttribute(geometry.attributes.position, index.getX(i));
    for (let i = 0; i < index.count; i += 3) {
      const face = at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i)));
      // The wall looks sideways; everything else at the viewer.
      expect(face.z).toBeGreaterThan(-1e-3);
    }
  }
});
