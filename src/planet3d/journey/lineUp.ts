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

/** Of the round they stand on, seen from the camera: half width and depth. */
const CIRCLE = { slim: 1.24, wide: 1.34, deep: 0.7 };
/** The two behind. On the slimmest phones a little smaller, so that nobody is cut by the edge. */
const SIDE = { slim: 0.66, scale: 0.72, shade: 0.55 };
/** Shape of the picture, width by height: from the slimmest phone to one that has room. */
const SLIM = { from: 0.46, to: 0.56 };
/** And from a phone held upright to one on its side. */
const SIDEWAYS = { from: 0.8, to: 1.5 };
/**
 * Room over his head, world units. The higher he is the smaller the next bit of
 * the climb is drawn, so a third jump stays in the picture and still rises and
 * falls all the way: a hard limit would leave him hanging under the edge.
 */
const HEADROOM = { tall: 1.5, wide: 0.5 };
const GLIDE_SECONDS = 0.55;
const LEAVE_SECONDS = 0.85;
/**
 * Tiburoncín circles behind the three. Middle of his round in the picture (-1..1,
 * right and up), and how much smaller that round is than the one of a run. Where
 * somebody large looks in from the right he keeps to the left.
 */
const SHARK = {
  tall: { x: 0, y: 0.7, held: 0.5 },
  wide: { x: -0.74, y: 0.5, held: 0.7 },
  company: { tall: { x: -0.57, y: 0.69, held: 0.8 }, wide: { x: -0.79, y: 0.5, held: 0.88 } },
  behind: 2.3
};
const MOST_TURN = 0.6;
const THIRD = (Math.PI * 2) / 3;
const WIDEST = Math.sin(THIRD);

/**
 * How far to the side somebody is on the way round. The two at the back stand at
 * the widest point: on a round circle whoever changes places would pass outside
 * them, and on a slim phone the edge would cut him.
 */
const sideOf = (place: number) => {
  const turn = Math.atan2(Math.sin(place), Math.cos(place));
  const away = Math.abs(turn);
  const share = away <= THIRD ? away / THIRD : (Math.PI - away) / (Math.PI - THIRD);
  return Math.sign(turn) * WIDEST * smoothstep(0, 1, share);
};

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
  calm: () => boolean,
  /** Somebody large hangs in the right half of the sky. */
  company = false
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
  const home = new Vector3();
  const wideness = () => smoothstep(SIDEWAYS.from, SIDEWAYS.to, rig.camera.aspect);
  const roominess = () => smoothstep(SLIM.from, SLIM.to, rig.camera.aspect);
  const inPicture = (height: number) => {
    const headroom = mix(HEADROOM.tall, HEADROOM.wide, wideness());
    return headroom * Math.log(1 + height / headroom);
  };

  const isFront = (member: Member) => member.id === front;
  /** Where he stands, as a direction from the centre of the world. */
  const stand = (member: Member, size: number) => {
    // Level with the picture, whichever way the camera looks at them.
    right.setFromMatrixColumn(rig.camera.matrixWorld, 0).setY(0).normalize();
    const across = sideOf(member.now) * mix(CIRCLE.slim, CIRCLE.wide, roominess()) * size;
    const back = (1 - Math.cos(member.now)) * CIRCLE.deep * size;
    up.set(right.x * across + right.z * back, 0, right.z * across - right.x * back);
    up.y = Math.sqrt(PLANET_RADIUS ** 2 - up.lengthSq());
    up.divideScalar(PLANET_RADIUS);
    if (leaving >= 0 && !isFront(member)) up.applyAxisAngle(TOWARDS_US, world.travel - travelled);
    return up;
  };
  /** 1 in front, 0 at either side. He grows late: halfway round there is no room for it yet. */
  const nearness = (member: Member) => clamp01((Math.cos(member.now) + 0.5) / 1.5) ** 2;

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
      const side = mix(SIDE.slim, SIDE.scale, roominess());
      const share = leaving < 0 ? 0 : clamp01(leaving / LEAVE_SECONDS);
      const eased = smoothstep(0, 1, glide);
      for (const member of members) {
        const { actor } = member;
        const { motion } = actor;
        const chief = isFront(member);
        member.now = mix(member.from, member.to, eased);
        if (glide === 1) member.now = Math.atan2(Math.sin(member.now), Math.cos(member.now));
        const near = nearness(member);
        actor.scale = far * mix(side, 1, near);
        actor.shade = mix(SIDE.shade, 1, near);
        actor.castShadow = hero.castShadow;
        if (chief) {
          Object.assign(motion, show.motion);
          motion.height = inPicture(motion.height);
          // The camera, the reflection and the great eye follow the one who is seen.
          if (leaving < 0) hero.motion.height = motion.height;
        } else {
          // His friends share the pose at the end, each in his own way.
          motion.finished = show.motion.finished && glide === 1;
          motion.height = motion.finished ? show.motion.height * 0.6 : 0;
        }
        // Whoever changes places runs there; so does he who sets off.
        if (glide < 1) motion.pace = 1;
        else if (!chief) motion.pace = 0;
        else if (leaving >= 0) motion.pace = hero.motion.pace;
        motion.beats = chief && leaving >= 0 ? hero.motion.beats : stage.clock.beats;
        if (!chief) actor.opacity = 1 - smoothstep(0.1, 1, share);
        actor.node.visible = chief ? covering : actor.opacity > 0.02;
      }
      sharkHere += ((leaving < 0 ? 1 - rig.opening : 0) - sharkHere) * (1 - Math.exp(-seconds * 3.2));
      const sideways = wideness();
      const { tall, wide } = company ? SHARK.company : SHARK;
      const { camera } = rig;
      home.set(mix(tall.x, wide.x, sideways), mix(tall.y, wide.y, sideways), 0.5).unproject(camera).sub(camera.position);
      // As far away as the hero, and a little more.
      point.set(0, PLANET_RADIUS + 1, 0);
      home.setLength(point.distanceTo(camera.position) + SHARK.behind).add(camera.position);
      shark.node.position
        .copy(home)
        .sub(shark.position)
        .multiplyScalar(mix(tall.held, wide.held, sideways) * sharkHere);
      gone = leaving >= 0 && share === 1 && !covering && sharkHere < 0.004;
    },
    place(seconds) {
      for (const member of members) {
        const { actor } = member;
        if (!actor.node.visible) continue;
        actor.node.quaternion.setFromUnitVectors(UP, stand(member, stage.hero.scale));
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
