import { describe, expect, it } from 'vitest';
import type { SymbolId } from '../contracts';
import { heightOfStep, midiOf, symbols } from '../game/notation';
import { songs } from '../scores/songs';
import { bandOf, BEAM, dotRaise, engrave, FLAG, headRing, HEADS, headsAt, ledgerSteps, REST, SPACE, staffStep, STEM, stemsDown } from './engrave';

const flat = (count: number) => Array.from({ length: count }, () => 0);
const beamed: SymbolId[] = ['ee', 'ssss', 'ess', 'sse'];

describe('one written symbol', () => {
  it('gives every value the stem it has in print', () => {
    for (const id of ['q', 'h', 'H', 'e'] as const) {
      const [stem] = engrave(id, [0], [0]).stems;
      // On the right of the head, up, three and a half spaces.
      expect(stem.x).toBeGreaterThan(0);
      expect(stem.x + STEM.width).toBeCloseTo(STEM.outer);
      expect(stem.to / SPACE).toBeCloseTo(3.5);
      const [turned] = engrave(id, [0], [0], true).stems;
      expect(turned.x).toBeCloseTo(-STEM.outer);
      expect(turned.to / SPACE).toBeCloseTo(-3.5);
    }
    expect(engrave('w', [0], [0]).stems).toHaveLength(0);
    expect(engrave('r', [], []).stems).toHaveLength(0);
  });

  it('puts one beam over corcheas and two over semicorcheas, on the right side', () => {
    expect(engrave('q', [0], [0]).beams).toHaveLength(0);
    const ends = (id: SymbolId) => {
      const xs = headsAt(id, 4);
      return engrave(id, xs, flat(xs.length)).beams.map(({ x0, x1 }) => [
        xs.findIndex((x) => Math.abs(x + STEM.outer - STEM.width - x0) < 1e-9),
        xs.findIndex((x) => Math.abs(x + STEM.outer - x1) < 1e-9)
      ]);
    };
    expect(ends('ee')).toEqual([[0, 1]]);
    expect(ends('ssss')).toEqual([[0, 3], [0, 3]]);
    // The second beam joins the two quick ones, wherever they are.
    expect(ends('ess')).toEqual([[0, 2], [1, 2]]);
    expect(ends('sse')).toEqual([[0, 2], [0, 1]]);
  });

  it('keeps beams half a space thick with air between them', () => {
    expect(BEAM.thick / SPACE).toBeCloseTo(0.5);
    expect((BEAM.next - BEAM.thick) / SPACE).toBeGreaterThan(0.2);
  });

  it('lets beams follow the tune, never too steep, with every stem long enough', () => {
    for (const id of beamed) {
      const xs = headsAt(id, 4.8);
      for (const down of [false, true]) {
        for (const tune of [[0, 1, 2, 3], [3, 2, 1, 0], [0, 0, 0, 0], [0, 3, 3, 0], [2, 0, 1, 5]]) {
          const ys = xs.map((_, i) => tune[i] * 0.56);
          const { stems, beams } = engrave(id, xs, ys, down);
          const [main] = beams;
          const slope = (main.y1 - main.y0) / (main.x1 - main.x0);
          expect(Math.abs(slope)).toBeLessThanOrEqual(BEAM.slope + 1e-9);
          const rise = ys[ys.length - 1] - ys[0];
          expect(slope * rise).toBeGreaterThanOrEqual(0);
          stems.forEach(({ x, to }, i) => {
            expect(Math.abs(to - ys[i])).toBeGreaterThan(BEAM.shortest[beams.length - 1] - 0.05);
            // Every stem ends on the outer edge of the main beam.
            expect(to).toBeCloseTo(main.y0 + slope * (x + STEM.width / 2 - main.x0));
            expect(Math.sign(to - ys[i])).toBe(down ? -1 : 1);
          });
          // The second beam is on the side of the heads.
          if (beams[1]) {
            const over = main.y0 + slope * (beams[1].x0 - main.x0);
            expect(Math.sign(over - beams[1].y0)).toBe(down ? -1 : 1);
          }
        }
      }
    }
  });

  it('levels the beam when the tune peaks inside the group', () => {
    const { beams } = engrave('ssss', [0, 1, 2, 3], [0, 2, 1, 1]);
    expect(beams[0].y0).toBeCloseTo(beams[0].y1);
  });

  it('spaces the heads as the values last', () => {
    for (const id of Object.keys(symbols) as SymbolId[]) {
      const at = headsAt(id, 10);
      symbols[id].heads.forEach(({ at: beat }, i) => expect(at[i]).toBeCloseTo(beat * 10));
      at.slice(1).forEach((x, i) => expect(x - at[i]).toBeCloseTo(symbols[id].heads[i].beats * 10));
    }
  });

  it('keeps the hole of an open head inside its edge', () => {
    for (const shape of ['open', 'whole'] as const) {
      const edge = headRing(shape, 'edge', 48);
      headRing(shape, 'hole', 48).forEach(([x, y], i) => {
        expect(Math.hypot(...edge[i]) - Math.hypot(x, y)).toBeGreaterThan(0.05);
      });
    }
    expect(headRing('full', 'hole', 12)).toHaveLength(0);
    expect(HEADS.whole.rx).toBeGreaterThan(HEADS.full.rx);
  });

  it('has outlines that never cross themselves', () => {
    const turn = ([ax, ay]: readonly number[], [bx, by]: readonly number[], [cx, cy]: readonly number[]) =>
      Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
    for (const outline of [FLAG, REST]) {
      const count = outline.length;
      for (let i = 0; i < count; i += 1) {
        for (let j = i + 2; j < count; j += 1) {
          if (i === 0 && j === count - 1) continue;
          const [a, b, c, d] = [outline[i], outline[(i + 1) % count], outline[j], outline[(j + 1) % count]];
          expect(turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b)).toBe(false);
        }
      }
    }
  });
});

