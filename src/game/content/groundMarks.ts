/**
 * Loose pencil marks on the auxiliary floor (never on Mateo's plates). They are
 * the only thing in the first two worlds that says "you are moving", so they
 * travel at exactly the speed of the obstacles standing on them.
 *
 * The pattern repeats every `GROUND_MARK_PERIOD` px, longer than two screens so
 * the eye does not catch the loop.
 */
export const GROUND_MARK_PERIOD = 792;

export interface GroundStroke {
  /** Pairs of x (0..period) and y (px below the ground line). */
  points: ReadonlyArray<{ x: number; y: number }>;
  width: number;
  /** Multiplies the stage's own mark strength. */
  strength: number;
}

const RIDGE_STEP = 36;
/** One gentle wobble per step; the hand-drawn edge the feet run along. */
const RIDGE = [8, 4, 6, 11, 9, 5, 4, 8, 12, 10, 6, 7, 4, 5, 9, 13, 11, 7, 5, 8, 6, 10] as const;

const ridge: GroundStroke = {
  points: [...RIDGE, RIDGE[0]].map((y, index) => ({ x: index * RIDGE_STEP, y })),
  width: 2.4,
  strength: 1
};

/** x, y, kind, size. Placed by hand: clusters and gaps, no even spacing. */
const SCATTER = [
  [22, 32, 'dash', 34], [70, 54, 'stone', 16], [131, 68, 'dash', 62], [158, 30, 'dash', 24],
  [203, 82, 'dash', 74], [240, 28, 'stone', 11], [262, 50, 'crack', 36], [328, 33, 'dash', 44],
  [352, 72, 'stone', 21], [402, 57, 'dash', 40], [424, 27, 'dash', 20], [452, 83, 'dash', 68],
  [478, 38, 'crack', 28], [528, 62, 'dash', 50], [556, 28, 'dash', 30], [604, 74, 'stone', 18],
  [636, 42, 'dash', 38], [690, 60, 'crack', 40], [716, 30, 'dash', 26], [734, 80, 'dash', 48]
] as const;

const strokesFor = ([x, y, kind, size]: (typeof SCATTER)[number]): GroundStroke[] => {
  // Nearer the bottom of the screen is nearer the player: longer and softer.
  const strength = 0.78 - y / 260;
  const at = (dx: number, dy: number) => ({ x: x + dx, y: y + dy });

  if (kind === 'stone') {
    return [{
      points: [at(0, 0), at(size * 0.2, -size * 0.3), at(size * 0.6, -size * 0.36), at(size, -size * 0.04)],
      width: 1.6,
      strength
    }, { points: [at(size * 0.16, 2), at(size * 0.9, 2.5)], width: 1.1, strength: strength * 0.7 }];
  }

  if (kind === 'crack') {
    return [{
      points: [at(0, 0), at(size * 0.36, 5), at(size * 0.52, 2), at(size, 7)],
      width: 1.5,
      strength
    }];
  }

  // A pencil dash gone over twice, the way a ground is filled in by hand.
  return [
    { points: [at(0, 0), at(size, -1.5)], width: 1.6, strength },
    { points: [at(size * 0.22, 3.5), at(size * 0.86, 2.5)], width: 1.1, strength: strength * 0.75 }
  ];
};

export const groundStrokes: readonly GroundStroke[] = [ridge, ...SCATTER.flatMap(strokesFor)];

/** Where the pattern's left edge sits on screen after this much travel. */
export const groundMarkOffset = (distanceTravelled: number) => {
  const travelled = distanceTravelled % GROUND_MARK_PERIOD;
  return travelled === 0 ? 0 : -travelled;
};
