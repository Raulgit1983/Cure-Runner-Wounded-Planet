import Phaser from 'phaser';

import { renderScale } from '@/game/config/renderScale';

/**
 * The one light in the game: a radial gradient that dies out before its edge.
 *
 * Every glow used to be a flat ADD ellipse, which on a sharp screen shows its
 * rim like a cut-out disc. Glows are still authored as "an ellipse this big,
 * this bright": the texture is drawn wider and a touch brighter so the same
 * numbers put about the same amount of light on screen, without the rim.
 */
const TEXTURE_KEY = 'soft-glow';
const TEXTURE_PX = 128;
/** Drawn width over authored width. */
const SPREAD = 1.6;
/** Peak alpha over authored alpha; the falloff below averages one third. */
const GAIN = 1.2;
const STOPS = 16;

/** Smooth to zero in value and slope, so no edge can be found. */
export const glowFalloff = (radius: number) => {
  const inside = 1 - Math.min(1, Math.abs(radius)) ** 2;
  return inside * inside;
};

const ensureTexture = (scene: Phaser.Scene) => {
  if (scene.textures.exists(TEXTURE_KEY)) return;

  const size = Math.round(TEXTURE_PX * renderScale);
  const texture = scene.textures.createCanvas(TEXTURE_KEY, size, size);
  if (!texture) return;

  const gradient = texture.context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let stop = 0; stop <= STOPS; stop += 1) {
    gradient.addColorStop(stop / STOPS, `rgba(255, 255, 255, ${glowFalloff(stop / STOPS)})`);
  }
  texture.context.fillStyle = gradient;
  texture.context.fillRect(0, 0, size, size);
  texture.refresh();
};

export const sizeSoftGlow = (glow: Phaser.GameObjects.Image, width: number, height: number) =>
  glow.setDisplaySize(width * SPREAD, height * SPREAD);

export const lightSoftGlow = (glow: Phaser.GameObjects.Image, color: number, alpha: number) =>
  glow.setTint(color).setAlpha(alpha * GAIN);

/** Same arguments as the `add.ellipse` it replaces. */
export const addSoftGlow = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  alpha: number
) => {
  ensureTexture(scene);
  const glow = scene.add.image(x, y, TEXTURE_KEY).setBlendMode(Phaser.BlendModes.ADD);
  return lightSoftGlow(sizeSoftGlow(glow, width, height), color, alpha);
};