describe('length on the ground', () => {
  it('is exactly the value, and only for values of two beats or more', () => {
    for (const score of Object.values(songs)) {
      for (const { notes } of Object.values(score.phrases)) {
        for (const { at, beats } of notes) {
          const band = bandOf({ beat: at, beats });
          if (beats < 2) expect(band).toBeNull();
          else expect(band).toEqual({ from: at, to: at + beats });
        }
      }
    }
  });
});

describe('the staff', () => {
  it('counts lines and spaces from E4', () => {
    // C4 E4 G4 B4 C5 F5
    expect([60, 64, 67, 71, 72, 77].map(staffStep)).toEqual([-2, 0, 2, 4, 5, 8]);
  });

  it('climbs one step of the staff per step of the scale, in every world', () => {
    for (const score of Object.values(songs)) {
      for (let step = 0; step < 10; step += 1) {
        expect(staffStep(midiOf(score, step + 1)) - staffStep(midiOf(score, step))).toBe(1);
        expect(heightOfStep(step + 1) - heightOfStep(step)).toBeCloseTo(0.26);
      }
    }
  });

  it('turns stems at the middle line, and groups by their farthest head', () => {
    expect(stemsDown([3])).toBe(false);
    expect(stemsDown([4])).toBe(true);
    expect(stemsDown([-2, 5])).toBe(false);
    expect(stemsDown([3, 8])).toBe(true);
  });

  it('gives ledger lines only outside the five', () => {
    expect(ledgerSteps(-2)).toEqual([-2]);
    expect(ledgerSteps(-1)).toEqual([]);
    expect(ledgerSteps(9)).toEqual([]);
    expect(ledgerSteps(12)).toEqual([10, 12]);
  });

  it('keeps the dot in a space', () => {
    expect(dotRaise(4)).toBeCloseTo(SPACE / 2);
    expect(dotRaise(3)).toBe(0);
  });
});
