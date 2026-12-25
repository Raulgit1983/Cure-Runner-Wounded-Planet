import { Quaternion, Vector3 } from 'three';
import { listSelectableCharacters, type PlayableCharacterId } from '@/game/content/playableCharacters';
import { createHero } from '../characters';
import { PLANET_RADIUS } from '../content/worldConfig';
import type { HeroActor, Kit, Stage } from '../contracts';
import { clamp01, mix, smoothstep } from '../core/random';
import { createDisposer } from '../render/disposer';
import { createShowOff, type ShowOff } from './showOff';

/**
 * The three heroes on the track before a world begins: the chosen one in front,
 * the other two half a step behind him, smaller and in the shade. They change
 * places as on a small carousel. When the run begins the chosen one becomes the
 * hero of the stage and the ground carries the other two away.
 */
export interface LineUp {
  /** The camera is here: from now on the three are this group's. */
  open(): void;
  choose(id: PlayableCharacterId): void;
  /** Who stands there; the point goes from -1 to 1 both ways, up and right. */
  touched(x: number, y: number): PlayableCharacterId | null;
  /** The front one jumps. */
  jump(): void;
  /** A finger turns the front one a little; 0 lets him go. */
  turn(amount: number): void;
  /** The run begins, or another world does. Give it the hero of the stage. */
  leave(ready: Promise<unknown>): void;
  /** What the front one is doing, for the debug moments. */
  readonly acting: ShowOff['phase'];
  /** Everything has gone; it can be disposed. */
  readonly gone: boolean;
  step(seconds: number): void;
  place(seconds: number): void;
  dispose(): void;
}

/** Of the circle they stand on, seen from the camera: half width and depth. */
const CIRCLE = { wide: 1.34, deep: 0.7 };
const SIDE = { scale: 0.72, shade: 0.55 };
const GLIDE_SECONDS = 0.55;
const LEAVE_SECONDS = 0.85;
/** Tiburoncín flies higher and further right in a run; here, behind the three. */
const SHARK_SHIFT = { tall: new Vector3(-1.72, -0.68, 0), wide: new Vector3(-1.5, -1.3, 0) };
const MOST_TURN = 0.6;
const THIRD = (Math.PI * 2) / 3;

const UP = new Vector3(0, 1, 0);
const TOWARDS_US = new Vector3(0, 0, 1);

interface Member {
  id: PlayableCharacterId;
  actor: HeroActor;
  /** Place on the circle, 0 = in front. */
  from: number;
  to: number;
  now: number;
}

