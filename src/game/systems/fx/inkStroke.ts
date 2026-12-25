import type Phaser from 'phaser';

/**
 * A pen line with round joins and caps. Phaser strokes a path as separate
 * quads, which leaves a small notch at every outer corner; at the phone's real
 * resolution those notches read as broken ink. For opaque ink only: through
 * translucent ink every join would show as a bead.
 */
export const strokeInk = (
  g: Phaser.GameObjects.Graphics,
  points: Array<{ x: number; y: number }>,
  width: number,
  color: number,
  closed = false
) => {
  g.lineStyle(width, color, 1).strokePoints(points, closed, closed);
  g.fillStyle(color, 1);
  points.forEach((point) => g.fillCircle(point.x, point.y, width / 2));
};
