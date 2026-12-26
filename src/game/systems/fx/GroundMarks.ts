import type Phaser from 'phaser';

import {
  GROUND_MARK_PERIOD,
  groundMarkOffset,
  groundStrokes
} from '@/game/content/groundMarks';
import { journeyConfig } from '@/game/content/journeyConfig';
import type { JourneyStageTraits } from '@/game/content/journeyStages';
import { runnerConfig } from '@/game/content/runnerConfig';
import { prefersReducedMotion } from '@/ui/reducedMotion';

/** Above the backdrop's floor (0.14 / 0.21), under the hero's shadow (1). */
const DEPTH = 0.3;
/** The widest scattered mark, so one crossing an edge is drawn on both sides. */
const BLEED = 60;

/** The travelling floor: drawn once, then only moved. */
export class GroundMarks {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, { markColor, markAlpha }: JourneyStageTraits['ground']) {
    const g = scene.add.graphics().setDepth(DEPTH).setAlpha(markAlpha);
    const { width } = journeyConfig.logicalSize;
    const top = runnerConfig.visual.groundLineY;

    for (const stroke of groundStrokes) {
      for (const shift of [-GROUND_MARK_PERIOD, 0, GROUND_MARK_PERIOD]) {
        const points = stroke.points.map((point) => ({ x: point.x + shift, y: point.y + top }));
        if (points[points.length - 1]!.x < -BLEED || points[0]!.x > GROUND_MARK_PERIOD + width) continue;
        g.lineStyle(stroke.width, markColor, stroke.strength).strokePoints(points);
      }
    }

    this.graphics = g;
  }

  update(distanceTravelled: number) {
    this.graphics.setX(prefersReducedMotion() ? 0 : groundMarkOffset(distanceTravelled));
  }
}
