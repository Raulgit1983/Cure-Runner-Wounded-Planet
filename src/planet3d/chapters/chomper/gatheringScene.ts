import { AdditiveBlending, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { listSelectableCharacters } from '@/game/content/playableCharacters';
import { createBeads, type Bead } from '../../camera/beads';
import { createHero } from '../../characters';
import { chapterOrder } from '../registry';
import { PLANET_RADIUS } from '../../content/worldConfig';
import type { HeroActor, Kit, Stage } from '../../contracts';
import { mix, smoothstep } from '../../core/random';
import { createDisposer } from '../../render/disposer';
import type { Toy } from '../../render/toy';
import type { Arena } from './arena';
import { createBack } from './backs';
import { beadWorlds, createGatheringState, gatheringAt, SONG_BEATS } from './gathering';
import { SKY_DISTANCE, skyRoom, type TuneHome } from './songLights';

/**
 * The gathering at the shore on the stage: the two friends who were not chosen,
 * the three worlds in the sky and the wide shot that holds everybody. `gathering.ts`
 * says when; here is only where.
 */
export interface GatheringScene {
  /** Makes one of its parts, the next one each time, so that no picture waits long. */
  prepare(): void;
  /** How far the closing song is, in beats. */
  step(beat: number): void;
  /** After every placement. */
  place(seconds: number): void;
  /** Back to the shore as it was. */
  clear(): void;
}

/** Of the worlds in the sky: middle and radius, in the units of the lights of the song. */
const UPRIGHT = { places: [[-0.59, 0.31], [0, 0.45], [0.59, 0.31]], radius: 0.17 } as const;
/** On a phone on its side: smaller, and to the right of the trees. */
const SIDEWAYS = { places: [[-0.18, 0.36], [0.5, 0.45], [1.18, 0.33]], radius: 0.135 } as const;
const sidewaysOf = ({ aspect }: PerspectiveCamera) => smoothstep(1, 1.6, aspect);
/** Of its light on the sky around it, in radii. */
const GLOW = 3.1;
/** Where they wait: behind the curve of the water. */
const UNDER = -0.62;
/** The beads were drawn to be seen from here. */
const BEAD_LENS = Math.atan2(-0.9, 0.44);

/** The friends beside the hero: across, towards us. */
const FRIENDS = [
  { x: -1.75, z: 0.35 },
  { x: -3.2, z: -0.3 }
] as const;
/** The way they come, so that they pass between the grass. */
const PATH_Z = -0.55;
/** World units they run in one beat. */
const STRIDE = 2.25;
/** From a face to us to a back three quarters to us, over his right shoulder. */
const AWAY = 2.3;
/** Running they look where they go. */
const AHEAD = 0.6;
/** Tiburoncín from behind. */
const SHARK_AWAY = 2.45;

/** Everybody fits between these two, and this much of the sky over them. */
const CAST = { left: -4.65, right: 5.35, tall: 5.6 };
const FOV = 40;
/** From the group to the lens: a little from the left and from above. */
const FROM = new Vector3(-0.14, 0.13, 1).normalize();
/** Where they stand, up from the lower edge: 0 the middle, -1 the edge. */
const LEVEL = -0.44;

export const homesFor = (camera: PerspectiveCamera) => (line: number): TuneHome => {
  const from = UPRIGHT.places[line];
  if (!from) return { x: 0, y: 0, goes: 0 };
  const to = SIDEWAYS.places[line];
  const k = sidewaysOf(camera);
  return { x: mix(from[0], to[0], k), y: mix(from[1], to[1], k), goes: 1 };
};

/** The light of a world on the sky behind it. */
const createGlow = ({ disposer }: Kit, plane: PlaneGeometry) => {
  const power = { value: 0 };
  const mesh = new Mesh(
    plane,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-gathering-glow',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPower: power },
        vertexShader: `varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uPower; varying vec2 vAt;
          void main() {
            float r = length(vAt);
            gl_FragColor = vec4(vec3(1.0, 0.84, 0.52) * exp(-r * r * 4.5) * smoothstep(1.0, 0.5, r) * uPower, 1.0);
          }`
      })
    )
  );
  return { mesh, power };
};

