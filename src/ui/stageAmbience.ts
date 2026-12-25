/**
 * What a tall phone shows above and below the 9:16 canvas.
 *
 * Each world hands over the tone at the canvas's top and bottom edge and, if
 * its plate reaches those edges, the plate itself. The plate is redrawn tiny,
 * mirrored across the seam and blurred, so the paper simply seems to carry on
 * past the canvas. Mateo's drawing is only sampled here, never altered, and the
 * canvas covers everything but the bands.
 */
export interface AmbienceLayer {
  color: number;
  alpha: number;
}

export interface StageAmbience {
  topColor: number;
  bottomColor: number;
  /** A plate that fills the canvas from edge to edge. */
  plate?: CanvasImageSource;
  /** Auxiliary floor laid over the plate at the bottom edge. */
  floor?: AmbienceLayer;
  /** The readability grade, as its share of the live veil at each edge. */
  veil?: { color: number; topShare: number; bottomShare: number };
}

/** The bands are blurred; a handful of pixels is all the detail they need. */
const PAINT_WIDTH = 45;
const PAINT_HEIGHT = 80;
/** Share of the canvas mirrored into each band; matches the CSS strip height. */
const STRIP_SHARE = 0.3;

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

let root: HTMLElement | null = null;
let lastVeil = -1;

const ensureRoot = () => {
  if (typeof document === 'undefined') return null;
  if (root?.isConnected) return root;

  const gameRoot = document.getElementById('game-root');
  if (!gameRoot) return null;

  root = document.createElement('div');
  root.className = 'game-ambience';
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="game-ambience__frame">
      <div class="game-ambience__strip" data-edge="top"><canvas></canvas><i></i></div>
      <div class="game-ambience__strip" data-edge="bottom"><canvas></canvas><i></i></div>
    </div>`;
  gameRoot.before(root);
  return root;
};

const paintStrip = (
  canvas: HTMLCanvasElement,
  edge: 'top' | 'bottom',
  { plate, floor, topColor, bottomColor }: StageAmbience
) => {
  const height = Math.round(PAINT_HEIGHT * STRIP_SHARE);
  canvas.width = PAINT_WIDTH;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return;

  context.fillStyle = css(edge === 'top' ? topColor : bottomColor);
  context.fillRect(0, 0, PAINT_WIDTH, height);
  if (!plate) return;

  context.imageSmoothingQuality = 'high';
  context.save();
  // Mirror across the seam: the canvas row nearest the band stays nearest it.
  context.translate(0, edge === 'top' ? height : 0);
  context.scale(1, -1);
  context.drawImage(plate, 0, edge === 'top' ? 0 : -PAINT_HEIGHT, PAINT_WIDTH, PAINT_HEIGHT);
  context.restore();

  if (edge === 'bottom' && floor) {
    context.globalAlpha = floor.alpha;
    context.fillStyle = css(floor.color);
    context.fillRect(0, 0, PAINT_WIDTH, height);
  }
};

export const showStageAmbience = (ambience: StageAmbience) => {
  const element = ensureRoot();
  if (!element) return;

  lastVeil = -1;
  element.style.setProperty('--ambience-top', css(ambience.topColor));
  element.style.setProperty('--ambience-bottom', css(ambience.bottomColor));
  element.style.setProperty('--ambience-veil', css(ambience.veil?.color ?? 0));
  element.style.setProperty('--ambience-veil-top', String(ambience.veil?.topShare ?? 0));
  element.style.setProperty('--ambience-veil-bottom', String(ambience.veil?.bottomShare ?? 0));
  element.style.setProperty('--ambience-veil-level', '0');
  element.querySelectorAll<HTMLElement>('.game-ambience__strip').forEach((strip) =>
    paintStrip(strip.querySelector('canvas')!, strip.dataset.edge as 'top' | 'bottom', ambience)
  );
};

/** Follows the canvas's own veil as the world wakes up, in visible steps only. */
export const setAmbienceVeil = (level: number) => {
  const step = Math.round(level * 100) / 100;
  if (step === lastVeil || !root) return;
  lastVeil = step;
  root.style.setProperty('--ambience-veil-level', String(step));
};
