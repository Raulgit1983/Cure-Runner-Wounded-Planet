import { Group, Texture, Vector3, type PerspectiveCamera } from 'three';
import type { CreateShark } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, clamp01, createRandom, mix, smoothstep } from '../../core/random';
import { createGroundShadow } from '../groundShadow';
import { createSharkModel } from './model';

/**
 * Tiburoncín, the friend who cannot keep still. He swims in the air behind the
 * notes, comes to the hero's shoulder when he guards him, and turns so that
 * his face is always seen: when he changes direction he passes looking at us.
 */

/** High and always behind the notes (z < 0), so gold is drawn over him. */
const FLIGHT = { x: 2.05, y: 3.12, z: -1.75, radiusX: 1, radiusY: 0.26, radiusZ: 0.95 };
/** Over the hero's far shoulder. */
const GUARD = { x: 0.3, y: 2.55, z: -1.05 };
/** How far from the lens his nose may point, in radians. The tail shows behind. */
const SIDEWAYS = 0.56;
/** Guarding, he looks a little ahead: that is where things come from. */
const WATCH = 0.56;
/** Tail beats per second: at rest, with joy, in reduced motion. */
const TAIL = { swim: 1.6, joy: 3.2, calm: 0.45 };
/** Room he takes around his middle, fins and tail included, in his own size. */
const ROOM = { side: 1.04, up: 0.74 };
/** Coming close to an edge he slows down over this share of half the picture. */
const SOFT = 0.12;
/** Where there is no room to rise he gives way to the side, this share of what he lacks. */
const GIVES_WAY = 1.1;
/**
 * Guarding, he is drawn in front of the notes: one that has just been caught passes
 * behind him, not over his face. He comes this much nearer along the line to the
 * lens and as much smaller, so nothing else in the picture changes.
 */
const NEARER = 2.4;
const JOY_SECONDS = 1.15;
const NIBBLE_SECONDS = 0.62;
const GLANCE_SECONDS = 1.1;
const BLINK = { shut: 0.06, open: 0.09 };

/** A value that follows another with weight; it passes it once if `damping` < 1. */
const createSpring = (speed: number, damping = 1) => {
  let value = 0;
  let velocity = 0;
  return {
    get value() {
      return value;
    },
    follow(target: number, seconds: number) {
      velocity += ((target - value) * speed * speed - 2 * damping * speed * velocity) * seconds;
      value += velocity * seconds;
      return value;
    }
  };
};

/** The same place, unless it lies beyond `limit`: he comes near it and never reaches it. */
const under = (place: number, limit: number) => {
  const from = limit - SOFT;
  return place > from ? limit - SOFT * Math.exp((from - place) / SOFT) : place;
};

/** Time to the next small thing he does by himself: the same every run. */
const createWhim = (seed: number, every: readonly [number, number], lasts: number) => {
  const random = createRandom(seed);
  let wait = between(random, ...every);
  let left = 0;
  return {
    /** Seconds left of it, 0 while nothing happens. */
    pass(seconds: number) {
      if (left > 0) left = Math.max(0, left - seconds);
      else if ((wait -= seconds) <= 0) {
        left = lasts;
        // Sometimes again at once, as eyes do.
        wait = random() < 0.2 ? 0.12 : between(random, ...every);
      }
      return left;
    }
  };
};

