import { describe, expect, it } from 'vitest';

import { journeyConfig } from './journeyConfig';
import { GROUND_MARK_PERIOD, groundMarkOffset, groundStrokes } from './groundMarks';
import { runnerConfig } from './runnerConfig';

describe('ground marks', () => {
  it('travel one for one with the run and wrap without a gap', () => {
    expect(groundMarkOffset(0)).toBe(0);
    expect(groundMarkOffset(120)).toBe(-120);
    expect(groundMarkOffset(GROUND_MARK_PERIOD)).toBe(0);
    expect(groundMarkOffset(GROUND_MARK_PERIOD * 3 + 5)).toBe(-5);
  });

  it('closes the ridge on itself so the loop has no step', () => {
    const { points } = groundStrokes[0]!;
    expect(points[0]!.x).toBe(0);
    expect(points.at(-1)).toEqual({ x: GROUND_MARK_PERIOD, y: points[0]!.y });
  });

  it('stays in the floor band and below the feet, clear of hazards', () => {
    const floorBand = journeyConfig.logicalSize.height - runnerConfig.visual.groundLineY;
    groundStrokes.forEach((stroke, index) =>
      stroke.points.forEach(({ y }) => {
        expect(y).toBeGreaterThanOrEqual(index === 0 ? 3 : 12);
        expect(y).toBeLessThan(floorBand);
      })
    );
  });
});
