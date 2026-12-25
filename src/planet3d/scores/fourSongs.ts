import type { ChapterId, WrittenPhrase, WrittenScore } from '../contracts';
import { phraseBeats } from '../game/notation';
import { songs } from './songs';

/** One phrase of an ending: whose it is and when it starts, in beats. */
export interface EndingPart {
  readonly score: WrittenScore;
  readonly phrase: WrittenPhrase;
  readonly from: number;
}

const inARow = (list: ReadonlyArray<readonly [ChapterId, string]>): EndingPart[] => {
  let from = 0;
  return list.map(([chapter, id]) => {
    const score = songs[chapter];
    const part = { score, phrase: score.phrases[id], from };
    from += phraseBeats(score);
    return part;
  });
};

/**
 * The song that closes the journey: how each world's tune begins, one after the
 * other without a pause, and then the planet's own way home. The negra never
 * changes; only the bar does (the moon counts three). 38 beats.
 */
export const fourSongs: readonly EndingPart[] = inARow([
  ['wounded-planet', 'A1'],
  ['moonlight-mountain', 'A1'],
  ['black-forest', 'A1'],
  ['chomper', 'M'],
  ['wounded-planet', 'A4']
]);

const themes = new Map<ChapterId, readonly EndingPart[]>();

/** What plays whole when a chapter is done: its home theme, or the four songs. */
export const endingOf = (score: WrittenScore): readonly EndingPart[] => {
  if (score.chapter === 'chomper') return fourSongs;
  const known = themes.get(score.chapter);
  if (known) return known;
  const parts = inARow(score.theme.map((id) => [score.chapter, id] as const));
  themes.set(score.chapter, parts);
  return parts;
};