export const createShark: CreateShark = (kit) => {
  const { toy, rig } = createSharkModel(kit);
  const { root, body, stalk, tail, dorsal, flippers, heels, laugh, bite, eyes } = rig;
  // Only the soft blob is used: he flies too high to throw a drawn shadow.
  const shadow = createGroundShadow(
    { width: 1.3, canvas: 1.2, footline: 0, across: new Vector3(1, 0, 0), away: new Vector3(1, 0, -0.4) },
    kit.disposer.add(new Texture()),
    kit.disposer
  );
  const node = new Group();
  node.add(shadow.blob, root, toy.node);
  root.rotation.order = 'YXZ';

  const position = new Vector3();
  const before = new Vector3();
  const right = new Vector3();
  const lap = new Vector3();
  const towardLens = new Vector3();
  const seen = new Vector3();
  const roof = { bar: 1, paper: 1, left: -1 };
  const blink = createWhim(11, [2.8, 6], BLINK.shut + BLINK.open);
  const glance = createWhim(29, [4, 7], GLANCE_SECONDS);
  const turn = createSpring(5.5);
  const climbing = createSpring(6);
  const spread = createSpring(9, 0.6);
  const curl = createSpring(7, 0.5);
  const lean = createSpring(6, 0.8);

  let closeness = 0;
  let cheer = 0;
  let loop = 0;
  let scale = 1;
  let angle = 0.6;
  let swim = 0;
  let drift = 1;
  let climb = 0;
  let started = false;
  /** Seconds left of the loop of joy and of the nibble that starts it. */
  let joy = 0;
  let nibble = 0;
  let glad = false;
  let joySide = 1;
  /** How far he had to give way, 0..1. */
  let moved = 0;

  /** Nobody cuts him off and nothing is written over him: he turns back before the edge. */
  const stayInPicture = (camera: PerspectiveCamera) => {
    const at = seen.copy(root.position).add(node.position);
    const { elements: lens } = camera.projectionMatrix;
    const away = -at.applyMatrix4(camera.matrixWorldInverse).z;
    if (away < 1) return;
    const wide = lens[0] / away;
    const high = lens[5] / away;
    const { x, y } = at.applyMatrix4(camera.projectionMatrix);
    const half = ROOM.side * scale * wide;
    const edge = Math.max(SOFT, 1 - half);
    // Where he will be seen, not where he comes from: that may be out of the picture.
    const beneath = smoothstep(roof.left - half * 1.8, roof.left - half * 0.8, Math.sign(x) * under(Math.abs(x), edge));
    const top = under(y, mix(roof.bar, roof.paper, beneath) - ROOM.up * scale * high);
    const lack = Math.max(0, y - top) / high;
    moved = clamp01(lack);
    const aside = x + lack * GIVES_WAY * wide;
    const across = Math.sign(aside) * under(Math.abs(aside), edge);
    root.position
      .addScaledVector(right, (across - x) / wide)
      .addScaledVector(seen.setFromMatrixColumn(camera.matrixWorld, 1), (top - y) / high);
  };

  /** Tail, stalk and fins: one wave that grows from the nose to the tail. */
  const swimBody = (lift: number, beat: number, guarding: number) => {
    const wave = (late: number) => Math.sin(swim - late) * beat;
    body.rotation.set(0, wave(0) * 0.07 - curl.value * 0.1, wave(0.5) * 0.045);
    stalk.rotation.set(-lift * 0.2, wave(0.9) * 0.26 + curl.value * 0.5, 0);
    // Turned a little, so its broad side is seen as in the drawing.
    // It leans out behind him: upright beside the back fin, the two are rabbit ears.
    tail.rotation.set(0, wave(1.9) * 0.46 + curl.value * 0.7, wave(2.4) * 0.1 + lean.value);
    dorsal.rotation.set(0, 0, wave(1.2) * 0.12);
    const flap = Math.sin(swim * 0.5) * beat;
    for (let i = 0; i < 2; i += 1) {
      const side = i ? 1 : -1;
      // Open like arms on guard, folded back when he is glad and fast.
      flippers[i].rotation.set(0, side * spread.value * 0.55, side * (flap * 0.24 - 0.05 + guarding * 0.3));
    }
    heels.rotation.set(0.12 * flap, 0, wave(1.5) * 0.12);
  };

  /** Mouth and eyes. The nibble shuts on the air twice, never on the hero. */
  const act = (seconds: number, pulse: number) => {
    const shut = nibble > 0 && Math.sin((1 - nibble / NIBBLE_SECONDS) * Math.PI * 4 - 0.6) > 0.35;
    laugh.scale.setScalar(shut ? 0.0001 : 1);
    bite.scale.setScalar(shut ? 1 : 0.0001);
    if (!shut) laugh.scale.y = 1 + pulse * 0.05 + (nibble > 0 ? 0.12 : 0);
    const left = blink.pass(seconds);
    const lid = left > BLINK.open ? (left - BLINK.open) / BLINK.shut : 1 - left / BLINK.open;
    const happy = joy > 0 ? 1.06 : 1;
    for (const eye of eyes) eye.scale.set(happy, left > 0 ? mix(0.08, 1, clamp01(lid)) : happy, 1);
  };

  return {
    node,
    position,
    get closeness() {
      return closeness;
    },
    set closeness(value) {
      closeness = value;
    },
    get cheer() {
      return cheer;
    },
    set cheer(value) {
      cheer = value;
    },
    get loop() {
      return loop;
    },
    set loop(value) {
      loop = value;
    },
    roof,
    get scale() {
      return scale;
    },
    set scale(value) {
      scale = value;
    },
    update(time, seconds, heroHeight, camera, calm) {
      // The moment he becomes glad: one bite at the air and one loop.
      if (cheer > 0.12 && !glad) {
        glad = true;
        nibble = NIBBLE_SECONDS;
        joy = calm ? 0 : JOY_SECONDS;
        joySide = turn.value < 0 ? -1 : 1;
      } else if (cheer < 0.06) glad = false;
      joy = Math.max(0, joy - seconds);
      nibble = Math.max(0, nibble - seconds);

      angle += seconds * (calm ? 0.28 : 0.85 + cheer * 0.9);
      swim += seconds * Math.PI * 2 * (calm ? TAIL.calm : mix(TAIL.swim, TAIL.joy, clamp01(cheer * 1.3)));
      if (seconds > 0) before.copy(position);
      const wide = (1 - closeness * 0.82) * (calm ? 0.45 : 1);
      position.set(
        mix(FLIGHT.x, GUARD.x, closeness) +
          Math.cos(angle) * FLIGHT.radiusX * wide +
          // Makes room above the hero on a high jump.
          heroHeight * 0.32 * (1 - closeness),
        mix(FLIGHT.y, GUARD.y, closeness) +
          Math.sin(angle * 2 + 0.6) * FLIGHT.radiusY * wide +
          Math.sin(time * (calm ? 0.9 : 2.3)) * (calm ? 0.03 : 0.07) +
          // Guarding him he rises with every jump.
          heroHeight * (0.56 + closeness * 0.24),
        mix(FLIGHT.z, GUARD.z, closeness) + Math.sin(angle) * FLIGHT.radiusZ * wide
      );
      if (loop > 0 && loop < 1) {
        // Leaves his flight, goes once around the hero and joins it again: low in
        // front of him, so his face stays in sight, and over his head behind.
        const around = loop * Math.PI * 2 + 0.6;
        const joined = smoothstep(0, 0.2, loop) * smoothstep(1, 0.8, loop);
        lap.set(Math.cos(around) * 1.75, 1.5 - Math.sin(around - 0.82) * 0.9, Math.sin(around) * 1.75);
        position.lerp(lap, joined);
      }
      position.multiplyScalar(scale);
      position.y += PLANET_RADIUS;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      // Between two steps no time passes: keep the heading he had.
      if (started && seconds > 0) {
        drift = (position.dot(right) - before.dot(right)) / seconds / scale;
        climb = (position.y - before.y) / seconds / scale;
      }
      started = true;

      const looking = glance.pass(seconds);
      const interest = Math.sin(Math.PI * clamp01(looking / GLANCE_SECONDS)) ** 0.5 * (1 - closeness);
      const toHero = -position.dot(right);
      // In reduced motion he hardly travels: he keeps one pose, three quarters to us.
      const free = calm ? 0.5 : SIDEWAYS * Math.max(-1, Math.min(1, drift / 0.5));
      const watched = mix(free, WATCH, closeness);
      const wanted = mix(watched, SIDEWAYS * Math.sign(toHero), interest * 0.85);
      if (seconds > 0) {
        curl.follow((wanted - turn.value) * 0.9 + turn.value * 0.75, seconds);
        turn.follow(wanted, seconds);
        lean.follow(turn.value < 0 ? -0.55 : 0.55, seconds);
        climbing.follow(Math.max(-1, Math.min(1, climb * 0.35)), seconds);
        spread.follow(closeness - cheer * 0.9 * (1 - closeness), seconds);
      }

      const toLens = Math.atan2(camera.position.x - position.x, camera.position.z - position.z);
      const lift = climbing.value * (calm ? 0.3 : 1);
      root.position.copy(position);
      root.rotation.set(-0.08 - lift * 0.4 + interest * 0.3, toLens + turn.value, -(wanted - turn.value) * 0.3);
      if (joy > 0) {
        // Dives, once round in the plane of the picture, and on he goes. Down and
        // not up: above him is the written staff.
        const t = 1 - joy / JOY_SECONDS;
        const round = (t * t * (3 - 2 * t)) * Math.PI * 2;
        const wideLoop = 0.36 * scale * (1 - closeness * 0.5);
        root.position.addScaledVector(right, Math.sin(round) * wideLoop * joySide);
        root.position.y -= (1 - Math.cos(round)) * wideLoop;
        root.rotateOnWorldAxis(towardLens.setFromMatrixColumn(camera.matrixWorld, 2), -round * joySide);
      }
      stayInPicture(camera);
      const { x, y, z } = root.position;
      seen.copy(root.position).add(node.position);
      const far = seen.distanceTo(camera.position);
      const nearer = far > NEARER * 2 ? (NEARER / far) * closeness * (1 - moved) : 0;
      root.position.addScaledVector(seen.sub(camera.position), -nearer);
      root.scale.setScalar(scale * (1 - nearer));
      swimBody(lift, calm ? 0.3 : 1 + cheer * 0.25, closeness);
      act(seconds, calm ? 0 : Math.sin(swim * 0.5));
      toy.pose();
      // Over the ground under him, which curves away from the hero.
      const altitude = y - Math.sqrt(Math.max(0, PLANET_RADIUS ** 2 - x * x - z * z));
      shadow.update(x, z, (altitude / scale) * 0.45, 0.65, scale);
    }
  };
};
