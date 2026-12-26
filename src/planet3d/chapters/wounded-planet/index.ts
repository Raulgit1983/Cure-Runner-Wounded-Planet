import type { ChapterModule } from '../../contracts';
import { createChapterMusic } from '../../audio/chapterMusic';
import { moods, moodStops, planetPalette } from '../../content/worldConfig';
import { songs } from '../../scores/songs';
import { moonDrawings } from '../../world/moonTexture';
import { createPlanetWorld } from '../../world/planetWorld';
import { createFound } from './found';
import { createHazards } from './hazards';

const written = songs['wounded-planet'];

export const chapter: ChapterModule = {
  drawings: moonDrawings,
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: (kit) => createPlanetWorld(kit, { palette: planetPalette, moods: { moods, stops: moodStops } }),
  run: { createHazards, createFound }
};
