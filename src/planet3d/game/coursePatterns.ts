/**
 * The course as data. Every phrase is eight beats (two bars). A `jump` is
 * described by the beat of its highest point, because that is where the hazard
 * and the middle note sit; the take-off follows from the physics.
 *
 * Rules the tests hold these tables to: jumps with a hazard are at least three
 * beats apart, also across two phrases, and ground notes keep one beat of
 * distance from any hazard.
 */
export type HazardKind = 'thorns' | 'snag';

export interface JumpPlan {
  /** Beat of the highest point, inside the phrase. */
  apex: number;
  hazard?: HazardKind;
  /** A second tap in the air. */
  double?: boolean;
  /** Notes along the arc, in beats from the highest point. */
  notes: readonly number[];
}

export interface PhrasePlan {
  id: string;
  jumps: readonly JumpPlan[];
  /** Beats with a note at running height. */
  ground: readonly number[];
}

export const PHRASE_BEATS = 8;

const ARC = [-0.5, 0, 0.5] as const;
/**
 * Over a hazard the last note waits a little further on: seen from the hero it
 * would otherwise hang exactly in front of what has to be jumped.
 */
const OVER = [-0.5, 0, 0.65] as const;

/** Always first: run through notes, hop once, then meet one hazard. */
export const openingPhrases: readonly PhrasePlan[] = [
  { id: 'first-notes', jumps: [{ apex: 6, notes: ARC }], ground: [2, 3, 4] },
  { id: 'first-thorns', jumps: [{ apex: 4, hazard: 'thorns', notes: OVER }], ground: [1, 7] }
];

/** Three movements: night, teal, dawn. */
export const movementPhrases: ReadonlyArray<readonly PhrasePlan[]> = [
  [
    { id: 'n-arc', jumps: [{ apex: 4, hazard: 'thorns', notes: OVER }], ground: [1, 7] },
    { id: 'n-late', jumps: [{ apex: 6, hazard: 'thorns', notes: [0, 0.65] }], ground: [1, 2, 3] },
    {
      id: 'n-hop-thorns',
      jumps: [
        { apex: 2, notes: [0] },
        { apex: 6, hazard: 'thorns', notes: OVER }
      ],
      ground: [4]
    },
    { id: 'n-early', jumps: [{ apex: 3, hazard: 'thorns', notes: [-0.5, 0] }], ground: [5, 6, 7] }
  ],
  [
    { id: 't-snag', jumps: [{ apex: 4, hazard: 'snag', notes: OVER }], ground: [1, 6, 7] },
    {
      id: 't-pair',
      jumps: [
        { apex: 2, hazard: 'thorns', notes: [0] },
        { apex: 6, hazard: 'thorns', notes: OVER }
      ],
      ground: [4]
    },
    { id: 't-high', jumps: [{ apex: 4, double: true, notes: [-0.5, 0, 0.5] }], ground: [1, 7] },
    { id: 't-run', jumps: [{ apex: 6, hazard: 'snag', notes: [0, 0.65] }], ground: [1, 2, 3] },
    {
      id: 't-snag-hop',
      jumps: [
        { apex: 2, hazard: 'snag', notes: OVER },
        { apex: 6, notes: [0] }
      ],
      ground: [4]
    }
  ],
  [
    {
      id: 'd-gallop',
      jumps: [
        { apex: 2, hazard: 'thorns', notes: [0, 0.65] },
        { apex: 5, hazard: 'thorns', notes: [0] }
      ],
      ground: [7]
    },
    {
      id: 'd-leap',
      jumps: [
        { apex: 3, hazard: 'snag', notes: OVER },
        { apex: 6, hazard: 'thorns', notes: [0] }
      ],
      ground: [1]
    },
    {
      id: 'd-high',
      jumps: [{ apex: 4, double: true, hazard: 'snag', notes: OVER }],
      ground: [1, 7]
    },
    {
      id: 'd-steps',
      jumps: [
        { apex: 2, hazard: 'thorns', notes: [0] },
        { apex: 6, hazard: 'snag', notes: OVER }
      ],
      ground: [4]
    }
  ]
];

/** A breath: open air every fourth phrase, and whenever hits pile up. */
export const breathPhrases: readonly PhrasePlan[] = [
  { id: 'b-hop', jumps: [{ apex: 5, notes: ARC }], ground: [1, 2] },
  { id: 'b-walk', jumps: [], ground: [2, 3, 4, 6] }
];
export const BREATH_EVERY = 4;

/** Beats per minute of each movement. Ground speed follows it. */
export const MOVEMENT_BPM: readonly number[] = [112, 120, 130];
