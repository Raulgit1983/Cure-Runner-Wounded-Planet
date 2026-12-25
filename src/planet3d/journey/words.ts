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
  return { title, line: framing, begin: cta, end: STAGE_OVERLAY_COPY[id] };
};
