import { describe, expect, it } from 'vitest';
import { sectorsInView, sortByArc, standsInView } from './arcWindow';

describe('arc window', () => {
  // One small triangle every degree of the track.
  const points = Array.from({ length: 360 * 3 }, (_, i) => (Math.floor(i / 3) * Math.PI) / 180);
  const x = (i: number) => Math.sin(points[i]);
  const y = (i: number) => Math.cos(points[i]);
  const sorted = sortByArc(points.map((_, i) => i), x, y);

  it('keeps every triangle, twice', () => {
    expect(sorted.indices).toHaveLength(360 * 3 * 2);
    expect(new Set(sorted.indices.slice(0, 1080)).size).toBe(1080);
  });

  it('draws everything between its two edges wherever the hero is', () => {
    for (let lap = -400; lap < 800; lap += 7) {
      const travel = (lap * Math.PI) / 180;
      const { first, count } = sectorsInView(travel);
      const drawn = new Set(sorted.indices.slice(sorted.offsets[first], sorted.offsets[first + count]));
      for (let degree = -74; degree < 80; degree += 1) {
        const triangle = (((lap + degree) % 360) + 360) % 360;
        expect(drawn.has(triangle * 3)).toBe(true);
      }
      expect(drawn.size).toBeLessThan(170 * 3);
    }
  });

  it('knows what stands in view, also across the end of a lap', () => {
    const degrees = Math.PI / 180;
    expect(standsInView(5 * degrees, 358 * degrees)).toBe(true);
    expect(standsInView(350 * degrees, 725 * degrees)).toBe(true);
    expect(standsInView(90 * degrees, 0)).toBe(false);
    expect(standsInView(60 * degrees, 0, undefined, 56 * degrees)).toBe(false);
    expect(standsInView(180 * degrees, 0)).toBe(false);
  });
});
