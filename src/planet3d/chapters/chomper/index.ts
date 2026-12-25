import { createChapterMusic } from '../../audio/chapterMusic';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { ChapterModule } from '../../contracts';
import { songs } from '../../scores/songs';
import { createPlanetWorld, planetDrawings } from '../../world/planetWorld';
import { createEncounterMode } from './encounterMode';
import { skin } from './skin';

const written = songs.chomper;

/** Real rules, placeholder pictures. The builder of this chapter owns the folder. */
export const chapter: ChapterModule = {
  drawings: planetDrawings,
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: (kit) => createPlanetWorld(kit, skin),
  createMode: createEncounterMode,
  /** More from the side than the run, so the distance ahead can be judged. */
  shot: {
    portrait: { position: [-3.0, PLANET_RADIUS + 3.0, 13.6], target: [1.45, PLANET_RADIUS + 1.7, 0], fov: 47 },
    landscape: { position: [-2.4, PLANET_RADIUS + 3.4, 13.2], target: [1.6, PLANET_RADIUS + 3, 0], fov: 34 }
  }
};
