/** Adds a box with round corners to the path. `roundRect` does not exist before Safari 16. */
export const roundedBox = (pen: CanvasRenderingContext2D, x: number, y: number, wide: number, tall: number, corner: number) => {
  const round = Math.max(0, Math.min(corner, wide / 2, tall / 2));
  pen.moveTo(x + round, y);
  pen.arcTo(x + wide, y, x + wide, y + tall, round);
  pen.arcTo(x + wide, y + tall, x, y + tall, round);
  pen.arcTo(x, y + tall, x, y, round);
  pen.arcTo(x, y, x + wide, y, round);
  pen.closePath();
};
