import { Group, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { ChapterId, HeroActor, Kit, Mark, SharkActor } from '../contracts';
import { chapterOrder } from '../chapters/registry';
import { moods, PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, mix, smoothstep } from '../core/random';
import { createGlyphs, roomOf } from '../play/glyphs';
import { createMoodBlender } from '../render/worldUniforms';
import { createBeads } from './beads';
import { createNightSky } from './nightSky';

/**
 * From one world to the next without a loading page. The camera backs off until
 * the world is a bead, hero and shark leap from it into the night, and they fly
 * for as long as the next world takes to arrive. Then its bead grows under them.
 *
 * The hero never really moves: he and the shark are drawn on top of the ball of
 * radius 10, so the beads and the stars go by around them.
 *
 *   leaving (the real world) -> flying (this film) -> arriving (the next one)
 */
export type VoyagePhase = 'off' | 'leaving' | 'flying' | 'arriving';

export interface Trip {
  from: ChapterId;
  to: ChapterId;
  /** Worlds that keep their light in the sky. */
  lit: readonly ChapterId[];
  /** Written notes of the world he leaves: they are his trail. */
  trail: readonly Mark[];
}

export interface Voyage {
  readonly node: Group;
  readonly phase: VoyagePhase;
  /** This part has shown all it had to show. */
  readonly done: boolean;
  begin(trip: Trip): void;
  /** From the real world to the film. */
  takeOff(): void;
  /** The next world is ready: come down when it looks right. */
  land(): void;
  /** From the film to the real world. */
  arrive(): void;
  finish(shark: SharkActor): void;
  /** Leaving and arriving: moves the camera between its own shot and the far one. */
  shoot(seconds: number, camera: PerspectiveCamera, hero: HeroActor, shark: SharkActor): void;
  /** One picture of the film. */
  fly(seconds: number, time: number, camera: PerspectiveCamera, hero: HeroActor, shark: SharkActor): void;
  /** Speeds the arrival up, after a tap. */
  hurry(): void;
}

/** Radius of the bead under him when the real world gives way to it. */
const BEAD = 1.15;
/** The same proportions with the real ball: he looks this much larger. */
export const FAR_SCALE = PLANET_RADIUS / BEAD;
const LEAVE = 1.05;
const RISE = 1.15;
const FALL = 1.05;
const ARRIVE = 1.0;
/** Reduced motion: how long he stands still on each bead. */
const STAND = 0.7;
/** The film happens this high above the ground of the real ball, where no
 * shadow of theirs is drawn. */
const ALOFT = 5;
/** From the hero to the lens, seen from above, and the tangent of its height. */
const LENS = { x: -0.9, z: 0.44, up: 0.14 };
const FOV = 50;
/** Share of the narrow side of the screen that he takes, and his height. */
const HERO_SHARE = 0.27;
const HERO = 1.75;
/** The row of beads while he flies. */
const SKY = { depth: 9, radius: 0.92, gap: 0.235 };
const TRAIL = { heads: 48, size: 0.4, length: 8.5, speed: 2 };
/** Tiburoncín flies beside him, a little ahead: to the right and up. */
const BESIDE = { right: 2.35, up: 0.1 };

export const createVoyage = (kit: Kit, calm: () => boolean): Voyage => {
  const beads = createBeads(kit);
  const sky = createNightSky(kit);
  const glyphs = createGlyphs(kit, TRAIL.heads);
  const applyMood = createMoodBlender(kit.uniforms, { moods: { night: moods.night }, stops: [[0, 'night'], [1, 'night']] });
  const node = new Group();
  node.add(sky.node, glyphs.node, ...beads.map((bead) => bead.node));
  node.visible = false;

  let phase: VoyagePhase = 'off';
  let clock = 0;
  let trip: Trip | null = null;
  /** Seconds since he began to come down, -1 before. */
  let landing = -1;
  let mayLand = false;
  let flown = 0;
  let rate = 1;
  let trailRoom = 1;
  /** Read off the trip once: which beads are leaving, coming, shown, healed. */
  let leaving = -1;
  let coming = -1;
  let lastShown = 0;
  const shown = beads.map(() => false);
  const healed = beads.map(() => false);

  const anchor = new Vector3(0, PLANET_RADIUS, 0);
  const lens = new Vector3(LENS.x, LENS.up, LENS.z).normalize();
  const right = new Vector3();
  const up = new Vector3();
  const ahead = new Vector3();
  const offset = new Vector3();
  const farOffset = new Vector3();
  const lookAt = new Matrix4();
  const farTurn = new Quaternion();
  const at = new Vector3();
  const pose = { r: 0, u: 0, d: 0, radius: 0 };
  const glows = new Float32Array(4);

  const sideways = (camera: PerspectiveCamera) => smoothstep(1, 1.4, camera.aspect);
  /** Distance at which he fills his share of the screen. */
  const distanceOf = (camera: PerspectiveCamera) => {
    const tall = 2 * Math.tan((FOV * Math.PI) / 360);
    return HERO / (tall * HERO_SHARE * Math.min(1, camera.aspect) * mix(1, 0.86, sideways(camera)));
  };
  /** The far shot, `scale` times its size, around his feet. */
  const farShot = (camera: PerspectiveCamera, scale: number) => {
    farOffset.copy(lens).multiplyScalar(distanceOf(camera) * scale);
    // He stands a little above the middle: the name of the world goes below.
    // On a phone held sideways that name needs the bead to stand higher.
    at.set(0, HERO * mix(0.32, -0.2, sideways(camera)) * scale, 0);
    lookAt.lookAt(farOffset, at, up.set(0, 1, 0));
    farTurn.setFromRotationMatrix(lookAt);
  };

  /** Where a bead is, in screen axes from his feet. */
  const beadPose = (index: number, lift: number, fall: number, camera: PerspectiveCamera) => {
    const far = distanceOf(camera) + SKY.depth;
    const tall = 2 * Math.tan((FOV * Math.PI) / 360) * far;
    const wide = tall * Math.min(camera.aspect, 1.1);
    const inRow = index - lastShown / 2;
    const r = inRow * wide * SKY.gap;
    const u = -tall * (0.19 + 0.012 * inRow * inRow);
    const radius = SKY.radius * Math.min(1, camera.aspect * 1.6);
    const under = index === leaving ? 1 - lift : index === coming ? fall : 0;
    // The one he leaves falls away to the left; the next comes up from ahead.
    const swing = Math.sin(Math.PI * under) * (index === leaving ? -1.6 : 1.8);
    pose.r = mix(r, 0, under) + swing;
    pose.d = mix(SKY.depth, 0, under * under * (3 - 2 * under));
    pose.radius = mix(radius, BEAD, under);
    pose.u = mix(u, -BEAD, under);
    // Those that only watch come in with the leap and leave with the landing.
    if (index !== leaving && index !== coming) pose.radius *= lift * (1 - fall);
    else if (index === leaving) pose.radius *= 1 - fall;
    else pose.radius *= Math.max(fall, smoothstep(0, 0.7, lift));
    return pose;
  };

  const drawTrail = (camera: PerspectiveCamera, seen: number) => {
    glyphs.begin(camera);
    if (trip?.trail.length && seen > 0.01) {
      const marks = trip.trail;
      // Walked from him backwards, so those that left first are farther away.
      let index = 0;
      let place = ((flown * TRAIL.speed) % trailRoom) - trailRoom;
      for (let guard = 0; guard < marks.length * 3 && place < TRAIL.length; guard += 1) {
        const mark = marks[(marks.length * 3 - 1 - index) % marks.length];
        index += 1;
        const room = roomOf(mark.symbol) * TRAIL.size;
        const back = place;
        place += room;
        if (back < 0.35) continue;
        const grown = smoothstep(0.35, 1.2, back) * (1 - 0.75 * (back / TRAIL.length)) * smoothstep(TRAIL.length, TRAIL.length * 0.8, back) * seen;
        const wave = Math.sin(back * 0.75 - flown * 1.4) * 0.28;
        at.copy(anchor)
          .addScaledVector(right, -0.55 - back * 0.72)
          .addScaledVector(up, 0.3 - back * 0.16 + wave)
          .addScaledVector(ahead, back * 0.3 + 0.35);
        glyphs.draw(mark.symbol, mark.steps, at, TRAIL.size * grown, glows);
      }
    }
    glyphs.end();
  };

  const beside = (camera: PerspectiveCamera, shark: SharkActor, amount: number) => {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    shark.node.position.set(0, 0, 0).addScaledVector(right, BESIDE.right * amount).addScaledVector(up, BESIDE.up * amount);
  };

  const stage = (hero: HeroActor, shark: SharkActor, height: number) => {
    const { motion } = hero;
    // On the entry card the three stand in for him; nobody does here.
    hero.node.visible = true;
    motion.height = height;
    motion.floor = 0;
    motion.hitLockSeconds = motion.landingLockSeconds = 0;
    motion.finished = false;
    motion.pace = 0;
    hero.scale = shark.scale = hero.opacity = 1;
    shark.closeness = 1;
    shark.loop = shark.cheer = 0;
  };

  return {
    node,
    get phase() {
      return phase;
    },
    get done() {
      if (phase === 'leaving') return clock >= (calm() ? 0 : LEAVE);
      if (phase === 'flying') return landing >= (calm() ? STAND : FALL);
      if (phase === 'arriving') return clock >= (calm() ? 0 : ARRIVE);
      return false;
    },
    begin(next) {
      trip = next;
      phase = 'leaving';
      clock = 0;
      landing = -1;
      mayLand = false;
      flown = 0;
      rate = 1;
      leaving = chapterOrder.indexOf(next.from);
      coming = chapterOrder.indexOf(next.to);
      lastShown = 0;
      chapterOrder.forEach((id, index) => {
        healed[index] = next.lit.includes(id);
        shown[index] = healed[index] || index === leaving || index === coming;
        if (shown[index]) lastShown = index;
      });
      trailRoom = next.trail.reduce((sum, mark) => sum + roomOf(mark.symbol) * TRAIL.size, 0) || 1;
    },
    takeOff() {
      phase = 'flying';
      clock = 0;
      node.visible = true;
    },
    land() {
      mayLand = true;
    },
    arrive() {
      phase = 'arriving';
      clock = 0;
      node.visible = false;
    },
    finish(shark) {
      phase = 'off';
      shark.node.position.set(0, 0, 0);
      node.visible = false;
      trip = null;
    },
    hurry() {
      rate = 3;
    },
    shoot(seconds, camera, hero, shark) {
      clock += seconds * (phase === 'arriving' ? rate : 1);
      const t = clamp01(clock / (phase === 'leaving' ? LEAVE : ARRIVE));
      const k = phase === 'leaving' ? smoothstep(0, 1, t) : 1 - smoothstep(0, 1, t);
      const scale = hero.scale * (FAR_SCALE / hero.scale) ** k;
      anchor.set(0, PLANET_RADIUS, 0);
      offset.copy(camera.position).sub(anchor);
      const near = offset.length();
      farShot(camera, FAR_SCALE);
      const far = farOffset.length();
      // Backs off evenly to the eye: each moment the same share farther.
      offset.divideScalar(near).lerp(farOffset.divideScalar(far), k).normalize().multiplyScalar(near * (far / near) ** k);
      camera.position.copy(anchor).add(offset);
      camera.quaternion.slerp(farTurn, k);
      camera.fov = mix(camera.fov, FOV, k);
      const { view } = camera;
      if (view?.enabled) camera.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX * (1 - k), view.offsetY * (1 - k), view.width, view.height);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      hero.scale = shark.scale = scale;
      // The shark goes to his side first: above him it would leave the picture.
      const aside = smoothstep(0, 0.3, k);
      beside(camera, shark, aside * scale);
      shark.closeness = mix(shark.closeness, 1, aside);
    },
    fly(seconds, time, camera, hero, shark) {
      if (!trip) return;
      clock += seconds;
      const still = calm();
      const risen = still ? 1 : clock / RISE;
      if (mayLand && landing < 0 && (still ? clock > STAND : risen >= 1)) landing = 0;
      if (landing >= 0) landing += seconds;
      // Reduced motion: no flight. He stands on the one, and then on the other.
      const lift = still ? (landing < 0 ? 0 : 1) : smoothstep(0.12, 1, risen);
      const fall = landing < 0 ? 0 : still ? 1 : smoothstep(0, 0.92, landing / FALL);
      const moving = still ? 0 : lift * (1 - fall);
      flown += seconds * moving;

      applyMood(0);
      kit.uniforms.uTime.value = time;
      kit.uniforms.uPulse.value = still ? 0.3 : 0.5 + 0.5 * Math.sin(time * 3.2);
      const height = ALOFT + (still ? 0 : 0.55 * Math.sin(Math.PI * clamp01(risen)) + moving * 0.12 * Math.sin(time * 1.9));
      stage(hero, shark, height);
      const { motion } = hero;
      motion.grounded = still || risen < 0.1 || landing > FALL * 0.9;
      // He rises, hangs in the air and comes down: the poses follow the speed.
      motion.velocityY = motion.grounded ? 0 : landing >= 0 ? 420 : risen < 0.8 ? -620 : -160 + 60 * Math.sin(time * 1.3);
      motion.jumps = motion.grounded ? 0 : 1;

      anchor.set(0, PLANET_RADIUS + ALOFT, 0);
      if (camera.view?.enabled) camera.clearViewOffset();
      camera.fov = FOV;
      farShot(camera, 1);
      camera.position.copy(anchor).add(farOffset);
      camera.quaternion.copy(farTurn);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      ahead.setFromMatrixColumn(camera.matrixWorld, 2).negate();
      beside(camera, shark, 1);

      for (let index = 0; index < beads.length; index += 1) {
        const bead = beads[index];
        bead.node.visible = shown[index];
        if (!shown[index]) continue;
        const { r, u, d, radius } = beadPose(index, lift, fall, camera);
        bead.node.visible = radius > 0.02;
        if (radius <= 0.02) continue;
        bead.node.position.copy(anchor).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(ahead, d);
        // Under his feet straight down is down, whatever the lens does.
        const under = index === leaving ? 1 - lift : index === coming ? fall : 0;
        if (under > 0.999) bead.node.position.set(anchor.x, anchor.y - BEAD, anchor.z);
        bead.node.scale.setScalar(radius);
        bead.node.rotation.y = still ? 0 : (1 - under) * Math.sin(time * 0.5 + index * 2) * 0.35;
        bead.lit = healed[index] ? 1 : 0;
      }
      sky.update(camera, flown * 5.5, clock < RISE && !still ? smoothstep(0, 1, risen) * 9 : still ? 0 : 9 - fall * 7);
      drawTrail(camera, moving);
    }
  };
};
