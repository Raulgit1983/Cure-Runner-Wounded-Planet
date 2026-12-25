import type Phaser from 'phaser';

/**
 * A pen line with round joins and caps. Phaser strokes a path as separate
 * quads, which leaves a small notch at every outer corner; at the phone's real
 * resolution those notches read as broken ink. For opaque ink only: through
 * translucent ink every join would show as a bead.
 *
 * The beads are ten-sided on purpose. Phaser replays a Graphics object's
 * commands on every frame, and a circle there is about a hundred points that
 * are triangulated again each time; with a dozen notes on screen that alone
 * cost a mid-range phone its frame. At 1.5 to 3.5 px the sides cannot be seen.
 */
const CAP_SIDES = 10;
const CAP_STEP = (Math.PI * 2) / CAP_SIDES;

export const strokeInk = (
  g: Phaser.GameObjects.Graphics,
  points: Array<{ x: number; y: number }>,
  width: number,
  color: number,
  closed = false
) => {
  g.lineStyle(width, color, 1).strokePoints(points, closed, closed);
  g.fillStyle(color, 1);
  const radius = width / 2;
  for (const { x, y } of points) {
    g.fillPoints(
      Array.from({ length: CAP_SIDES }, (_, side) => ({
        x: x + Math.cos(side * CAP_STEP) * radius,
        y: y + Math.sin(side * CAP_STEP) * radius
      })),
      true
    );
  }
};
