import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineSegments,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera
} from 'three';
import type { EndingNote, Kit } from '../../contracts';
import { mix, smoothstep } from '../../core/random';
import { fourSongs } from '../../scores/fourSongs';

/**
 * While Chomper rests, the song that closes the journey writes itself in the
 * morning sky: one light for each note, when it sounds. Left to right is time,
 * higher is higher in pitch, larger is longer. One tune at a time: when it is
 * over its lights go down into the world it belongs to, and the last one stays.
 */
export interface SongLights {
  readonly node: Group;
  /** Lays the song out; nothing shines yet. `upright`: the screen of a phone held upright. */
  write(notes: readonly EndingNote[], homeOf: (line: number) => TuneHome, upright: boolean): void;
  clear(): void;
  /** `beat`: how far the song is. */
  update(beat: number, camera: PerspectiveCamera, calm: boolean): void;
}

/** Where a tune goes when it is over: up to 1 the right and the upper edge of its picture. */
export interface TuneHome {
  x: number;
  y: number;
  /** 1: its lights go there. 0: they fade where they are. */
  goes: number;
}

const MOST = 96;
export const SKY_DISTANCE = 60;
/** Each tune begins where the song of the journey changes hands. */
const LINES = fourSongs.map(({ from }) => from);
const LINE_BEATS = 8;
/** The strip of sky where every tune is written, in halves of the screen. */
const STRIP = { low: 0.74, high: 0.9 };
/** Lower on an upright phone: the camera of the phone covers the middle of its upper edge. */
const STRIP_UPRIGHT = { low: 0.7, high: 0.85 };
/** Beats the lights of a tune need to reach their world. */
const SETTLE = 2;

/**
 * A picture hung in front of the camera, far away, so that every screen shows it
 * whole: half its width and half its height at that distance.
 */
export const skyRoom = (camera: PerspectiveCamera, out: { wide: number; half: number }) => {
  out.half = Math.tan((camera.fov * Math.PI) / 360) * SKY_DISTANCE;
  // On a wide screen the lines stay as long as they can be read at a glance.
  out.wide = out.half * Math.min(camera.aspect, mix(1, 1.15, smoothstep(1, 2, camera.aspect)));
  return out;
};

