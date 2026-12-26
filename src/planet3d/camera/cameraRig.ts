import { PerspectiveCamera, Vector3 } from 'three';
import { PLANET_RADIUS } from '../content/worldConfig';
import { clamp01, mix, smoothstep } from '../core/random';
import type { CameraShot, Framing } from '../contracts';
import { MOON_DIRECTION } from '../world/sky';

/**
 * Two framings blended by aspect ratio: tall phones and wide screens. Portrait
 * is the primary one. Values were tuned against screenshots.
 */
interface Placed {
  position: Vector3;
  target: Vector3;
  fov: number;
}
const placed = ({ position, target, fov }: Framing): Placed => ({
  position: new Vector3(...position),
  target: new Vector3(...target),
  fov
});

const PORTRAIT: Placed = {
  position: new Vector3(-7.3, PLANET_RADIUS + 3.75, 6.75),
  target: new Vector3(3.05, PLANET_RADIUS - 0.2, -0.9),
  fov: 55
};
const LANDSCAPE: Placed = {
  position: new Vector3(-6.2, PLANET_RADIUS + 3, 8.4),
  target: new Vector3(4.6, PLANET_RADIUS + 0.9, -0.6),
  fov: 36
};
/** The entry screen: close to the hero, with room under him for the words. */
const ENTRY: { portrait: Placed; landscape: Placed } = {
  portrait: placed({ position: [-2.5, PLANET_RADIUS + 2.1, 8.4], target: [0.1, PLANET_RADIUS - 0.35, 0], fov: 44 }),
  landscape: placed({ position: [-2.0, PLANET_RADIUS + 1.6, 6.2], target: [1.7, PLANET_RADIUS + 0.85, 0], fov: 30 })
};
const PORTRAIT_ASPECT = 0.56;
const LANDSCAPE_ASPECT = 1.7;

/** The last stretch: this much lower, and this share closer. */
const APPROACH = { lower: 0.4, closer: 0.08 };
/** While the camera leaves: hero, object and shark stay under this line, -1..1. */
const HEADROOM = { high: 3.5, line: 0.9, grown: 1.25 };

/** Seconds of the opening shot: hold on the planet, then swoop to the hero. */
export const INTRO_HOLD = 1.9;
export const INTRO_SWOOP = 3.1;
/** The title leaves as the swoop begins. */
export const INTRO_TITLE_SECONDS = INTRO_HOLD + 0.35;
export const INTRO_SECONDS = INTRO_HOLD + INTRO_SWOOP;

export interface CameraRig {
  readonly camera: PerspectiveCamera;
  /** Seconds into the intro. At or past `INTRO_SECONDS` it is the chase view. */
  introTime: number;
  /** 0..1: pulls back for the finale. Same path as the intro, seen again. */
  pullBack: number;
  /** 0..1: close to the hero, on the entry screen. */
  entry: number;
  /** Other framings for the running camera, or null for the usual ones. */
  setShot(shot: CameraShot | null): void;
  /** 0..1: widens the lens a little as the run gets faster. */
  speed: number;
  /** 0..1: a small dip after a landing or a stumble. */
  nudge: number;
  /** 0..1: the last stretch. Lower and closer to the hero. */
  approach: number;
  /** Radians the running picture leans against the slope ahead, in portrait. */
  lean: number;
  /** 0..1: how far out the camera is, in the opening or in the finale. */
  readonly away: number;
  /** 1 in the opening shot, 0 once it has come down to the hero. */
  readonly opening: number;
  /** Where the camera is when that share of the way out lies behind it, 0..1. */
  onTheWay(share: number, out: Vector3): Vector3;
  /** Angular radius the moon should have in this shot. */
  readonly moonSize: number;
  resize(width: number, height: number): void;
  update(seconds: number, time: number, pulse: number, heroHeight: number, reducedMotion: boolean): void;
}

