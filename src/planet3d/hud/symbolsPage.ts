import './symbolsPage.css';
import { audioCueBus } from '@/game/services/audio/audioCueBus';
import { getSharedAudioOutput } from '@/game/services/audio/sharedAudioOutput';
import { createSymbolPlayer } from '../audio/symbolPlayer';
import { planetText } from '../content/planetText';
import type { SymbolId, SymbolPlayer } from '../contracts';
import { drawSymbol } from '../notation/drawSymbol';
import { button, make } from './dom';
import { symbols } from '../game/notation';
import { blocksOfBar, STEPS_IN_BAR } from './symbolBar';

/**
 * The written values, to play with: touch one and a bar of it sounds. It is
 * written on a staff, on the line of the Nota Sol, which is the note that is
 * heard. It lights while it sounds, and below, the same four beats fill up block
 * by block, so the eye sees four semicorcheas fit in one beat and a blanca take two.
 * Plain DOM and canvas: it opens without the 3D code. Nothing is asked, nothing
 * is counted and nothing is explained.
 */
export interface SymbolsPage {
  play(symbol: SymbolId): void;
  close(): void;
}

/** From long to short, as they divide; the silence closes the list. */
const SHOWN: ReadonlyArray<readonly [SymbolId, string]> = [
  ['w', planetText.symbolNames.whole],
  ['H', planetText.symbolNames.dottedHalf],
  ['h', planetText.symbolNames.half],
  ['q', planetText.symbolNames.quarter],
  ['e', planetText.symbolNames.eighth],
  ['ee', planetText.symbolNames.eighths],
  ['ssss', planetText.symbolNames.sixteenths],
  ['r', planetText.symbolNames.rest]
];

const CREAM = '#fff5ea';
const GOLD = '#ffbd38';
const ASLEEP = 'rgba(255, 245, 234, 0.2)';
const HEARD = 'rgba(255, 189, 56, 0.45)';
const LINES = 'rgba(255, 245, 234, 0.26)';
/** From one line of the staff to the next, in head widths: a head fills it. */
const SPACE = 0.7;
/** A quarter of a beat of the player. Only the eye needs it, between two steps. */
const STEP_MS = 60000 / 88 / 4;

/** A device may have no way to make sound: the bar is counted all the same. */
const symbolPlayerOf = createSymbolPlayer as (context: BaseAudioContext | null, destination: AudioNode | null) => SymbolPlayer;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Where the ink of a symbol is, in head widths from its first head. Measured once. */
const boxes = new Map<SymbolId, Box>();
const inkBox = (symbol: SymbolId): Box => {
  const known = boxes.get(symbol);
  if (known) return known;
  const [size, x, y] = [12, 30, 60];
  const canvas = document.createElement('canvas');
  canvas.width = 130;
  canvas.height = 90;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  if (pen) {
    drawSymbol(pen, symbol, x, y, { size, colour: '#fff', litColour: '#fff', lit: -1 });
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 90) continue;
      const column = ((i - 3) / 4) % canvas.width;
      const row = Math.floor((i - 3) / 4 / canvas.width);
      box.left = Math.min(box.left, (column - x) / size);
      box.right = Math.max(box.right, (column + 1 - x) / size);
      box.top = Math.min(box.top, (row - y) / size);
      box.bottom = Math.max(box.bottom, (row + 1 - y) / size);
    }
  }
  if (box.left > box.right) Object.assign(box, { left: -0.5, right: 0.5, top: -2.4, bottom: 0.4 });
  boxes.set(symbol, box);
  return box;
};

/** Draws one symbol with its ink centred at x and its first head at y. */
const drawAt = (pen: CanvasRenderingContext2D, symbol: SymbolId, x: number, y: number, size: number, lit: number) => {
  const { left, right } = inkBox(symbol);
  // One note lights whole, with its stem and its dot. In a group, only the head that sounds.
  const whole = lit >= 0 && symbols[symbol].heads.length < 2;
  drawSymbol(pen, symbol, x - ((left + right) / 2) * size, y, { size, colour: whole ? GOLD : CREAM, litColour: GOLD, lit });
};

