import type { StaffHud, WrittenPhrase, WrittenScore } from '../contracts';
import { roundedBox } from '../core/roundedBox';
import { midiOf, symbols } from '../game/notation';
import { CLEF, CLEF_BALL } from './clef';
import { inkDot, inkHead, inkJoints, inkRest, inkStem } from './drawSymbol';
import { dotRaise, engrave, ledgerSteps, SPACE as HEAD_SPACE, staffStep, stemsDown } from './engrave';
import './staff.css';

/**
 * One bar of the song on paper, above the action: what is written, and in gold
 * what has been caught. It never scrolls, and it is repainted only when a head
 * is caught or the bar changes.
 */
const WIDTH = 248;
const HEIGHT = 66;
const TOP_LINE = 20;
const SPACE = 7;
const BOTTOM_LINE = TOP_LINE + SPACE * 4;
/** Width of a head in pixels. */
const HEAD = 9;
const EDGE = { left: 8, right: 240 };
const CLEF_LEFT = 9;
const METER_AT = 36;
/** The first beat stands here; the bar line is exactly one bar further on. */
const NOTES_FROM = 56;
const NOTES_WIDE = EDGE.right - NOTES_FROM;

const PAPER = 'rgba(24, 26, 46, 0.9)';
const LINES = 'rgba(255, 245, 234, 0.42)';
const SIGNS = '#ddd5d3';
/** Opaque on purpose: where a stem crosses its beam nothing gets darker. */
const WAITING = '#a39dac';
const CAUGHT = '#ffbd38';
/** The head the world is singing: told by its size too, not by colour alone. */
const SOUNDING = { colour: '#fff3cf', size: 1.3 };
const SILENCE = '#aab4d8';

const yOf = (step: number) => BOTTOM_LINE - step * (SPACE / 2);

export interface AnsweringStaff extends StaffHud {
  /** `sounding`: index of the head that is heard right now, when it is the world that sings. */
  show(score: WrittenScore, phrase: WrittenPhrase | null, bar: 0 | 1, caught: ReadonlySet<number>, sounding?: number): void;
}

export const createStaffHud = (): AnsweringStaff => {
  const node = document.createElement('div');
  node.className = 'planet3d__staff';
  node.setAttribute('aria-hidden', 'true');
  node.dataset.shown = 'off';
  const canvas = document.createElement('canvas');
  const ratio = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
  canvas.width = WIDTH * ratio;
  canvas.height = HEIGHT * ratio;
  node.append(canvas);
  const pen = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let shownPhrase: WrittenPhrase | null = null;
  let shownBar = -1;

  const paper = (sheet: CanvasRenderingContext2D, meter: number) => {
    sheet.setTransform(ratio, 0, 0, ratio, 0, 0);
    sheet.clearRect(0, 0, WIDTH, HEIGHT);
    sheet.fillStyle = PAPER;
    sheet.beginPath();
    roundedBox(sheet, 0, 0, WIDTH, HEIGHT, 14);
    sheet.fill();
    sheet.fillStyle = LINES;
    for (let line = 0; line < 5; line += 1) sheet.fillRect(EDGE.left, TOP_LINE + line * SPACE - 0.5, EDGE.right - EDGE.left, 1);
    sheet.fillRect(EDGE.right, TOP_LINE - 0.5, 1.3, SPACE * 4 + 1);

    sheet.fillStyle = SIGNS;
    sheet.save();
    // The clef curls around the line of the Sol, the second from below.
    sheet.translate(CLEF_LEFT, yOf(2));
    sheet.scale(SPACE, -SPACE);
    sheet.beginPath();
    CLEF.forEach(([x, y], i) => (i ? sheet.lineTo(x, y) : sheet.moveTo(x, y)));
    sheet.closePath();
    sheet.fill();
    sheet.beginPath();
    sheet.arc(CLEF_BALL.x, CLEF_BALL.y, CLEF_BALL.radius, 0, Math.PI * 2);
    sheet.fill();
    sheet.restore();
    sheet.font = '700 19px "Times New Roman", Tinos, "Noto Serif", serif';
    sheet.textAlign = 'center';
    sheet.fillText(String(meter), METER_AT, TOP_LINE + SPACE * 2 - 0.5);
    sheet.fillText('4', METER_AT, BOTTOM_LINE - 0.5);
  };

  const write = (
    sheet: CanvasRenderingContext2D,
    score: WrittenScore,
    { marks }: WrittenPhrase,
    bar: 0 | 1,
    caught: ReadonlySet<number>,
    sounding: number
  ) => {
    const from = bar * score.meter;
    let index = 0;
    for (const { symbol, at, steps } of marks) {
      const spec = symbols[symbol];
      const first = index;
      index += spec.heads.length;
      if (at < from || at >= from + score.meter) continue;
      const xOf = (beat: number) => NOTES_FROM + ((beat - from) * NOTES_WIDE) / score.meter;
      const place = (step: number) => {
        sheet.save();
        sheet.translate(xOf(at), yOf(step));
        sheet.scale(HEAD, -HEAD);
      };
      if (spec.head === 'none') {
        place(4);
        sheet.fillStyle = SILENCE;
        inkRest(sheet, 0, 0);
        sheet.restore();
        continue;
      }
      const lines = steps.map((step) => staffStep(midiOf(score, step)));
      const got = lines.map((_, i) => caught.has(first + i));
      // Ledger lines belong to the paper, so they stay pale.
      sheet.fillStyle = 'rgba(255, 245, 234, 0.62)';
      lines.forEach((line, i) => {
        for (const step of ledgerSteps(line)) sheet.fillRect(xOf(at + spec.heads[i].at) - 7, yOf(step) - 0.5, 14, 1);
      });

      place(0);
      const xs = spec.heads.map((head) => (xOf(at + head.at) - xOf(at)) / HEAD);
      const ys = lines.map((line) => (line * SPACE) / 2 / HEAD);
      const engraving = engrave(symbol, xs, ys, stemsDown(lines));
      xs.forEach((x, i) => {
        const head = spec.head === 'none' ? 'full' : spec.head;
        sheet.fillStyle = got[i] ? CAUGHT : WAITING;
        if (engraving.stems.length) inkStem(sheet, engraving, i, head);
        if (first + i === sounding) {
          sheet.save();
          sheet.translate(x, ys[i]);
          sheet.scale(SOUNDING.size, SOUNDING.size);
          sheet.fillStyle = SOUNDING.colour;
          inkHead(sheet, head, 0, 0);
          sheet.restore();
        } else inkHead(sheet, head, x, ys[i]);
        if (spec.dotted) inkDot(sheet, x, ys[i] + (dotRaise(lines[i]) / HEAD_SPACE) * (SPACE / HEAD));
      });
      sheet.fillStyle = got.some(Boolean) ? CAUGHT : WAITING;
      inkJoints(sheet, symbol, engraving);
      sheet.restore();
    }
  };

  return {
    node,
    show(score, phrase, bar, caught, sounding = -1) {
      if (!pen) return;
      paper(pen, score.meter);
      if (phrase) write(pen, score, phrase, bar, caught, sounding);
      const turned = phrase !== shownPhrase || bar !== shownBar;
      shownPhrase = phrase;
      shownBar = bar;
      if (turned && !still.matches) canvas.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    },
    setVisible(visible) {
      node.dataset.shown = visible ? 'on' : 'off';
    },
    dispose() {
      node.remove();
    }
  };
};