export const createSongLights = ({ uniforms, disposer }: Kit): SongLights => {
  const node = new Group();
  node.visible = false;
  const shared = { uBeat: { value: -1 }, uScale: { value: 1 }, uCalm: { value: 0 }, uTime: uniforms.uTime };
  const buffer = (count: number, size: number) => new BufferAttribute(new Float32Array(count * size), size);

  const lights = disposer.add(new BufferGeometry());
  const place = buffer(MOST, 3);
  /** x: the beat it sounds on, y: beats it lasts, z: 1 if the player brought it. */
  const sound = buffer(MOST, 3);
  lights.setAttribute('position', place);
  lights.setAttribute('aSound', sound);
  /** x, y: the world it belongs to, z: the beat it leaves on, w: 1 if it goes there. */
  const home = buffer(MOST, 4);
  lights.setAttribute('aHome', home);
  const points = new Points(
    lights,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-song',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: shared,
        // A length in beats is never negative, so the edges of `ringing` rise.
        // A note still to come goes out of the picture: a point of size 0 is one pixel on some phones.
        vertexShader: /* glsl */ `
          uniform float uBeat; uniform float uScale; uniform float uCalm; uniform float uTime;
          attribute vec3 aSound; attribute vec4 aHome; varying float vPower; varying float vRing; varying float vMine;
          void main() {
            float since = uBeat - aSound.x;
            float on = smoothstep(-0.02, 0.12, since);
            // Swells while it sounds, then stays as a small steady star.
            float ringing = on * (1.0 - smoothstep(aSound.y * 0.4, aSound.y + 0.5, since));
            float twinkle = 1.0 - 0.18 * (1.0 - uCalm) * (0.5 + 0.5 * sin(uTime * 1.7 + aSound.x * 5.0));
            vPower = on * (0.8 * twinkle + 0.7 * ringing);
            vRing = ringing; vMine = aSound.z;
            float gone = smoothstep(aHome.z, aHome.z + ${SETTLE.toFixed(1)}, uBeat);
            float goes = aHome.w * (1.0 - uCalm);
            vPower *= 1.0 - smoothstep(0.7 * goes, 1.0, gone);
            vec2 at = mix(position.xy, aHome.xy, goes * gone * gone);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 0.0, 1.0);
            gl_PointSize = uScale * (0.030 + 0.008 * min(aSound.y, 4.0)) * (1.0 + 0.7 * ringing * (1.0 - 0.6 * uCalm));
            if (on < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; }
          }`,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vRing; varying float vMine;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float r = length(p);
            float core = 1.0 - smoothstep(0.20, 0.34, r);
            float rays = (1.0 - smoothstep(0.0, 0.10, p.x * p.y * 3.0 + (p.x + p.y) * 0.08)) * (1.0 - smoothstep(0.25, 1.0, max(p.x, p.y)));
            float halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.7, 1.0, r)) * 0.55;
            vec3 tone = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.86, 0.50), vMine);
            gl_FragColor = vec4(tone * (core * 1.1 + rays * 0.7 + halo * (0.5 + vRing)) * vPower, 1.0);
          }`
      })
    )
  );
  // A thread from each note to the next draws the shape of the tune.
  const threads = disposer.add(new BufferGeometry());
  const threadPlace = buffer(MOST * 2, 3);
  /** x: the beat it is drawn on, y: the beat it goes on. */
  const threadBeat = buffer(MOST * 2, 2);
  threads.setAttribute('position', threadPlace);
  threads.setAttribute('aBeat', threadBeat);
  const lines = new LineSegments(
    threads,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-song-thread',
        transparent: true,
        depthWrite: false,
        uniforms: shared,
        vertexShader: `uniform float uBeat; attribute vec2 aBeat; varying float vOn;
          void main() { vOn = smoothstep(-0.05, 0.25, uBeat - aBeat.x) * (1.0 - smoothstep(0.0, 0.7, uBeat - aBeat.y)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float vOn; void main() { gl_FragColor = vec4(1.0, 0.95, 0.86, clamp(vOn * 0.42, 0.0, 1.0)); }`
      })
    )
  );
  points.frustumCulled = lines.frustumCulled = false;
  lines.renderOrder = 1;
  points.renderOrder = 2;
  points.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    shared.uScale.value = target ? target.height : renderer.domElement.height;
  };
  node.add(lines, points);
  const ahead = new Vector3();
  const room = { wide: 1, half: 1 };

  return {
    node,
    write(notes, homeOf, upright) {
      const strip = upright ? STRIP_UPRIGHT : STRIP;
      const last = notes[notes.length - 1];
      const total = last.beat + last.beats;
      const starts = LINES.filter((beat) => beat < total);
      let threadCount = 0;
      let before = -1;
      const count = Math.min(MOST, notes.length);
      for (let i = 0; i < count; i += 1) {
        const { beat, beats, midi, lead } = notes[i];
        let line = starts.length - 1;
        while (beat < starts[line]) line -= 1;
        const end = starts[line + 1] ?? Infinity;
        const own = notes.filter((note) => note.beat >= starts[line] && note.beat < end);
        const low = Math.min(...own.map((note) => note.midi));
        const high = Math.max(...own.map((note) => note.midi));
        // The last tune is the end of the song: it stays.
        const leaves = line === starts.length - 1 ? 1e6 : end + 0.05 * (i - notes.indexOf(own[0]));
        const x = -0.76 + (1.52 * (beat - starts[line])) / LINE_BEATS + 0.06;
        const y = mix(strip.low, strip.high, (midi - low) / Math.max(1, high - low));
        const its = homeOf(line);
        place.setXYZ(i, x, y, 0);
        sound.setXYZ(i, beat, beats, lead ? 1 : 0);
        home.setXYZW(i, its.x, its.y, leaves, its.goes);
        if (line === before) {
          threadPlace.setXYZ(threadCount * 2, place.getX(i - 1), place.getY(i - 1), 0);
          threadPlace.setXYZ(threadCount * 2 + 1, x, y, 0);
          threadBeat.setXY(threadCount * 2, beat, leaves);
          threadBeat.setXY(threadCount * 2 + 1, beat, leaves);
          threadCount += 1;
        }
        before = line;
      }
      for (const attribute of [place, sound, home, threadPlace, threadBeat]) attribute.needsUpdate = true;
      lights.setDrawRange(0, count);
      threads.setDrawRange(0, threadCount * 2);
      node.visible = true;
    },
    clear() {
      node.visible = false;
    },
    update(beat, camera, calm) {
      if (!node.visible) return;
      shared.uBeat.value = beat;
      shared.uCalm.value = calm ? 1 : 0;
      camera.getWorldDirection(ahead);
      node.position.copy(camera.position).addScaledVector(ahead, SKY_DISTANCE);
      node.quaternion.copy(camera.quaternion);
      skyRoom(camera, room);
      node.scale.set(room.wide, room.half, 1);
    }
  };
};