export const createGatheringScene = (stage: Stage, kit: Kit, calm: () => boolean): GatheringScene => {
  const { rig, shark } = stage;
  const arena = stage.world as Arena;
  const disposer = createDisposer();
  kit.disposer.onDispose(() => disposer.dispose());
  const own: Kit = { ...kit, disposer };
  const state = createGatheringState();

  let beads: { bead: Bead; index: number }[] = [];
  const friends: (HeroActor | undefined)[] = [undefined, undefined];
  // Light things, and the only ones with a shader of their own: here from the start,
  // so that it is compiled with the rest of the shore, behind the veil.
  const plane = own.disposer.add(new PlaneGeometry(2, 2));
  const glows = beadWorlds.map(() => createGlow(own, plane));
  for (const { mesh } of glows) {
    mesh.visible = false;
    arena.node.add(mesh);
  }
  /** Of the two friends and, last, of the hero. */
  const backs: (Toy | null)[] = [null, null, null];
  const HERO = 2;
  const addBack = (index: number, actor: HeroActor) => {
    const back = createBack(actor, own);
    if (back) arena.node.add(back.node);
    backs[index] = back;
  };
  const poseBack = (index: number, turned: boolean) => {
    const back = backs[index];
    if (!back) return;
    back.node.visible = turned;
    if (turned) back.pose();
  };
  let asked = 0;
  /** Held until the shore is left, so that the browser keeps them. */
  const drawings: HTMLImageElement[] = [];
  let gone = false;
  disposer.onDispose(() => {
    gone = true;
  });
  const parts = [
    ...[0, 1].map((index) => () => {
      const { id } = stage.hero;
      // Alfredito is drawn as Devi here; an old saved choice may still be his.
      const chosen = id === 'hero' ? 'devi' : id;
      const other = listSelectableCharacters().map((character) => character.id).filter((one) => one !== chosen)[index];
      const keep = (actor: HeroActor) => {
        if (gone) return disposer.dispose();
        actor.node.visible = false;
        arena.node.add(actor.node);
        friends[index] = actor;
        addBack(index, actor);
      };
      const made = createHero(other, own);
      if ('then' in made) void made.then(keep);
      else keep(made);
    }),
    () => {
      // The poster opens on their drawings: fetched now, they are there in its first picture.
      for (const { poses } of listSelectableCharacters()) {
        const drawing = new Image();
        drawing.src = poses.finishAwakened?.url ?? poses.main.url;
        drawing.decode().catch(() => undefined);
        drawings.push(drawing);
      }
      addBack(HERO, stage.hero);
      const made = createBeads(own);
      beads = beadWorlds.map((world, index) => ({ bead: made[chapterOrder.indexOf(world)], index }));
      for (const { bead } of beads) {
        bead.node.visible = false;
        arena.node.add(bead.node);
      }
    }
  ];

  // --------------------------------------------------------------- the shot
  const wideAt = new Vector3();
  const wideTurn = new Quaternion();
  const point = new Vector3();
  const helper = new PerspectiveCamera();
  const room = { wide: 1, half: 1 };
  /** Everybody in the picture, whatever its shape: the group low, the sky over it. */
  const wideShot = (camera: PerspectiveCamera) => {
    const slope = Math.tan((FOV * Math.PI) / 360);
    const half = Math.max(CAST.tall, (CAST.right - CAST.left) / 2 / camera.aspect);
    const distance = half / slope;
    point.set((CAST.left + CAST.right) / 2, PLANET_RADIUS + 0.4, 0);
    wideAt.copy(point).addScaledVector(FROM, distance);
    if (!calm()) wideAt.y += Math.sin(stage.time * 0.8) * 0.06;
    point.y -= LEVEL * half;
    helper.position.copy(wideAt);
    helper.lookAt(point);
    wideTurn.copy(helper.quaternion);
  };
  const shoot = (camera: PerspectiveCamera) => {
    if (state.shot <= 0) return;
    wideShot(camera);
    camera.position.lerp(wideAt, state.shot);
    camera.quaternion.slerp(wideTurn, state.shot);
    camera.fov = mix(camera.fov, FOV, state.shot);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  // ------------------------------------------------------------- who looks where
  /**
   * Faces always go with the lens. To turn somebody round, he is shown a lens that
   * stands elsewhere: this way his shadow stays where the light puts it.
   */
  const lens = new PerspectiveCamera();
  lens.matrixAutoUpdate = lens.matrixWorldAutoUpdate = false;
  const up = new Vector3(0, 1, 0);
  const turnedFrom = (x: number, y: number, z: number, angle: number) => {
    const { camera } = rig;
    point.set(x, y, z);
    lens.position.copy(camera.position).sub(point).applyAxisAngle(up, angle).add(point);
    lens.matrixWorld.copy(camera.matrixWorld);
    return lens;
  };

  const stand = new Vector3();
  const placeFriend = (index: number, seconds: number) => {
    const actor = friends[index];
    const now = state.friends[index];
    if (!actor) return;
    actor.node.visible = now.here;
    poseBack(index, false);
    if (!now.here) return;
    const spot = FRIENDS[index];
    // Along the track, over the curve of the shore.
    const angle = (spot.x - now.toGo * STRIDE) / PLANET_RADIUS;
    const z = mix(spot.z, PATH_Z, smoothstep(0, 1.6, now.toGo));
    stand.set(Math.sin(angle), Math.cos(angle), z / PLANET_RADIUS).normalize();
    actor.node.quaternion.setFromUnitVectors(up, stand);
    actor.node.updateMatrixWorld();
    stand.multiplyScalar(PLANET_RADIUS);
    const turned = now.running ? AHEAD * (1 - now.look) + AWAY * now.look : AWAY * now.look;
    actor.update(stage.time, seconds, turnedFrom(stand.x, stand.y, stand.z, turned), calm());
    poseBack(index, now.look > 0);
  };

  return {
    prepare() {
      const part = parts[asked];
      asked += 1;
      part?.();
    },
    step(beat) {
      const { picture } = state;
      gatheringAt(beat, calm(), state);
      if (state.picture !== picture && calm()) stage.dissolve?.(0.9);
      arena.shoot = shoot;
      const { clock, hero } = stage;
      hero.motion.finished = state.heroLook === 0 && (beat < SONG_BEATS / 2 || state.finished);
      for (let i = 0; i < friends.length; i += 1) {
        const actor = friends[i];
        if (!actor) continue;
        const { motion } = actor;
        motion.beats = clock.beats;
        motion.pace = state.friends[i].running ? 1 : 0;
        motion.finished = state.finished;
        actor.castShadow = hero.castShadow;
      }
    },
    place(seconds) {
      const { camera } = rig;
      const still = calm();
      for (let i = 0; i < friends.length; i += 1) placeFriend(i, seconds);
      if (state.heroLook > 0) stage.hero.update(stage.time, 0, turnedFrom(0, PLANET_RADIUS, 0, AWAY * state.heroLook), still);
      poseBack(HERO, state.heroLook > 0);
      if (state.sharkLook > 0) {
        point.copy(shark.position).add(shark.node.position);
        shark.update(stage.time, 0, 0, turnedFrom(point.x, point.y, point.z, SHARK_AWAY * state.sharkLook), still);
      }
      skyRoom(camera, room);
      const sideways = sidewaysOf(camera);
      const radius = mix(UPRIGHT.radius, SIDEWAYS.radius, sideways) * room.wide;
      const facing = Math.atan2(FROM.x, FROM.z) - BEAD_LENS;
      for (const { bead, index } of beads) {
        const glow = glows[index];
        const { up: risen, light, ring } = state.beads[index];
        bead.node.visible = glow.mesh.visible = risen > 0;
        if (!bead.node.visible) continue;
        const x = mix(UPRIGHT.places[index][0], SIDEWAYS.places[index][0], sideways);
        const y = mix(UPRIGHT.places[index][1], SIDEWAYS.places[index][1], sideways);
        bead.node.position
          .set(x * room.wide, mix(UNDER, y, risen) * room.half, -SKY_DISTANCE)
          .applyQuaternion(camera.quaternion)
          .add(camera.position);
        bead.node.scale.setScalar(radius * (1 + (still ? 0 : 0.05 * ring)));
        bead.node.rotation.y = facing + (still ? 0 : Math.sin(stage.time * 0.5 + index * 2) * 0.2);
        bead.lit = light * (1.12 + 0.3 * ring);
        glow.mesh.position.copy(bead.node.position).sub(camera.position).multiplyScalar(1.06).add(camera.position);
        glow.mesh.quaternion.copy(camera.quaternion);
        glow.mesh.scale.setScalar(radius * GLOW * 1.06);
        glow.power.value = light * (0.34 + 0.3 * ring);
      }
    },
    clear() {
      arena.shoot = null;
      gatheringAt(-100, false, state);
      for (const actor of friends) if (actor) actor.node.visible = false;
      for (const back of backs) if (back) back.node.visible = false;
      for (const { bead } of beads) bead.node.visible = false;
      for (const { mesh } of glows) mesh.visible = false;
    }
  };
};
