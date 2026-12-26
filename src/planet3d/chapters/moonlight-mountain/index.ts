import type { ChapterModule, World } from '../../contracts';
import { createChapterMusic } from '../../audio/chapterMusic';
import { songs } from '../../scores/songs';
import { createMountainFound } from './found';
import { createMountainHazards } from './hazards';
import { createMountainUniforms } from './mirror';
import { moonDrawings } from '../../world/moonTexture';
import { createMountainWorld, type MountainWorld } from './world';

const written = songs['moonlight-mountain'];
/** The moon of this world, for whatever else has to shine with it. */
const sharedOf = (world: World) => (world as MountainWorld).shared;

/** World 2: Mateo's "Moonlight Mountain", with his two notes as rules: it mirrors, and the moon shines to the beat. */
export const chapter: ChapterModule = {
  drawings: moonDrawings,
  music: { written, create: (context, destination) => createChapterMusic(written, context, destination) },
  createWorld: createMountainWorld,
  run: {
    createHazards: (kit, world) => createMountainHazards(kit, world, sharedOf(world)),
    // The found object is made without its world; it carries its own moonlight.
    createFound: (kit) => createMountainFound(kit, createMountainUniforms())
  }
};