/** Sizes the canvas to its box and hands over a pen in CSS pixels. */
const penOf = (canvas: HTMLCanvasElement) => {
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const pen = canvas.getContext('2d');
  if (!pen || !w || !h) return null;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, width, height);
  return { pen, width, height };
};

const block = (pen: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) => {
  pen.beginPath();
  pen.roundRect(x, y, width, height, Math.min(7, width / 2.4));
};

export const openSymbolsPage = (onClose?: () => void): SymbolsPage | null => {
  if (document.querySelector('.symbols-page')) return null;
  const previous = document.activeElement as HTMLElement | null;
  const dialog = make('dialog', 'symbols-page');
  dialog.setAttribute('aria-label', planetText.symbolsTitle);

  const board = make('canvas', 'symbols-page__board');
  board.setAttribute('aria-hidden', 'true');
  const grid = make('div', 'symbols-page__grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', planetText.symbolsTitle);
  const back = button(planetText.back, () => dialog.close(), true);
  back.classList.add('symbols-page__back');
  const head = make('header', 'symbols-page__head');
  head.append(make('h1', 'symbols-page__title', planetText.symbolsTitle), back);
  const content = make('div', 'symbols-page__content');
  content.append(head, board, grid);
  dialog.append(content);

  let shown: SymbolId = 'q';
  let step = -1;
  let sounding = -1;
  /** When the last step came, so that the blocks fill smoothly between two of them. */
  let steppedAt = 0;
  let drawing = 0;
  let blocks = blocksOfBar(shown);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let player: SymbolPlayer | null = null;

  const cards = SHOWN.map(([symbol, name]) => {
    const card = make('button', 'symbols-page__card');
    card.type = 'button';
    card.setAttribute('aria-pressed', 'false');
    const picture = make('canvas', 'symbols-page__picture');
    picture.setAttribute('aria-hidden', 'true');
    card.append(picture, make('span', 'symbols-page__name', name));
    card.addEventListener('click', () => play(symbol));
    grid.append(card);
    return { symbol, card, picture };
  });

  /** The symbol large, and under it the four beats of the bar. */
  const paint = () => {
    const sheet = penOf(board);
    if (!sheet) return;
    const { pen, width, height } = sheet;
    const playing = step >= 0 && step < STEPS_IN_BAR;
    const strip = { left: 16, wide: width - 32, top: height - 74, tall: 30 };
    const beat = strip.wide / 4;

    // Five lines, and the head on the second from below: that is Sol.
    const size = Math.min(62, width / 6.4, (strip.top - 26) / 3.9);
    const space = SPACE * size;
    const middle = strip.top / 2 + space * 0.25;
    pen.lineWidth = 1.5;
    pen.strokeStyle = LINES;
    pen.beginPath();
    for (let line = -2; line <= 2; line += 1) {
      pen.moveTo(strip.left, middle + line * space);
      pen.lineTo(width - strip.left, middle + line * space);
    }
    pen.stroke();
    if (shown === 'r') {
      // A silence is only heard next to a sound: negra, silence.
      drawAt(pen, 'q', width / 2 - size * 1.6, middle + space, size, playing && sounding >= 0 ? 0 : -1);
      drawAt(pen, 'r', width / 2 + size * 1.6, middle, size, playing && sounding < 0 ? 0 : -1);
    } else drawAt(pen, shown, width / 2, middle + space, size, playing ? sounding : -1);

    // The beats: a line at each one, and its number.
    pen.lineWidth = 1.5;
    pen.strokeStyle = 'rgba(255, 245, 234, 0.34)';
    for (let i = 0; i <= 4; i += 1) {
      const x = strip.left + i * beat;
      pen.beginPath();
      pen.moveTo(x, strip.top - 5);
      pen.lineTo(x, strip.top + strip.tall + 5);
      pen.stroke();
    }
    const filled = playing ? step + (calm.matches ? 1 : Math.min(1, (performance.now() - steppedAt) / STEP_MS)) : 0;
    for (const { at, beats, silent } of blocks) {
      const now = playing && step >= at * 4 && step < (at + beats) * 4;
      const grow = now ? 4 : 0;
      const x = strip.left + at * beat + 3;
      const wide = beats * beat - 6;
      block(pen, x, strip.top - grow, wide, strip.tall + grow * 2);
      if (silent) {
        pen.setLineDash([3, 5]);
        pen.lineWidth = now ? 3 : 1.5;
        pen.strokeStyle = now ? GOLD : ASLEEP;
        pen.stroke();
        pen.setLineDash([]);
      } else {
        pen.fillStyle = step >= at * 4 ? HEARD : ASLEEP;
        pen.fill();
        if (now) {
          // It fills for as long as the note sounds.
          pen.save();
          pen.clip();
          pen.fillStyle = GOLD;
          pen.fillRect(x, strip.top - grow, (wide * (filled - at * 4)) / (beats * 4), strip.tall + grow * 2);
          pen.restore();
        }
      }
    }
    const counted = playing ? Math.floor(step / 4) : -1;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (let i = 0; i < 4; i += 1) {
      const x = strip.left + (i + 0.5) * beat;
      const y = height - 21;
      if (i === counted) {
        pen.fillStyle = GOLD;
        pen.beginPath();
        pen.arc(x, y, 13, 0, Math.PI * 2);
        pen.fill();
      }
      pen.fillStyle = i === counted ? '#1c1e33' : 'rgba(255, 245, 234, 0.78)';
      pen.font = `${i === counted ? '800 17px' : '600 15px'} ${fontFamily}`;
      pen.fillText(String(i + 1), x, y + 1);
    }
  };
  let fontFamily = 'sans-serif';
  const draw = () => {
    paint();
    drawing = step >= 0 && step < STEPS_IN_BAR && !calm.matches ? requestAnimationFrame(draw) : 0;
  };
  const paintAll = () => {
    ({ fontFamily } = getComputedStyle(board));
    for (const { symbol, picture } of cards) {
      const sheet = penOf(picture);
      if (!sheet) continue;
      const { pen, width, height } = sheet;
      const { left, right, top, bottom } = inkBox(symbol);
      const size = Math.min(13, height / 3.3, (width - 4) / (right - left));
      drawAt(pen, symbol, width / 2, height / 2 - ((top + bottom) / 2) * size, size, -1);
    }
    paint();
  };

  const play = (symbol: SymbolId) => {
    // Only a tap may open the sound, and this is one.
    audioCueBus.unlockFromGesture();
    if (!player) {
      const output = getSharedAudioOutput();
      player = symbolPlayerOf(output?.context ?? null, output?.destination ?? null);
    }
    shown = symbol;
    blocks = blocksOfBar(symbol);
    step = -1;
    sounding = -1;
    for (const { symbol: id, card } of cards) card.setAttribute('aria-pressed', String(id === symbol));
    paint();
    player.play(symbol, (now, headNow) => {
      step = now;
      sounding = headNow;
      steppedAt = performance.now();
      if (now >= STEPS_IN_BAR) for (const { card } of cards) card.setAttribute('aria-pressed', 'false');
      if (!drawing) draw();
    });
  };
  // The large one is the first thing a finger tries: it sounds again.
  board.addEventListener('click', () => play(shown));

  // Keys stay in this page: under it there may be a game that listens to them.
  for (const type of ['keydown', 'keyup'] as const) dialog.addEventListener(type, (event) => event.stopPropagation());
  const silence = () => {
    if (document.hidden) player?.stop();
  };
  document.addEventListener('visibilitychange', silence);
  const observer = new ResizeObserver(paintAll);
  dialog.addEventListener(
    'close',
    (event) => {
      event.stopPropagation();
      player?.dispose();
      observer.disconnect();
      cancelAnimationFrame(drawing);
      document.removeEventListener('visibilitychange', silence);
      dialog.remove();
      previous?.focus({ preventScroll: true });
      onClose?.();
    },
    { once: true }
  );
  document.body.append(dialog);
  dialog.showModal();
  observer.observe(board);
  paintAll();
  cards[0].card.focus({ preventScroll: true });
  return { play, close: () => dialog.close() };
};
