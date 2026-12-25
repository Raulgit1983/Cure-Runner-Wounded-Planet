import { createChapterMusic } from '../../audio/chapterMusic';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { ChapterModule } from '../../contracts';
import { songs } from '../../scores/songs';
import { createArena } from './arena';
import { createEncounterMode } from './encounterMode';

const written = songs.chomper;

/** The encounter with Chomper on the far shore of the forest. */
export const chapter: ChapterModule = {
  drawings: [],
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: createArena,
  createMode: createEncounterMode,
  /** More from the side than the run, so the distance ahead can be judged. */
  shot: {
    portrait: { position: [-3.0, PLANET_RADIUS + 3.0, 13.6], target: [1.42, PLANET_RADIUS + 2.05, 0], fov: 45 },
    landscape: { position: [-2.4, PLANET_RADIUS + 3.4, 13.2], target: [1.6, PLANET_RADIUS + 3, 0], fov: 34 }
  }
};
