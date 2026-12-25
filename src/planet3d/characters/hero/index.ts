import { Color, Group, Vector3 } from 'three';
import {
  isAirPoseState,
  resolveCharacterPoseState,
  type CharacterPoseInput,
  type CharacterPoseState
} from '@/game/systems/character/characterPoseState';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { CreateHero, HeroMotion } from '../../contracts';
import { clamp01, mix } from '../../core/random';
import { createToy } from '../../render/toy';
import { createGroundShadow } from '../groundShadow';
import { createHeroMover, HERO_STYLES } from '../poses';
import { createDevi } from './devi';
import { createDivu } from './divu';
import { createLovu } from './lovu';
import { BONE, createHeroRig } from './rig';
import { drawSilhouette } from './silhouette';

/** One seed each, so that the three never blink together. */
const CAST = {
  devi: { model: createDevi, style: HERO_STYLES.devi, seed: 11 },
  lovu: { model: createLovu, style: HERO_STYLES.lovu, seed: 47 },
  divu: { model: createDivu, style: HERO_STYLES.divu, seed: 83 }
} as const;

/** The picture of his shadow: 2.2 units wide, feet at a tenth of its height. */
const SHADOW = { canvas: 2.2, footline: 0.1, ground: PLANET_RADIUS };
/** He looks up a little at a lens that stands above him. */
const LOOK_UP = 0.32;
const MOST_TILT = 0.2;
/** He stands on his ink, so that the line under him is not lost in the ground. */
const INK_LINE = 0.03;
/** What Chomper's three hits leave of the light of the eye and the gem. */
const TIRED_LIGHT = 0.42;

/**
 * Devi, Lovu and Divu as drawn toys. Everything hangs from `node`: whoever
 * moves, turns or scales it takes the figure and its shadow along.
 */
export const createHero: CreateHero = (id, kit) => {
  // Alfredito is not in the 3D journey; an old saved choice becomes Devi.
  const { model: build, style, seed } = CAST[id === 'hero' ? 'devi' : id];
  const model = build();
  const rig = createHeroRig(model, PLANET_RADIUS + INK_LINE);
  const toy = createToy(kit, model.builder, { bones: rig.bones, press: 0.95, wax: 1, marks: 0.8 });
  const mover = createHeroMover(style, seed);

  rig.apply(mover.pose, 0, 1, 0, 0);
  const shadow = createGroundShadow(
    {
      width: 2.5,
      canvas: SHADOW.canvas,
      footline: SHADOW.footline,
      across: new Vector3(-0.35, 0, 0.94),
      away: new Vector3(2.3, 0, 0.85),
      follow: true
    },
    drawSilhouette(toy, rig.bones, SHADOW, kit.disposer),
    kit.disposer
  );

  const node = new Group();
  // The first pivot is not drawn: it only has to follow the node.
  node.add(shadow.cast, shadow.blob, rig.bones[0], toy.node);

  const motion: HeroMotion = {
    height: 0,
    floor: 0,
    jumps: 0,
    energy: 1,
    velocityY: 0,
    grounded: true,
    hitLockSeconds: 0,
    landingLockSeconds: 0,
    finished: false,
    beats: 0,
    pace: 1
  };
  const lights = model.lights.map(({ bone, colour, strength }) => ({ part: toy.part(bone), colour: new Color(colour), strength }));
  const dimmed = [toy.part(BONE.eye), toy.part(BONE.gem)];
  const stand = new Vector3();
  let pose: CharacterPoseState = 'run';
  /** One question, asked again for every picture. */
  const asked: CharacterPoseInput = {
    finishResolved: false,
    hitLockSeconds: 0,
    landingLockSeconds: 0,
    grounded: true,
    velocityY: 0,
    previousAirState: null
  };
  let scale = 1;

  return {
    id,
    node,
    motion,
    get pose() {
      return pose;
    },
    get opacity() {
      return toy.opacity;
    },
    set opacity(value) {
      toy.opacity = value;
    },
    get shade() {
      return toy.shade;
    },
    set shade(value) {
      toy.shade = value;
    },
    get scale() {
      return scale;
    },
    set scale(value) {
      scale = value;
    },
    get castShadow() {
      return shadow.castEnabled;
    },
    set castShadow(value) {
      shadow.castEnabled = value;
    },
    update(_time, seconds, camera, calm) {
      // The name of the pose is for the others; the picture is continuous.
      asked.finishResolved = motion.finished;
      asked.hitLockSeconds = motion.hitLockSeconds;
      asked.landingLockSeconds = motion.landingLockSeconds;
      asked.grounded = motion.grounded;
      asked.velocityY = motion.velocityY;
      pose = resolveCharacterPoseState(asked);
      asked.previousAirState = isAirPoseState(pose) ? pose : null;
      mover.update(motion, seconds, calm);
      const { pose: now } = mover;

      // His face goes with the lens. The turn of the node is not counted, so
      // that somebody can turn him by hand on the entry card.
      node.updateWorldMatrix(true, false);
      stand.set(0, PLANET_RADIUS, 0).applyMatrix4(node.matrixWorld);
      const across = camera.position.x - stand.x;
      const deep = camera.position.z - stand.z;
      const above = Math.atan2(camera.position.y - stand.y - 0.8, Math.hypot(across, deep));
      const tilt = Math.min(MOST_TILT, Math.max(0, above * LOOK_UP));
      rig.apply(now, motion.height, scale, Math.atan2(across, deep), tilt);

      for (const { part, colour, strength } of lights) {
        const share = now.glow * strength;
        part.set(colour.r * share, colour.g * share, colour.b * share, 1);
      }
      for (const part of dimmed) part.w = mix(1, TIRED_LIGHT, clamp01(now.tired * 1.2));
      toy.pose();

      shadow.floor = motion.floor * scale;
      shadow.squash = now.stretch;
      shadow.update(0, 0, Math.max(0, motion.height - motion.floor) + now.hop, 1, scale);
    }
  };
};
