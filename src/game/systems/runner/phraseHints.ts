import type { RunnerPhrase } from '@/game/content/runnerPhrases';

/**
 * How far ahead of the hero (at x = 100 on a 360 px screen) an obstacle is when
 * its hint appears: just inside the right edge, a little over a second before
 * contact. Any earlier and the line names something the player cannot see yet.
 */
export const HINT_LEAD_PX = 230;

/**
 * The x, inside a phrase, of the thing its hint talks about: the near edge of a
 * ledge, else the first hazard, else the first item.
 */
export const phraseHintAnchorX = (phrase: RunnerPhrase): number => {
  const platformEdges: number[] = [];
  const hazards: number[] = [];

  for (const item of phrase.items) {
    if (item.kind === 'platform') platformEdges.push(item.x - item.width / 2);
    if (item.kind === 'hazard') hazards.push(item.x);
  }

  const subjects = platformEdges.length > 0 ? platformEdges : hazards;

  return Math.min(...(subjects.length > 0 ? subjects : phrase.items.map((item) => item.x)));
};
