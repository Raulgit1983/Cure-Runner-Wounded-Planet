import type Phaser from 'phaser';
import type { CollectibleVariant } from '@/game/content/runnerPhrases';
import { strokeInk } from '@/game/systems/fx/inkStroke';

/**
 * Auxiliary art is not a Mateo source drawing (Raúl, 2026-09-05).
 * Fixed, connected musical silhouettes; no floating annotation-like triangles.
 * Geometry is drawn once. Physics, pickup radius and platform support are owned
 * by the runner/catalogue and are deliberately absent from these factories.
 */
export function createCollectibleArt(
  scene: Phaser.Scene,
  variant: CollectibleVariant,
  palette: 'warm' | 'cool'
) {
  const g = scene.add.graphics();
  const edge = 0x262330;
  const gold = palette === 'cool' ? 0xf2c868 : 0xe7bd66;
  const light = palette === 'cool' ? 0xfff1c5 : 0xffe5a0;
  const shade = 0x92704e;
  type Points = Array<{ x: number; y: number }>;
  // Every outline is inked before any colour goes down, so parts that touch
  // merge into one silhouette instead of cutting lines and notches through
  // each other.
  const note = (stems: number[][], heads: number[][], beams: Points[]) => {
    stems.forEach(([x, top, bottom]) =>
      strokeInk(g, [{ x: x!, y: top! }, { x: x!, y: bottom! }], 7, edge));
    beams.forEach((beam) => strokeInk(g, beam, 3, edge, true));
    heads.forEach(([x, y]) => g.lineStyle(2.5, edge, 1).strokeEllipse(x!, y! + 1, 19, 14));

    stems.forEach(([x, top, bottom]) =>
      strokeInk(g, [{ x: x!, y: top! }, { x: x!, y: bottom! }], 4, gold));
    beams.forEach((beam) => g.fillStyle(gold, 1).fillPoints(beam, true));
    heads.forEach(([x, y]) => {
      g.fillStyle(shade, 1).fillEllipse(x!, y! + 1, 17, 12);
      g.fillStyle(gold, 1).fillEllipse(x!, y! - 1, 16, 10);
      g.lineStyle(1.6, light, 1).lineBetween(x! - 5, y! - 3, x! + 3, y! - 4);
    });
    stems.forEach(([x, top, bottom]) =>
      g.lineStyle(1, light, 0.9).lineBetween(x! - 1, top! + 2, x! - 1, bottom! - 5));
  };
  if (variant === 'spark') {
    note(
      [[-2, -19, 9], [16, -16, 12]],
      [[-9, 9], [9, 12]],
      [[{ x: -4, y: -22 }, { x: 18, y: -18 }, { x: 18, y: -11 }, { x: -4, y: -15 }]]
    );
    g.lineStyle(1.5, light, 1).lineBetween(-2, -20, 16, -17);
  } else {
    const flag = (top: number): Points => [
      { x: 3, y: top }, { x: 10, y: top + 2 }, { x: 16, y: top + 7 },
      { x: 18, y: top + 13 }, { x: 14, y: top + 12 },
      { x: 10, y: top + 8 }, { x: 3, y: top + 7 }
    ];
    note(
      [[3, -22, 9]],
      [[-4, 11]],
      variant === 'brush' ? [flag(-24), flag(-13)] : [flag(-24)]
    );
  }
  return g;
}

export function createPlatformArt(scene: Phaser.Scene, width: number, palette: 'warm' | 'cool') {
  const g = scene.add.graphics();
  const half = width / 2;
  const cool = palette === 'cool';
  const body = cool ? 0x486176 : 0x3f6154;
  const edge = cool ? 0x192b40 : 0x142c27;
  const lip = cool ? 0xd8eff1 : 0xd4dda6;
  g.fillStyle(0x040b10, 0.3).fillEllipse(0, 23, width * 0.88, 10);
  const outline = [
    { x: -half + 20, y: -9 }, { x: half - 20, y: -9 },
    { x: half - 2, y: -3 }, { x: half - 5, y: 8 },
    { x: half - 25, y: 15 }, { x: half * 0.18, y: 17 },
    { x: -half * 0.3, y: 14 }, { x: -half + 9, y: 10 }, { x: -half + 2, y: -2 }
  ];
  g.fillStyle(body, 1).fillPoints(outline, true);
  strokeInk(g, outline, 3, edge, true);
  // The brightest, flat lip matches the existing supported span and y=-9.
  g.lineStyle(4, lip, 1).lineBetween(-half + 20, -7, half - 20, -7);
  g.lineStyle(1, 0xfff7d9, 0.7).lineBetween(-half + 22, -9, half - 22, -9);
  g.lineStyle(2, edge, 0.7).lineBetween(-half + 10, 5, half - 12, 5);
  g.lineStyle(1, lip, 0.25);
  for (let x = -half + 18; x < half - 12; x += 17) g.lineBetween(x, 8, x + 8, 10);
  return g;
}
