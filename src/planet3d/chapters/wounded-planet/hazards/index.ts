import { Object3D } from 'three';
import type { CourseHazard, HazardField, Kit, World } from '../../../contracts';
import { ToyBuilder } from '../../../render/toy';
import type { Creature, Moment } from './creature';
import { createFlock } from './flock';
import { createHound } from './hound';
import { createSludge } from './sludge';
import { createSnag, createThorns } from './thorns';
import { createWarden } from './warden';

/**
 * What stands in the way in Mateo's first world. To jump over: thorns or a heap
 * of mud (narrow), a knotted root or a guard dog (wide). To pass under: a lamp
 * that watches. They take turns, so a song is never the same thing twice.
 */
const TURNS = {
  narrow: ['thorns', 'sludge'],
  wide: ['snag', 'hound'],
  high: ['warden', 'warden']
} as const;
type Family = keyof typeof TURNS;
type Kind = (typeof TURNS)[Family][number];

/** Copies of one kind that can be seen at once. */
const COPIES = 3;
/** Hazards remembered at once: more than twelve beats can hold. */
const POOL = 12;
/** Radians of ground from the hero. Beyond these the planet or the frame hides them. */
const IN_SIGHT = { behind: -0.75, low: 0.95, high: 1.3 };

const familyOf = (hazard: CourseHazard): Family =>
  hazard.form === 'high' ? 'high' : hazard.variant === 1 ? 'wide' : 'narrow';

interface Piece {
  /** Its place on the ground; the creature is posed there and drawn. */
  readonly place: Object3D;
  used: boolean;
  id: number;
  beat: number;
  high: boolean;
  kind: Kind;
  calmed: number;
  crumpled: number;
}

export const createHazards = (kit: Kit, world: World): HazardField => {
  const creatures: Record<Kind, Creature> = {
    thorns: createThorns(),
    sludge: createSludge(),
    snag: createSnag(),
    hound: createHound(),
    warden: createWarden()
  };
  const kinds = Object.keys(creatures) as Kind[];
  const flocks = kinds.map((kind) => {
    const creature = creatures[kind];
    const builder = new ToyBuilder();
    creature.build(builder);
    const flock = createFlock(kit, builder, creature.bones.length, COPIES);
    world.ground.add(creature.bones[0], flock.node);
    return { kind, creature, flock };
  });

  const pieces = Array.from({ length: POOL }, (): Piece => {
    const place = new Object3D();
    world.ground.add(place);
    return { place, used: false, id: 0, beat: 0, high: false, kind: 'thorns', calmed: 0, crumpled: 0 };
  });
  /** How many of each family have come in this run, to take turns. */
  const come: Record<Family, number> = { narrow: 0, wide: 0, high: 0 };
  let lastId = -Infinity;
  const moment: Moment = { beats: 0, near: 0, calmed: 0, crumpled: 0, home: 0, life: 1, id: 0 };

  const welcome = (hazard: CourseHazard, beatAngle: number) => {
    const free = pieces.find((piece) => !piece.used);
    if (!free) return;
    // Beats go on from one lap to the next, the numbers begin again: a new lap.
    if (hazard.id <= lastId) come.narrow = come.wide = come.high = 0;
    lastId = hazard.id;
    const family = familyOf(hazard);
    free.used = true;
    free.id = hazard.id;
    free.beat = hazard.beat;
    free.high = family === 'high';
    free.kind = TURNS[family][come[family]++ % 2];
    free.calmed = free.crumpled = 0;
    world.placeOnTrack(free.place, hazard.beat * beatAngle);
  };

  return {
    update({ hazards, beatAngle }, seconds, retreat, beats, calm) {
      for (const piece of pieces) {
        if (!piece.used) continue;
        let hazard: CourseHazard | undefined;
        for (const entry of hazards) if (entry.id === piece.id && entry.beat === piece.beat) hazard = entry;
        if (hazard) {
          // Over once he is past it, whether he cleared it or ran into it.
          const over = hazard.state === 'cleared' || (hazard.state === 'touched' && beats > piece.beat + 0.7);
          piece.calmed += ((over ? 1 : 0) - piece.calmed) * (1 - Math.exp(-seconds * 13));
          piece.crumpled += ((hazard.state === 'touched' ? 1 : 0) - piece.crumpled) * (1 - Math.exp(-seconds * 10));
        } else {
          // Left behind, or sent home by the ending.
          piece.calmed += (1 - piece.calmed) * (1 - Math.exp(-seconds * 13));
          if (retreat <= 0 || retreat >= 1) piece.used = false;
        }
      }
      for (const hazard of hazards) {
        let known = false;
        for (const piece of pieces) known ||= piece.used && piece.id === hazard.id && piece.beat === hazard.beat;
        if (!known) welcome(hazard, beatAngle);
      }

      moment.beats = beats;
      moment.home = retreat;
      // Reduced motion: they still keep the beat, but hardly.
      moment.life = calm ? 0.2 : 1;
      for (const { kind, creature, flock } of flocks) {
        flock.clear();
        const [root] = creature.bones;
        for (const piece of pieces) {
          if (!piece.used || piece.kind !== kind) continue;
          const near = piece.beat - beats;
          const angle = near * beatAngle;
          if (angle < IN_SIGHT.behind || angle > (piece.high ? IN_SIGHT.high : IN_SIGHT.low)) continue;
          moment.near = near;
          moment.calmed = piece.calmed;
          moment.crumpled = piece.crumpled;
          moment.id = piece.id;
          root.position.copy(piece.place.position);
          root.quaternion.copy(piece.place.quaternion);
          // The ending sends them home: down into the ground they came from.
          root.scale.setScalar(Math.max(0.001, 1 - retreat));
          creature.move(moment);
          flock.add(creature.bones, piece.calmed);
        }
      }
    }
  };
};