export const createLineUp = async (
  stage: Stage,
  kit: Kit,
  chosen: PlayableCharacterId,
  calm: () => boolean
): Promise<LineUp> => {
  const disposer = createDisposer();
  const ids = listSelectableCharacters().map(({ id }) => id);
  const made = await Promise.all(ids.map((id) => createHero(id, { ...kit, disposer })));
  const { world, shark, rig } = stage;
  const members = made.map((actor, index): Member => {
    const place = (index - ids.indexOf(chosen)) * THIRD;
    world.node.add(actor.node);
    actor.motion.pace = 0;
    return { id: ids[index], actor, from: place, to: place, now: place };
  });
  const show = createShowOff();

  let front = chosen;
  let opened = false;
  let glide = 1;
  let leaving = -1;
  /** The hero of the stage is the chosen one already. */
  let handedOver = false;
  let gone = false;
  let travelled = 0;
  let turnTo = 0;
  let turnNow = 0;
  let sharkHere = 0;

  const up = new Vector3();
  const right = new Vector3();
  const spin = new Quaternion();
  const point = new Vector3();

  const isFront = (member: Member) => member.id === front;
  /** Where he stands, as a direction from the centre of the world. */
  const stand = (member: Member, size: number) => {
    // Level with the picture, whichever way the camera looks at them.
    right.setFromMatrixColumn(rig.camera.matrixWorld, 0).setY(0).normalize();
    const across = Math.sin(member.now) * CIRCLE.wide * size;
    const back = (1 - Math.cos(member.now)) * CIRCLE.deep * size;
    up.set(right.x * across + right.z * back, 0, right.z * across - right.x * back);
    up.y = Math.sqrt(PLANET_RADIUS ** 2 - up.lengthSq());
    up.divideScalar(PLANET_RADIUS);
    if (leaving >= 0 && !isFront(member)) up.applyAxisAngle(TOWARDS_US, world.travel - travelled);
    return up;
  };
  /** 1 in front, 0 at either side. */
  const nearness = (member: Member) => clamp01((Math.cos(member.now) + 0.5) / 1.5);

  return {
    get acting() {
      return show.phase;
    },
    get gone() {
      return gone;
    },
    open() {
      opened = true;
    },
    choose(id) {
      if (id === front || leaving >= 0) return;
      front = id;
      glide = 0;
      turnTo = 0;
      const turned = members.find(isFront)?.now ?? 0;
      for (const member of members) {
        member.from = member.now;
        member.to = member.now - turned;
      }
      show.rest();
      show.start(stage.clock.beats);
    },
    touched(x, y) {
      let best: PlayableCharacterId | null = null;
      let nearest = Infinity;
      const { aspect } = rig.camera;
      for (const member of members) {
        const { actor } = member;
        point.copy(stand(member, 1)).multiplyScalar(PLANET_RADIUS + actor.motion.height + 0.7 * actor.scale).project(rig.camera);
        const away = Math.hypot((point.x - x) * Math.min(1, aspect), (point.y - y) * Math.min(1, 1 / aspect) * 0.8);
        // The front one wins where they overlap.
        const score = away - (isFront(member) ? 0.06 : 0);
        if (away < 0.27 && score < nearest) {
          nearest = score;
          best = member.id;
        }
      }
      return best;
    },
    jump() {
      if (leaving < 0) show.jump();
    },
    turn(amount) {
      turnTo = Math.max(-1, Math.min(1, amount)) * MOST_TURN;
    },
    leave(ready) {
      if (leaving >= 0) return;
      leaving = 0;
      turnTo = 0;
      travelled = world.travel;
      show.rest();
      void ready.finally(() => {
        handedOver = true;
      });
    },
    step(seconds) {
      const { hero } = stage;
      const far = hero.scale;
      const covering = opened && !(leaving >= 0 && handedOver && (show.motion.grounded || hero.motion.height > 0));
      hero.node.visible = !covering;
      glide = Math.min(1, glide + seconds / GLIDE_SECONDS);
      turnNow += (turnTo - turnNow) * (1 - Math.exp(-seconds * 11));
      show.step(seconds, stage.clock.beats, calm());
      if (leaving >= 0) leaving += seconds;
      const share = leaving < 0 ? 0 : clamp01(leaving / LEAVE_SECONDS);
      const eased = smoothstep(0, 1, glide);
      for (const member of members) {
        const { actor } = member;
        const { motion } = actor;
        const chief = isFront(member);
        member.now = mix(member.from, member.to, eased);
        if (glide === 1) member.now = Math.atan2(Math.sin(member.now), Math.cos(member.now));
        const near = nearness(member);
        actor.scale = far * mix(SIDE.scale, 1, near);
        actor.shade = mix(SIDE.shade, 1, near);
        actor.castShadow = hero.castShadow;
        if (chief) Object.assign(motion, show.motion);
        // Whoever changes places runs there; so does he who sets off.
        if (glide < 1) motion.pace = 1;
        else if (!chief) motion.pace = 0;
        else if (leaving >= 0) motion.pace = hero.motion.pace;
        motion.beats = chief && leaving >= 0 ? hero.motion.beats : stage.clock.beats;
        if (!chief) actor.opacity = 1 - smoothstep(0.1, 1, share);
        actor.node.visible = chief ? covering : actor.opacity > 0.02;
      }
      sharkHere += ((leaving < 0 ? 1 - rig.opening : 0) - sharkHere) * (1 - Math.exp(-seconds * 3.2));
      shark.node.position
        .lerpVectors(SHARK_SHIFT.tall, SHARK_SHIFT.wide, smoothstep(0.8, 1.5, rig.camera.aspect))
        .multiplyScalar(sharkHere);
      gone = leaving >= 0 && share === 1 && !covering && sharkHere < 0.004;
    },
    place(seconds) {
      for (const member of members) {
        const { actor } = member;
        if (!actor.node.visible) continue;
        actor.node.quaternion.setFromUnitVectors(UP, stand(member, actor.scale / mix(SIDE.scale, 1, nearness(member))));
        if (isFront(member)) actor.node.quaternion.multiply(spin.setFromAxisAngle(UP, turnNow));
        actor.node.updateMatrixWorld();
        actor.update(stage.time, seconds, rig.camera, calm());
      }
    },
    dispose() {
      stage.hero.node.visible = true;
      shark.node.position.set(0, 0, 0);
      for (const { actor } of members) actor.node.removeFromParent();
      disposer.dispose();
    }
  };
};
