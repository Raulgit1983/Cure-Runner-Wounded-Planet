import type { DrawSymbol, SymbolId } from '../contracts';
import { symbols } from '../game/notation';
import { BEAM, DOT, engrave, FLAG, headRing, headsAt, REST, REST_REACH, STEM, type Engraving, type HeadShape, type Point } from './engrave';

/**
 * Written music on a flat canvas: the staff and the symbols page. No three.js
 * here, because that page opens without the 3D code. The pen must already be
 * scaled to head widths with y upwards.
 */
type Pen = CanvasRenderingContext2D;

const shape = (pen: Pen, points: readonly Point[], x = 0, y = 0, flip = 1) => {
  points.forEach(([px, py], i) => (i ? pen.lineTo(x + px, y + py * flip) : pen.moveTo(x + px, y + py * flip)));
  pen.closePath();
};

const RINGS = Object.fromEntries(
  (['full', 'open', 'whole'] as const).map((id) => [id, [headRing(id, 'edge', 40), headRing(id, 'hole', 40)]])
) as Record<HeadShape, Point[][]>;

/** One head, with its hole if it has one, centred at x, y. */
export const inkHead = (pen: Pen, head: HeadShape, x: number, y: number) => {
  pen.beginPath();
  for (const ring of RINGS[head]) if (ring.length) shape(pen, ring, x, y);
  pen.fill('evenodd');
};
export const inkDot = (pen: Pen, x: number, y: number) => {
  pen.beginPath();
  pen.arc(x + DOT.x, y, DOT.radius, 0, Math.PI * 2);
  pen.fill();
};
export const inkRest = (pen: Pen, x: number, y: number) => {
  pen.beginPath();
  shape(pen, REST, x, y);
  pen.fill();
};
export const inkStem = (pen: Pen, { stems, beams, down }: Engraving, index: number, head: HeadShape) => {
  const { x, from, to } = stems[index];
  // It ends inside its beam: two soft edges on one line would show as a notch.
  const end = beams.length ? to + (down ? BEAM.thick : -BEAM.thick) / 2 : to;
  if (head !== 'open') {
    pen.fillRect(x, Math.min(from, end), STEM.width, Math.abs(end - from));
    return;
  }
  // The head is the same upside down, and so is the foot of the stem on it.
  const way = down ? -1 : 1;
  const middle = x + (down ? STEM.outer : STEM.width - STEM.outer);
  const centre = from - way * STEM.foot;
  const foot = STEM.openFoot.map(([px, py]): Point => [middle + way * px, centre + way * py]);
  pen.beginPath();
  shape(pen, [...foot, [middle + way * STEM.outer, end], [middle + way * (STEM.outer - STEM.width), end]]);
  pen.fill();
};
/** Everything that joins the heads: the beams of a group, or a lone flag. */
export const inkJoints = (pen: Pen, symbol: SymbolId, { stems, beams, down }: Engraving) => {
  const deep = down ? BEAM.thick : -BEAM.thick;
  for (const { x0, x1, y0, y1 } of beams) {
    pen.beginPath();
    shape(pen, [[x0, y0], [x1, y1], [x1, y1 + deep], [x0, y0 + deep]]);
    pen.fill();
  }
  if (symbols[symbol].flags) {
    pen.beginPath();
    shape(pen, FLAG, stems[0].x + STEM.width, stems[0].to, down ? -1 : 1);
    pen.fill();
  }
};

/** Head widths per beat inside a group: spacing is time here too. */
const BEAT = 5.4;

/** Room a symbol takes around its first head, in head widths: to centre it on a card. */
export const symbolBox = (symbol: SymbolId) => {
  if (symbol === 'r') return { left: -0.42, right: 0.5, top: REST_REACH, bottom: -REST_REACH };
  const { head, dotted, flags } = symbols[symbol];
  const at = headsAt(symbol, BEAT);
  const { stems } = engrave(symbol, at, at.map(() => 0));
  const side = head === 'whole' ? 0.62 : 0.5;
  return {
    left: -side,
    right: at[at.length - 1] + (dotted ? DOT.x + DOT.radius : flags ? STEM.outer + 0.68 : side),
    top: stems.length ? Math.max(...stems.map(({ to }) => to)) : 0.37,
    bottom: -0.37
  };
};

/** How much larger a head is while it sounds, and how much more as it is struck. */
const LIT = 1.18;
const STRUCK = 0.22;

export const drawSymbol: DrawSymbol = (pen, symbol, x, y, { size, colour, litColour, lit, struck = 0 }) => {
  const { head, dotted } = symbols[symbol];
  pen.save();
  pen.translate(x, y);
  pen.scale(size, -size);
  pen.fillStyle = colour;
  if (head === 'none') inkRest(pen, 0, 0);
  else {
    const at = headsAt(symbol, BEAT);
    const engraving = engrave(symbol, at, at.map(() => 0));
    inkJoints(pen, symbol, engraving);
    at.forEach((headX, i) => {
      pen.fillStyle = colour;
      if (engraving.stems.length) inkStem(pen, engraving, i, head);
      // The head that sounds is lit and a little larger: not told by colour alone.
      const sounding = i === lit;
      pen.save();
      pen.translate(headX, 0);
      if (sounding) pen.scale(LIT + STRUCK * struck, LIT + STRUCK * struck);
      pen.fillStyle = sounding ? litColour : colour;
      inkHead(pen, head, 0, 0);
      pen.restore();
      if (dotted) inkDot(pen, headX, DOT.raise);
    });
  }
  pen.restore();
};
