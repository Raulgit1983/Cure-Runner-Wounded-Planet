import { createChapterMusic } from '../../audio/chapterMusic';
import type { ChapterModule } from '../../contracts';
import { songs } from '../../scores/songs';
import { createArena } from './arena';
import { createEncounterMode } from './encounterMode';
import { fetchGatheringFile } from './gatheringFile';
import { SHOT } from './shot';

const written = songs.chomper;

/** The encounter with Chomper on the far shore of the forest. */
export const chapter: ChapterModule = {
  drawings: [],
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  async createWorld(kit) {
    // The debug handle runs to the ending without a pause: there its file must be here first.
    if (import.meta.env.DEV) await fetchGatheringFile();
    return createArena(kit);
  },
  createMode: createEncounterMode,
  shot: SHOT
};
