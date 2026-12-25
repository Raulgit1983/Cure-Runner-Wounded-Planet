import type { CreateStaffHud, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, symbols } from '../game/notation';
import './staff.css';

/**
 * One bar of the song on paper, above the action: what is written, and in gold
 * what has been caught. Repainted only when something changes. First version by
 * the integrator; the notation builder owns it from here.
 */
const WIDTH = 248;
const HEIGHT = 66;
const TOP_LINE = 20;
const SPACE = 7;
const NOTES_FROM = 54;
const NOTES_WIDE = 184;
const DIATONIC = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
/** Diatonic steps above E4, the bottom line. */
const lineOf = (midi: number) => Math.floor(midi / 12) * 7 + DIATONIC[midi % 12] - 37;
const yOf = (midi: number) => TOP_LINE + SPACE * 4 - lineOf(midi) * (SPACE / 2);

export const createStaffHud: CreateStaffHud = () => {
  const node = document.createElement('canvas');
  node.className = 'planet3d__staff';
  node.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(2, Math.ceil(window.devicePixelRatio || 1));
  node.width = WIDTH * ratio;
  node.height = HEIGHT * ratio;
  node.dataset.shown = 'off';
  const pen = node.getContext('2d');

  const paper = (score: WrittenScore) => {
    if (!pen) return;
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, WIDTH, HEIGHT);
    pen.fillStyle = 'rgba(28, 30, 51, 0.62)';
    pen.beginPath();
    pen.roundRect(0, 0, WIDTH, HEIGHT, 14);
    pen.fill();
    pen.strokeStyle = 'rgba(255, 245, 234, 0.45)';
    pen.lineWidth = 1;
    for (let line = 0; line < 5; line += 1) {
      pen.beginPath();
      pen.moveTo(8, TOP_LINE + line * SPACE + 0.5);
      pen.lineTo(WIDTH - 8, TOP_LINE + line * SPACE + 0.5);
      pen.stroke();
    }
    pen.fillStyle = 'rgba(255, 245, 234, 0.75)';
    pen.font = '700 14px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.fillText(String(score.meter), 37, TOP_LINE + 12);
    pen.fillText('4', 37, TOP_LINE + 26);
    // A short clef in one stroke; the notation builder draws the real one.
    pen.strokeStyle = 'rgba(255, 245, 234, 0.75)';
    pen.lineWidth = 1.8;
    pen.beginPath();
    pen.moveTo(17, 56);
    pen.bezierCurveTo(26, 58, 15, 14, 19, 12);
    pen.bezierCurveTo(27, 14, 8, 30, 10, 40);
    pen.bezierCurveTo(12, 50, 27, 46, 24, 38);
    pen.bezierCurveTo(20, 31, 12, 38, 17, 42);
    pen.stroke();
  };

  const draw = (score: WrittenScore, phrase: WrittenPhrase, bar: 0 | 1, caught: ReadonlySet<number>) => {
    if (!pen) return;
    const from = bar * score.meter;
    let index = 0;
    phrase.marks.forEach((mark) => {
      const spec = symbols[mark.symbol];
      const first = index;
      index += spec.heads.length;
      if (mark.at < from || mark.at >= from + score.meter) return;
      const xOf = (at: number) => NOTES_FROM + ((at - from) * NOTES_WIDE) / score.meter;
      if (mark.symbol === 'r') {
        pen.strokeStyle = 'rgba(200, 208, 240, 0.8)';
        pen.lineWidth = 2;
        pen.beginPath();
        const x = xOf(mark.at);
        pen.moveTo(x - 2, 26);
        pen.lineTo(x + 3, 32);
        pen.lineTo(x - 2, 37);
        pen.lineTo(x + 3, 43);
        pen.quadraticCurveTo(x - 5, 41, x, 47);
        pen.stroke();
        return;
      }
      const heads = spec.heads.map((head, i) => ({
        x: xOf(mark.at + head.at),
        y: yOf(midiOf(score, mark.steps[i])),
        got: caught.has(first + i)
      }));
      const any = heads.some((head) => head.got);
      const tint = (got: boolean) => (got ? '#ffbd38' : 'rgba(255, 245, 234, 0.42)');
      const middle = heads.reduce((sum, head) => sum + head.y, 0) / heads.length;
      const down = middle < TOP_LINE + SPACE * 2;
      const side = down ? -4 : 4;
      const tip = (down ? Math.max(...heads.map((h) => h.y)) + 20 : Math.min(...heads.map((h) => h.y)) - 20);
      for (const { x, y, got } of heads) {
        pen.fillStyle = tint(got);
        pen.strokeStyle = tint(got);
        // Ledger lines below and above the five.
        pen.lineWidth = 1;
        for (let line = TOP_LINE + SPACE * 5; line <= y + 1; line += SPACE) pen.fillRect(x - 7, line, 14, 1);
        for (let line = TOP_LINE - SPACE; line >= y - 1; line -= SPACE) pen.fillRect(x - 7, line, 14, 1);
        pen.lineWidth = 1.8;
        pen.beginPath();
        pen.ellipse(x, y, 4.5, 3.2, -0.36, 0, Math.PI * 2);
        if (spec.head === 'full') pen.fill();
        else pen.stroke();
        if (spec.dotted) pen.fillRect(x + 7, y - 3, 2.4, 2.4);
        if (spec.head === 'whole') continue;
        pen.strokeStyle = tint(any);
        pen.lineWidth = 1.4;
        pen.beginPath();
        pen.moveTo(x + side, y);
        pen.lineTo(x + side, tip);
        pen.stroke();
      }
      pen.fillStyle = tint(any);
      spec.beams.forEach(([a, b], row) => {
        const y = down ? tip - 3 - row * 5 : tip + row * 5;
        pen.fillRect(heads[a].x + side - 0.7, y, heads[b].x - heads[a].x + 1.4, 3);
      });
      if (spec.flags) {
        pen.beginPath();
        pen.moveTo(heads[0].x + side, tip);
        pen.quadraticCurveTo(heads[0].x + side + 6, tip + (down ? -5 : 5), heads[0].x + side + 4, tip + (down ? -12 : 12));
        pen.stroke();
      }
    });
  };

  return {
    node,
    show(score, phrase, bar, caught) {
      paper(score);
      if (phrase) draw(score, phrase, bar, caught);
    },
    setVisible(visible) {
      node.dataset.shown = visible ? 'on' : 'off';
    },
    dispose() {
      node.remove();
    }
  };
};
