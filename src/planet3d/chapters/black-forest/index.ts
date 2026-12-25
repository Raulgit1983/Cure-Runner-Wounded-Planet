import type { ChapterModule } from '../../contracts';
import { createChapterMusic } from '../../audio/chapterMusic';
import { songs } from '../../scores/songs';
import { createFound } from './found';
import { createHazards } from './hazards';
import { createForestWorld } from './world';

const written = songs['black-forest'];

/** Mateo's Black Forest: it is already watching and already breathing. */
export const chapter: ChapterModule = {
  drawings: [],
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: (kit) => createForestWorld(kit),
  run: { createHazards, createFound }
};
