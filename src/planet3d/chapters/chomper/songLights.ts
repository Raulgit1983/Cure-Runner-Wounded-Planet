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

/**
 * While Chomper rests, the song that closes the journey writes itself in the
 * morning sky: one light for each note, when it sounds. Left to right is time,
 * higher is higher in pitch, larger is longer. One line for each of its tunes.
 */
export interface SongLights {
  readonly node: Group;
  /** Lays the song out; nothing shines yet. */
  write(notes: readonly EndingNote[]): void;
  clear(): void;
  /** `beat`: how far the song is. */
  update(beat: number, camera: PerspectiveCamera, calm: boolean): void;
}

const MOST = 96;
const DISTANCE = 60;
/**
 * Where a new line begins, in beats: the planet, the moon (its bars count
 * three), the forest, Chomper, and the planet's way home.
 */
const LINES = [0, 8, 14, 22, 30];
const LINE_BEATS = 8;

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
  const points = new Points(
    lights,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-chomper-song',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: shared,
        vertexShader: /* glsl */ `
          uniform float uBeat; uniform float uScale; uniform float uCalm; uniform float uTime;
          attribute vec3 aSound; varying float vPower; varying float vRing; varying float vMine;
          void main() {
            float since = uBeat - aSound.x;
            float on = smoothstep(-0.02, 0.12, since);
            // Swells while it sounds, then stays as a small steady star.
            float ringing = on * smoothstep(aSound.y + 0.5, aSound.y * 0.4, since);
            float twinkle = 1.0 - 0.18 * (1.0 - uCalm) * (0.5 + 0.5 * sin(uTime * 1.7 + aSound.x * 5.0));
            vPower = on * (0.8 * twinkle + 0.7 * ringing);
            vRing = ringing; vMine = aSound.z;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = uScale * (0.030 + 0.008 * min(aSound.y, 4.0)) * (1.0 + 0.7 * ringing * (1.0 - 0.6 * uCalm)) * step(0.001, on);
          }`,
        fragmentShader: /* glsl */ `
          varying float vPower; varying float vRing; varying float vMine;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float r = length(p);
            float core = smoothstep(0.34, 0.20, r);
            float rays = smoothstep(0.10, 0.0, p.x * p.y * 3.0 + (p.x + p.y) * 0.08) * smoothstep(1.0, 0.25, max(p.x, p.y));
            float halo = exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r) * 0.55;
            vec3 tone = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.86, 0.50), vMine);
            gl_FragColor = vec4(tone * (core * 1.1 + rays * 0.7 + halo * (0.5 + vRing)) * vPower, 1.0);
          }`
      })
    )
  );
  // A thread from each note to the next draws the shape of the tune.
  const threads = disposer.add(new BufferGeometry());
  const threadPlace = buffer(MOST * 2, 3);
  const threadBeat = buffer(MOST * 2, 1);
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
        vertexShader: `uniform float uBeat; attribute float aBeat; varying float vOn;
          void main() { vOn = smoothstep(-0.05, 0.25, uBeat - aBeat); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float vOn; void main() { gl_FragColor = vec4(1.0, 0.95, 0.86, vOn * 0.42); }`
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

  return {
    node,
    write(notes) {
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
        // In halves of the screen: the upper part, over his resting coils.
        const gap = starts.length > 1 ? 0.62 / starts.length : 0.34;
        const top = starts.length > 1 ? 0.86 : 0.62;
        const x = -0.76 + (1.52 * (beat - starts[line])) / LINE_BEATS + 0.06;
        const y = top - gap * (line + 0.85) + gap * 0.74 * ((midi - low) / Math.max(1, high - low));
        place.setXYZ(i, x, y, 0);
        sound.setXYZ(i, beat, beats, lead ? 1 : 0);
        if (line === before) {
          threadPlace.setXYZ(threadCount * 2, place.getX(i - 1), place.getY(i - 1), 0);
          threadPlace.setXYZ(threadCount * 2 + 1, x, y, 0);
          threadBeat.setX(threadCount * 2, beat);
          threadBeat.setX(threadCount * 2 + 1, beat);
          threadCount += 1;
        }
        before = line;
      }
      for (const attribute of [place, sound, threadPlace, threadBeat]) attribute.needsUpdate = true;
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
      // Hangs in front of the camera, far away, so every screen shows it whole.
      camera.getWorldDirection(ahead);
      node.position.copy(camera.position).addScaledVector(ahead, DISTANCE);
      node.quaternion.copy(camera.quaternion);
      const half = Math.tan((camera.fov * Math.PI) / 360) * DISTANCE;
      // On a wide screen the lines stay as long as they can be read at a glance.
      const wide = half * Math.min(camera.aspect, mix(1, 1.15, smoothstep(1, 2, camera.aspect)));
      node.scale.set(wide, half, 1);
    }
  };
};
