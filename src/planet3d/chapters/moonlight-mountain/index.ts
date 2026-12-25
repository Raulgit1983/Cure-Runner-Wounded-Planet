import type { ChapterModule } from '../../contracts';
import { createChapterMusic } from '../../audio/chapterMusic';
import { songs } from '../../scores/songs';
import { createPlanetWorld, planetDrawings } from '../../world/planetWorld';
import { createFound } from './found';
import { createHazards } from './hazards';
import { skin } from './skin';

const written = songs['moonlight-mountain'];

/** Placeholder world, final song. The builder of this chapter owns the folder. */
export const chapter: ChapterModule = {
  drawings: planetDrawings,
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: (kit) => createPlanetWorld(kit, skin),
  run: { createHazards, createFound }
};