export const createCameraRig = (): CameraRig => {
  const camera = new PerspectiveCamera(55, 1, 0.3, 420);
  const chase: Placed = {
    position: new Vector3(),
    target: new Vector3(),
    fov: 55
  };
  const near: Placed = { position: new Vector3(), target: new Vector3(), fov: 42 };
  let portrait = PORTRAIT;
  let landscape = LANDSCAPE;
  let entry = 0;
  const wide = { position: new Vector3(), target: new Vector3() };
  const position = new Vector3();
  const target = new Vector3();
  const middle = new Vector3();
  let aspect = 1;
  /** 1 on a tall phone, 0 on a wide screen. */
  let upright = 1;
  /** Finale only: slides the picture to leave room for the words, in screens. */
  const room = { x: 0, y: 0, title: 0, farther: 0, width: 1, height: 1 };
  let introTime = INTRO_SECONDS;
  let pullBack = 0;
  let speed = 0;
  let nudge = 0;
  let approach = 0;
  let lean = 0;
  let follow = 0;
  let moonSize = 0.14;
  let introMoon = 0.2;
  let opening = 0;
  let away = 0;
  const start = new Vector3();
  const setOff = new Vector3();
  const top = new Vector3();

  const bezier = (out: Vector3, a: Vector3, b: Vector3, c: Vector3, t: number) =>
    out
      .copy(a)
      .multiplyScalar((1 - t) * (1 - t))
      .addScaledVector(b, 2 * t * (1 - t))
      .addScaledVector(c, t * t);

  return {
    camera,
    get introTime() {
      return introTime;
    },
    set introTime(value) {
      introTime = value;
    },
    get pullBack() {
      return pullBack;
    },
    set pullBack(value) {
      pullBack = value;
    },
    get entry() {
      return entry;
    },
    set entry(value) {
      entry = value;
    },
    setShot(shot) {
      portrait = shot ? placed(shot.portrait) : PORTRAIT;
      landscape = shot ? placed(shot.landscape) : LANDSCAPE;
      this.resize(room.width, room.height);
    },
    get speed() {
      return speed;
    },
    set speed(value) {
      speed = value;
    },
    get nudge() {
      return nudge;
    },
    set nudge(value) {
      nudge = value;
    },
    get approach() {
      return approach;
    },
    set approach(value) {
      approach = value;
    },
    get lean() {
      return lean;
    },
    set lean(value) {
      lean = value;
    },
    get away() {
      return away;
    },
    get opening() {
      return opening;
    },
    get moonSize() {
      return moonSize;
    },
    onTheWay(share, out) {
      middle.copy(wide.position).multiplyScalar(0.36);
      middle.y = PLANET_RADIUS * 2.3;
      // The opening comes down to the entry card, closer to him than the run; the
      // ending leaves from the last stretch, which is closer too.
      const nearing = smoothstep(0, 1, approach);
      setOff.lerpVectors(chase.position, chase.target, APPROACH.closer * nearing);
      setOff.y -= APPROACH.lower * nearing;
      setOff.lerp(near.position, smoothstep(0, 1, entry));
      return bezier(out, setOff, middle, wide.position, share).multiplyScalar(1 + room.farther * share);
    },
    resize(width, height) {
      aspect = width / Math.max(1, height);
      camera.aspect = aspect;
      room.width = width;
      room.height = height;
      // Beside the planet wherever the picture is wide, under it on a tall one.
      const sideways = aspect >= 1 && height <= 520;
      room.x = sideways ? 0.16 : aspect >= 1.25 ? 0.14 : 0;
      room.title = sideways ? 0.03 : 0;
      room.y = sideways ? 0 : mix(0.165, 0.03, clamp01((height - 600) / 260));
      // On a low screen Tiburoncín would fly out of the top: a little farther.
      room.farther = sideways ? 0.2 : aspect < 1 ? 0.2 * (1 - clamp01((height - 640) / 160)) : 0;
      const t = smoothstep(PORTRAIT_ASPECT, LANDSCAPE_ASPECT, aspect);
      upright = 1 - t;
      chase.position.lerpVectors(portrait.position, landscape.position, t);
      chase.target.lerpVectors(portrait.target, landscape.target, t);
      chase.fov = mix(portrait.fov, landscape.fov, t);
      near.position.lerpVectors(ENTRY.portrait.position, ENTRY.landscape.position, t);
      near.target.lerpVectors(ENTRY.portrait.target, ENTRY.landscape.target, t);
      near.fov = mix(ENTRY.portrait.fov, ENTRY.landscape.fov, t);

      // Whole planet, sized by the narrow side of the screen, moon behind it.
      const halfV = (chase.fov * Math.PI) / 360;
      const halfH = Math.atan(Math.tan(halfV) * aspect);
      const half = Math.min(halfH, halfV);
      const share = aspect < 1 ? 0.7 : 0.56;
      const distance = PLANET_RADIUS / Math.sin(half * share);
      wide.position.copy(MOON_DIRECTION).multiplyScalar(-distance);
      wide.position.y += distance * 0.06;
      wide.target.set(0, aspect < 1 ? -PLANET_RADIUS * 0.1 : 0, 0);
      // Slide so the moon peeks out over the planet's shoulder, as on the cover.
      const across = new Vector3(-MOON_DIRECTION.z, 0, MOON_DIRECTION.x).normalize();
      wide.position.addScaledVector(across, -distance * Math.tan(half * share) * 0.34);
      introMoon = half * share * 1.02;
    },
    update(seconds, time, pulse, heroHeight, reducedMotion) {
      const calm = reducedMotion ? 0 : 1;
      follow += (heroHeight - follow) * (1 - Math.exp(-seconds * 7));
      const swoop = clamp01((introTime - INTRO_HOLD) / INTRO_SWOOP);
      const eased = swoop * swoop * swoop * (swoop * (swoop * 6 - 15) + 10);
      opening = 1 - eased;
      away = Math.max(opening, smoothstep(0, 1, pullBack));

      position.copy(chase.position);
      target.copy(chase.target);
      const nearing = smoothstep(0, 1, approach);
      position.lerp(target, APPROACH.closer * nearing);
      position.y -= APPROACH.lower * nearing;
      const close = smoothstep(0, 1, entry);
      position.lerp(near.position, close);
      target.lerp(near.target, close);
      position.y += follow * 0.22;
      target.y += follow * 0.34;
      // Breathing: a few centimetres, on the beat.
      position.y += calm * (Math.sin(time * 0.8) * 0.05 + pulse * 0.012);
      position.x += calm * Math.sin(time * 0.53) * 0.05;
      position.y -= nudge * 0.16;
      target.y -= nudge * 0.22;

      if (away > 0) {
        // An arc that rises over the planet instead of cutting through it.
        middle.copy(wide.position).multiplyScalar(0.36);
        middle.y = PLANET_RADIUS * 2.3;
        bezier(position, start.copy(position), middle, wide.position, away);
        target.lerp(wide.target, smoothstep(0, 0.9, away));
        const orbit = calm * Math.sin(time * 0.25) * 0.8 * away;
        position.x += orbit * 0.4;
        position.z += orbit;
        position.multiplyScalar(1 + room.farther * Math.max(smoothstep(0.2, 1, pullBack), room.title > 0 ? opening : 0));
      }
      camera.position.copy(position);
      const tilt = lean * (1 - away) * (1 - close) * upright;
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      if (tilt !== 0) camera.rotateZ(-tilt);
      camera.fov = mix(chase.fov, near.fov, close * (1 - away)) * (1 + calm * (speed * 0.06 + pulse * 0.0025) * (1 - away));
      const slide = smoothstep(0.2, 1, pullBack);
      if (slide > 0 || (opening > 0 && room.title > 0)) {
        const { width, height } = room;
        const down = room.y * slide + room.title * opening * (1 - slide);
        camera.setViewOffset(width, height, room.x * slide * width, down * height, width, height);
      } else if (camera.view?.enabled) {
        camera.clearViewOffset();
      }
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (pullBack > 0) {
        // On the way out he would leave the picture at the top: it waits for him.
        top.set(0, PLANET_RADIUS + HEADROOM.high * (1 + HEADROOM.grown * smoothstep(0, 1, pullBack)), 0).project(camera);
        const over = (top.y - HEADROOM.line) * smoothstep(0, 0.12, pullBack);
        if (over > 0) {
          const { view } = camera;
          const { width, height } = room;
          camera.setViewOffset(width, height, view?.enabled ? view.offsetX : 0, (view?.enabled ? view.offsetY : 0) - (over / 2) * height, width, height);
          camera.updateProjectionMatrix();
        }
      }
      moonSize = mix(0.14, introMoon, away);
    }
  };
};
