import { ShaderMaterial, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createDisposer } from '../render/disposer';
import { createGroundShadow } from './groundShadow';

describe('a shadow on the ground', () => {
  const shadow = createGroundShadow(
    { width: 1, canvas: 2, footline: 0.1, across: new Vector3(1, 0, 0), away: new Vector3(0, 0, -1) },
    new Texture(),
    createDisposer()
  );
  const strengthAt = (height: number) => {
    shadow.update(0, 0, height);
    return [shadow.blob, shadow.cast].map(({ material }) => (material as ShaderMaterial).uniforms.uStrength.value as number);
  };

  it('is never darker than ink, not even for someone below the ground', () => {
    for (const height of [-6, -1, 0, 0.5, 4]) for (const strength of strengthAt(height)) expect(strength).toBeLessThanOrEqual(1);
  });

  it('stays a finite shape for a body of no height, or of none that is a number', () => {
    for (const squash of [0, -1, Number.NaN]) {
      shadow.squash = squash;
      shadow.update(0, 0, 0);
      for (const { material } of [shadow.blob, shadow.cast]) {
        const { uAcross, uAway } = (material as ShaderMaterial).uniforms;
        for (const { value } of [uAcross, uAway]) expect((value as Vector3).toArray().every(Number.isFinite)).toBe(true);
      }
    }
    shadow.squash = 1;
  });

  it('fades as he rises', () => {
    expect(strengthAt(2)[0]).toBeLessThan(strengthAt(0)[0]);
  });

  it('is still there at the top of a jump, to show where he lands', () => {
    expect(strengthAt(2)[0]).toBeGreaterThan(0.3);
  });

  it('lies wider than the body that hides its middle', () => {
    shadow.update(0, 0, 0);
    const { uAcross } = (shadow.blob.material as ShaderMaterial).uniforms;
    expect((uAcross.value as Vector3).x).toBeGreaterThan(1.1);
  });
});
