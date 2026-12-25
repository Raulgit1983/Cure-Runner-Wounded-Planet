import { describe, expect, it, vi } from 'vitest';

import { applyRenderScale, computeRenderScale, scaledShake, scaledZoom } from './renderScale';

describe('computeRenderScale', () => {
  it('follows the device pixel ratio in quarter steps, between 1 and 3', () => {
    const at = (devicePixelRatio?: number) =>
      computeRenderScale({ devicePixelRatio, deviceMemory: 8, hardwareConcurrency: 8 });

    expect([1, 1.1, 1.5, 2, 2.625, 2.75, 3, 3.5, 4].map(at)).toEqual([1, 1, 1.5, 2, 2.75, 2.75, 3, 3, 3]);
    // A zoomed-out desktop page must not shrink the framebuffer below 360x640.
    expect([0.5, 0, Number.NaN, Infinity, undefined].map(at)).toEqual([1, 1, 1, 1, 1]);
  });

  it('caps low-end phones at 2 without raising smaller ratios', () => {
    expect(computeRenderScale({ devicePixelRatio: 3, deviceMemory: 4, hardwareConcurrency: 8 })).toBe(2);
    expect(computeRenderScale({ devicePixelRatio: 3, deviceMemory: 8, hardwareConcurrency: 4 })).toBe(2);
    expect(computeRenderScale({ devicePixelRatio: 1.5, deviceMemory: 2, hardwareConcurrency: 2 })).toBe(1.5);
  });

  it('does not treat missing hardware hints as a weak phone', () => {
    expect(computeRenderScale({ devicePixelRatio: 3 })).toBe(3);
  });

  it('keeps the framebuffer and its half on whole pixels at every step', () => {
    for (let k = 1; k <= 3; k += 0.25) {
      expect(Number.isInteger(360 * k * 0.5) && Number.isInteger(640 * k * 0.5)).toBe(true);
    }
  });
});

describe('camera helpers', () => {
  it('scales zoom linearly and undoes the k-squared growth of a shake', () => {
    expect(scaledZoom(1.06, 1)).toBe(1.06);
    expect(scaledZoom(1.02, 3)).toBeCloseTo(3.06);
    expect(scaledShake(0.0032, 1)).toBe(0.0032);
    for (const k of [2, 3]) {
      const logicalAmplitude = scaledShake(0.0032, k) * 360 * k * k;
      expect(logicalAmplitude).toBeCloseTo(0.0032 * 360);
    }
  });

  it('frames the logical centre and leaves the camera origin alone', () => {
    const camera = { setZoom: vi.fn().mockReturnThis(), centerOn: vi.fn().mockReturnThis(), setOrigin: vi.fn() };
    applyRenderScale({ cameras: { main: camera } } as never);
    expect(camera.setZoom).toHaveBeenCalledWith(1);
    expect(camera.centerOn).toHaveBeenCalledWith(180, 320);
    expect(camera.setOrigin).not.toHaveBeenCalled();
  });
});
