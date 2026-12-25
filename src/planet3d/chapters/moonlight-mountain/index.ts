import type { ChapterModule } from '../../contracts';
import { createChapterMusic } from '../../audio/chapterMusic';
import { songs } from '../../scores/songs';
import { createFound } from './found';
import { createHazards } from './hazards';
import { createMountainWorld, mountainDrawings } from './world';

const written = songs['moonlight-mountain'];

/** World 2: Mateo's "Moonlight Mountain", with his two notes as rules: it mirrors, and the moon shines to the beat. */
export const chapter: ChapterModule = {
  drawings: mountainDrawings,
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: createMountainWorld,
  run: { createHazards, createFound }
};
