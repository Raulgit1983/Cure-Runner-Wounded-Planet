import type Phaser from 'phaser';

import { journeyConfig } from '@/game/content/journeyConfig';

/**
 * HiDPI rendering, in one place.
 *
 * The whole game is authored in a 360x640 logical space. The framebuffer is
 * `k` times that, and every scene camera zooms by `k` around the logical
 * centre, so authored coordinates, hit areas, masks and the native text layer
 * keep their meaning while Mateo's drawings are sampled at the phone's real
 * resolution instead of being stretched up from 360 px. `k = 1` is a no-op.
 *
 * Rules for new code:
 * - a scene calls `applyRenderScale(this)` in `init()` — cameras are rebuilt on
 *   every start and restart, and some scenes already draw in `preload()`;
 * - camera zooms go through `scaledZoom`, shakes through `scaledShake`;
 * - gesture maths reads `logicalPointer`, never raw `pointer.x / pointer.y`;
 * - layout uses `journeyConfig.logicalSize`, never `scene.scale.width / height`.
 */
export const MAX_RENDER_SCALE = 3;
export const LOW_END_RENDER_SCALE = 2;

export interface RenderScaleInput {
  devicePixelRatio?: number;
  /** Chromium only, in GB. Absent elsewhere, which is not a sign of a weak phone. */
  deviceMemory?: number;
  hardwareConcurrency?: number;
}

const roundToQuarter = (value: number) =>
  Math.min(MAX_RENDER_SCALE, Math.max(1, Math.round(value * 4) / 4));

/** Quarter steps keep 360k x 640k (and its half) on whole pixels. */
export const computeRenderScale = ({
  devicePixelRatio,
  deviceMemory,
  hardwareConcurrency
}: RenderScaleInput): number => {
  if (!devicePixelRatio || !Number.isFinite(devicePixelRatio)) return 1;
  const isLowEnd = (deviceMemory ?? Infinity) <= 4 || (hardwareConcurrency ?? Infinity) <= 4;
  return Math.min(roundToQuarter(devicePixelRatio), isLowEnd ? LOW_END_RENDER_SCALE : MAX_RENDER_SCALE);
};

const resolveRenderScale = (): number => {
  if (typeof window === 'undefined') return 1;

  // DEV-only QA override: `?dpr=3` renders at exactly that scale, skipping the
  // device cap. Anything that is not a positive number is ignored.
  if (import.meta.env.DEV) {
    const forced = Number(new URLSearchParams(window.location.search).get('dpr'));
    if (Number.isFinite(forced) && forced > 0) return roundToQuarter(forced);
  }

  return computeRenderScale({
    devicePixelRatio: window.devicePixelRatio,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency
  });
};

/** Fixed at boot: the framebuffer never changes size in the middle of a run. */
export const renderScale = resolveRenderScale();

export const framebufferSize = {
  width: journeyConfig.logicalSize.width * renderScale,
  height: journeyConfig.logicalSize.height * renderScale
} as const;

/**
 * Frame the logical canvas. Deliberately keeps the camera's centred origin: an
 * origin of (0, 0) would make every `zoomTo` punch toward the top-left corner.
 */
export const applyRenderScale = (scene: Phaser.Scene) => {
  const { width, height } = journeyConfig.logicalSize;
  scene.cameras.main.setZoom(renderScale).centerOn(width * 0.5, height * 0.5);
};

/** Camera zoom for an authored factor (1 = the resting frame). */
export const scaledZoom = (factor: number, k = renderScale) => k * factor;

/**
 * Camera shake for an authored intensity. Phaser multiplies the offset by the
 * camera's pixel width AND by its zoom, so on screen it grows with k squared.
 */
export const scaledShake = (intensity: number, k = renderScale) => intensity / (k * k);

/**
 * A pointer in logical 360x640 coordinates. Computed from the raw position
 * rather than read from `pointer.worldX / worldY`, which Phaser stops updating
 * once a finger slides off the canvas in the middle of a gesture.
 */
export const logicalPointer = (scene: Phaser.Scene, pointer: Phaser.Input.Pointer) =>
  scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
