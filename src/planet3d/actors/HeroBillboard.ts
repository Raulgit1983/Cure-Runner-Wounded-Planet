import { Group, Mesh, PlaneGeometry, Vector3, type PerspectiveCamera, type Texture } from 'three';
import type { CharacterPoseSet, PlayableCharacter } from '@/game/content/playableCharacters';
import {
  isAirPoseState,
  resolveCharacterPoseState,
  type AirPoseState,
  type CharacterPoseState
} from '@/game/systems/character/characterPoseState';
import { HERO_HEIGHT, PLANET_RADIUS } from '../content/worldConfig';
import type { Disposer } from '../render/disposer';
import { createGroundShadow } from './groundShadow';
import { createSpriteMaterial, loadDrawing } from './spriteMaterial';

/**
 * What the run model tells the drawing. Heights are world units; `velocityY`
 * is in the 2D game's pixels per second (negative = rising) because the shared
 * pose resolver is tuned in those units.
 */
export interface HeroMotion {
  height: number;
  velocityY: number;
  grounded: boolean;
  hitLockSeconds: number;
  landingLockSeconds: number;
  finished: boolean;
}

export interface HeroBillboard {
  readonly node: Group;
  readonly motion: HeroMotion;
  readonly pose: CharacterPoseState;
  castShadow: boolean;
  /** 1 = solid. The moment after a hit he is a little see-through, never blinking. */
  opacity: number;
  update(time: number, camera: PerspectiveCamera): void;
}

const RUN_FPS = 10;
const RUN_CYCLE = ['runContact', 'runPass', 'runPush', 'runPass'] as const;
const POSE_KEYS: Record<Exclude<CharacterPoseState, 'run'>, keyof CharacterPoseSet> = {
  finish: 'finishAwakened',
  hit: 'hit',
  landing: 'landing',
  'jump-rise': 'jumpRise',
  'jump-apex': 'jumpApex',
  'jump-fall': 'jumpFall'
};

export const createHeroBillboard = async (
  character: PlayableCharacter,
  anisotropy: number,
  disposer: Disposer
): Promise<HeroBillboard> => {
  const textures = new Map<keyof CharacterPoseSet, Texture>();
  await Promise.all(
    (Object.keys(character.poses) as Array<keyof CharacterPoseSet>).map(async (key) => {
      const pose = character.poses[key];
      if (pose) textures.set(key, await loadDrawing(pose.url, anisotropy, disposer));
    })
  );
  const resting = textures.get('main');
  if (!resting) throw new Error('The hero needs a resting pose.');

  // Everything is measured from the drawing's alpha bounds, never the canvas.
  const metrics = character.artMetrics;
  const unitsPerPixel = HERO_HEIGHT / (metrics.portrait.bottom - metrics.portrait.top);
  const width = metrics.sourceWidth * unitsPerPixel;
  const height = metrics.sourceHeight * unitsPerPixel;
  const feet = metrics.groundedBaselineRow * unitsPerPixel;
  const centre = ((metrics.portrait.left + metrics.portrait.right) / 2) * unitsPerPixel;

  const geometry = disposer.add(new PlaneGeometry(width, height));
  geometry.translate(width / 2 - centre, feet - height / 2, 0);
  const material = disposer.add(createSpriteMaterial(resting));
  const sprite = new Mesh(geometry, material);
  sprite.renderOrder = 10;

  const shadow = createGroundShadow(
    {
      width: 2.3,
      canvas: height,
      footline: 1 - metrics.groundedBaselineRow / metrics.sourceHeight,
      across: new Vector3(-0.35, 0, 0.94),
      away: new Vector3(2.3, 0, 0.85)
    },
    resting,
    disposer
  );

  const node = new Group();
  node.add(shadow.cast, shadow.blob, sprite);

  const motion: HeroMotion = {
    height: 0,
    velocityY: 0,
    grounded: true,
    hitLockSeconds: 0,
    landingLockSeconds: 0,
    finished: false
  };
  let pose: CharacterPoseState = 'run';
  let previousAirState: AirPoseState | null = null;

  return {
    node,
    motion,
    get pose() {
      return pose;
    },
    get opacity() {
      return material.uniforms.uOpacity.value as number;
    },
    set opacity(value) {
      material.uniforms.uOpacity.value = value;
    },
    get castShadow() {
      return shadow.castEnabled;
    },
    set castShadow(value) {
      shadow.castEnabled = value;
    },
    update(time, camera) {
      pose = resolveCharacterPoseState({
        finishResolved: motion.finished,
        hitLockSeconds: motion.hitLockSeconds,
        landingLockSeconds: motion.landingLockSeconds,
        grounded: motion.grounded,
        velocityY: motion.velocityY,
        previousAirState
      });
      previousAirState = isAirPoseState(pose) ? pose : null;
      const key =
        pose === 'run'
          ? RUN_CYCLE[Math.floor(time * RUN_FPS) % RUN_CYCLE.length]
          : POSE_KEYS[pose];
      const texture = textures.get(key) ?? resting;
      material.uniforms.uMap.value = texture;
      shadow.setSilhouette(texture);
      sprite.position.set(0, PLANET_RADIUS + motion.height, 0);
      sprite.quaternion.copy(camera.quaternion);
      shadow.update(0, 0, motion.height);
    }
  };
};
