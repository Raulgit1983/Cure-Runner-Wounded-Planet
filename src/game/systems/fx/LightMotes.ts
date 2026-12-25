import Phaser from 'phaser';

import { addSoftGlow, lightSoftGlow, sizeSoftGlow } from './softGlow';

const FLASH_PX = 22;
const FLASH_COLOR = 0xfaffef;
const FLASH_ALPHA = 0.3;

export interface LightMoteOptions {
  count: number;
  spread: number;
  color: number;
  accentColor: number;
  durationMs: number;
  depth: number;
}

/**
 * Short bursts of light: collected notes, Tiburoncín's air, the finish. Shapes
 * are recycled, because notes now ask for one every few hundred milliseconds.
 * Create one per scene run; the scene owns and destroys the shapes.
 */
export class LightMotes {
  private readonly idle: Phaser.GameObjects.Ellipse[] = [];
  private readonly idleFlashes: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  emit(x: number, y: number, options: LightMoteOptions) {
    const flash = this.takeFlash(x, y).setDepth(options.depth);

    this.scene.tweens.add({
      targets: flash,
      scaleX: flash.scaleX * 2.2,
      scaleY: flash.scaleY * 2.2,
      alpha: 0,
      duration: Math.max(180, Math.round(options.durationMs * 0.72)),
      ease: 'Cubic.easeOut',
      onComplete: () => this.idleFlashes.push(flash.setVisible(false))
    });

    for (let index = 0; index < options.count; index += 1) {
      const angle = Phaser.Math.FloatBetween(-Math.PI * 0.95, Math.PI * 0.95);
      const distance = Phaser.Math.FloatBetween(10, options.spread);
      const width = Phaser.Math.FloatBetween(4, 8);
      const height = width * Phaser.Math.FloatBetween(0.74, 1.24);
      const color = index % 3 === 0 ? options.accentColor : options.color;
      const mote = this.take(
        x, y, width, height, color, Phaser.Math.FloatBetween(0.72, 0.96), options.depth + 0.01
      ).setRotation(Phaser.Math.FloatBetween(-0.8, 0.8));

      this.scene.tweens.add({
        targets: mote,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance - Phaser.Math.FloatBetween(8, 18),
        scaleX: Phaser.Math.FloatBetween(0.8, 1.3),
        scaleY: Phaser.Math.FloatBetween(0.8, 1.35),
        alpha: 0,
        duration: options.durationMs + Phaser.Math.Between(-80, 90),
        ease: 'Cubic.easeOut',
        onComplete: () => this.release(mote)
      });
    }
  }

  private takeFlash(x: number, y: number) {
    const flash =
      this.idleFlashes.pop() ?? addSoftGlow(this.scene, x, y, FLASH_PX, FLASH_PX, FLASH_COLOR, FLASH_ALPHA);

    return lightSoftGlow(sizeSoftGlow(flash, FLASH_PX, FLASH_PX), FLASH_COLOR, FLASH_ALPHA)
      .setPosition(x, y)
      .setVisible(true);
  }

  private take(
    x: number, y: number, width: number, height: number, color: number, fillAlpha: number, depth: number
  ) {
    const recycled = this.idle.pop();

    if (!recycled) {
      return this.scene.add
        .ellipse(x, y, width, height, color, fillAlpha)
        .setDepth(depth)
        .setBlendMode(Phaser.BlendModes.ADD);
    }

    return recycled
      .setSize(width, height)
      .setPosition(x, y)
      .setScale(1)
      .setRotation(0)
      .setAlpha(1)
      .setFillStyle(color, fillAlpha)
      .setDepth(depth)
      .setVisible(true);
  }

  private release(shape: Phaser.GameObjects.Ellipse) {
    this.idle.push(shape.setVisible(false));
  }
}
