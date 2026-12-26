import { CHOMPER_PANELS } from '@/game/content/chomperText';
import { journeyStages } from '@/game/content/journeyStages';
import { STAGE_OVERLAY_COPY, type StageOverlayCopy } from '@/game/content/overlayText';
import type { ChapterId } from '../contracts';

/** Every name and sentence of a world comes from the 2D game, by reference. */
export interface ChapterWords {
  title: string;
  line: string;
  begin: string;
  /** What is said at its end. Chomper has none: the poster follows. */
  end: Pick<StageOverlayCopy, 'finishTitle' | 'finishLabel' | 'finishBody'> | null;
}

export const wordsOf = (id: ChapterId): ChapterWords => {
  if (id === 'chomper') {
    const { title, body, action } = CHOMPER_PANELS.ready;
    return { title, line: body, begin: action, end: null };
  }
  const { title, framing, cta } = journeyStages[id].entry;
  const { finishTitle, finishLabel, finishBody } = STAGE_OVERLAY_COPY[id];
  // The card has its title right above: a body that begins with it says it twice.
  const said = `${finishTitle}. `;
  const body = finishBody.startsWith(said) ? finishBody.slice(said.length) : finishBody;
  return { title, line: framing, begin: cta, end: { finishTitle, finishLabel, finishBody: body } };
};
