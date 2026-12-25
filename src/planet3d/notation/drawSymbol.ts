import type { DrawSymbol } from '../contracts';
import { symbols } from '../game/notation';

/**
 * One written symbol on a flat canvas, for the page that shows them. No
 * three.js here: that page opens without the 3D code. First version by the
 * integrator; the notation builder owns it from here.
 */
/** Head widths per beat inside a beamed group: spacing is time here too. */
const BEAT = 4.8;

export const drawSymbol: DrawSymbol = (pen, symbol, x, y, { size, colour, litColour, lit }) => {
  const spec = symbols[symbol];
  pen.save();
  pen.translate(x, y);
  pen.scale(size, -size);
  pen.fillStyle = pen.strokeStyle = colour;
  pen.lineWidth = 0.17;
  if (symbol === 'r') {
    pen.lineWidth = 0.26;
    pen.beginPath();
    pen.moveTo(-0.22, 1.1);
    pen.lineTo(0.28, 0.45);
    pen.lineTo(-0.18, 0.05);
    pen.lineTo(0.4, -0.55);
    pen.quadraticCurveTo(-0.5, -0.4, 0.08, -1.1);
    pen.stroke();
  }
  const at = spec.heads.map((head) => head.at * BEAT);
  spec.heads.forEach((_, i) => {
    pen.fillStyle = pen.strokeStyle = i === lit ? litColour : colour;
    pen.beginPath();
    pen.ellipse(at[i], 0, spec.head === 'whole' ? 0.62 : 0.5, 0.36, spec.head === 'whole' ? 0 : 0.36, 0, Math.PI * 2);
    if (spec.head !== 'full') pen.ellipse(at[i], 0, spec.head === 'whole' ? 0.3 : 0.39, 0.19, spec.head === 'whole' ? 2.15 : 0.6, 0, Math.PI * 2);
    pen.fill('evenodd');
    if (spec.dotted) {
      pen.beginPath();
      pen.arc(at[i] + 0.9, 0.17, 0.14, 0, Math.PI * 2);
      pen.fill();
    }
    if (spec.head !== 'whole') pen.fillRect(at[i] + 0.32, 0.1, 0.17, 2.3);
  });
  pen.fillStyle = pen.strokeStyle = colour;
  spec.beams.forEach(([from, to], row) => pen.fillRect(at[from] + 0.32, 2.14 - row * 0.42, at[to] - at[from] + 0.17, 0.26));
  if (spec.flags) {
    pen.beginPath();
    pen.moveTo(0.42, 2.35);
    pen.bezierCurveTo(0.6, 1.9, 1.3, 1.7, 0.9, 1.1);
    pen.stroke();
  }
  pen.restore();
};
