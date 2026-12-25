import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3
} from 'three';
import type { CourseNote, CourseView, CreateNoteField } from '../contracts';
import { PLANET_RADIUS, planetPalette } from '../content/worldConfig';
import { clamp01, smoothstep } from '../core/random';
import { symbols } from '../game/notation';
import { lightingGlsl } from '../render/inkMaterials';
import { BEAM, HEAD, partGeometry, STEM, type PartId } from './shapes';

/**
 * The music, written on the path as it is written on paper. Heads stand on
 * their beats, so the distance between two of them is the time between them.
 * First version by the integrator; the notation builder owns it from here.
 */
const CAPACITY: Record<PartId, number> = { headFull: 64, headOpen: 20, headWhole: 12, bar: 120, flag: 12, rest: 8 };
const HALOS = 96;
const BANDS = 48;
const BAND_STEP = 0.5;
/** Where the opening and the finale are seen from; opposite the moon. */
const TOWARDS_VIEWER = new Vector3(-0.9, 0, 0.44);
const REST_HEIGHT = 1.5;
/** Single symbols lean this far towards the camera. Groups lie in the track. */
const YAW = 0.42;
const TONE = { gold: 0, caught: 1, grey: 2 } as const;

export const createNoteField: CreateNoteField = ({ uniforms, disposer }) => {
  const material = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note',
      uniforms: { ...uniforms },
      vertexShader: /* glsl */ `
        attribute float aTone;
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying float vTone;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          vWorld = world.xyz; vLocal = position; vTone = aTone;
          vNormalW = normalize(mat3(place) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail;
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying float vTone;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vLocal.xy * 0.75 + 0.2).rgb;
          vec3 gold = mix(vec3(0.90, 0.46, 0.07), vec3(1.0, 0.74, 0.22), smoothstep(-0.45, 0.5, vLocal.y + vLocal.x * 0.4));
          // Against the orange dawn: paler, creamier, a thicker line around it.
          float dawn = smoothstep(0.62, 0.84, uProgress) * (1.0 - 0.75 * uGlory.y);
          gold = mix(gold, mix(vec3(1.0, 0.64, 0.17), vec3(1.0, 0.89, 0.50), smoothstep(-0.4, 0.35, vLocal.y + vLocal.x * 0.4)), dawn);
          gold = mix(gold, vec3(1.0, 0.90, 0.62), clamp(vTone, 0.0, 1.0));
          float grey = clamp(vTone - 1.0, 0.0, 1.0);
          gold = mix(gold, vec3(0.27, 0.33, 0.52), grey);
          gold *= 1.0 - marks.x * mix(0.30, 0.18, dawn);
          vec3 lit = pencilLight(gold, n, view, marks) * 0.5;
          float front = clamp(dot(n, view), 0.0, 1.0);
          // Lit from inside: this is what the bloom picks up.
          vec3 colour = lit + (gold * (0.76 + 0.10 * dawn + 0.26 * uPulse) + vec3(0.46, 0.30, 0.10) * pow(front, 6.0)) * (1.0 - 0.6 * grey);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-ink',
      side: BackSide,
      uniforms: { uInk: { value: new Color(planetPalette.ink) }, uProgress: uniforms.uProgress },
      vertexShader: /* glsl */ `
        uniform float uProgress;
        attribute vec3 aHull;
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(place) * aHull) * (0.016 + away * 0.0012) * (1.0 + 0.45 * smoothstep(0.62, 0.84, uProgress)) * min(1.0, length(place[2].xyz));
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  const node = new Group();
  const createPart = (id: PartId) => {
    const capacity = CAPACITY[id];
    const geometry = disposer.add(partGeometry[id]());
    const tone = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
    geometry.setAttribute('aTone', tone);
    const body = new InstancedMesh(geometry, material, capacity);
    const line = new InstancedMesh(geometry, ink, capacity);
    line.instanceMatrix = body.instanceMatrix;
    body.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const mesh of [body, line]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      disposer.add(mesh);
      node.add(mesh);
    }
    return { body, line, tone, capacity, count: 0 };
  };
  const parts = {
    headFull: createPart('headFull'),
    headOpen: createPart('headOpen'),
    headWhole: createPart('headWhole'),
    bar: createPart('bar'),
    flag: createPart('flag'),
    rest: createPart('rest')
  };
  const everyPart = Object.values(parts);

  // One soft halo per head, so gold still reads on the pale moon.
  const haloGeometry = disposer.add(new BufferGeometry());
  const dynamic = (count: number, size: number) =>
    new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
  const haloPosition = dynamic(HALOS, 3);
  const haloSize = dynamic(HALOS, 1);
  const haloPower = dynamic(HALOS, 1);
  haloGeometry.setAttribute('position', haloPosition);
  haloGeometry.setAttribute('aSize', haloSize);
  haloGeometry.setAttribute('aPower', haloPower);
  const pointScale = { value: 1 };
  const halos = new Points(
    haloGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-note-halo',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uPulse: uniforms.uPulse, uProgress: uniforms.uProgress, uPointScale: pointScale },
        vertexShader: /* glsl */ `
          uniform float uPointScale; uniform float uPulse; attribute float aSize; attribute float aPower;
          varying float vPower;
          void main() {
            vPower = aPower;
            vec4 view = viewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = min(aSize * (1.0 + 0.16 * uPulse) * uPointScale / -view.z, 220.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uProgress; varying float vPower;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.20) * exp(-r * r * 4.2) * smoothstep(1.0, 0.65, r) * 0.42 * vPower * (1.0 - 0.6 * smoothstep(0.62, 0.84, uProgress)), 1.0);
          }`
      })
    )
  );
  halos.frustumCulled = false;
  halos.renderOrder = 6;
  halos.onBeforeRender = (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.domElement.height;
    pointScale.value = height * camera.projectionMatrix.elements[5] * 0.5;
  };

  // A thread from each head to the ground: its length is the pitch.
  const threadGeometry = disposer.add(new BufferGeometry());
  const threadPosition = dynamic(HALOS * 2, 3);
  threadGeometry.setAttribute('position', threadPosition);
  const threads = new LineSegments(
    threadGeometry,
    disposer.add(new LineBasicMaterial({ color: '#fff5ea', transparent: true, opacity: 0.35, depthWrite: false }))
  );
  threads.frustumCulled = false;

  // A band on the ground as long as the note lasts, under the feet that hear it.
  const bandGeometry = disposer.add(new PlaneGeometry(1, 0.34).rotateX(-Math.PI / 2));
  const bandTone = new InstancedBufferAttribute(new Float32Array(BANDS), 1).setUsage(DynamicDrawUsage);
  bandGeometry.setAttribute('aTone', bandTone);
  const bands = new InstancedMesh(
    bandGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-note-band',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
        uniforms: { uDetail: uniforms.uDetail },
        vertexShader: `
          attribute float aTone; varying float vTone; varying vec2 vAt;
          void main() {
            vTone = aTone; vAt = uv;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D uDetail; varying float vTone; varying vec2 vAt;
          void main() {
            float edge = smoothstep(0.0, 0.16, min(vAt.y, 1.0 - vAt.y));
            float marks = texture2D(uDetail, vAt * vec2(1.0, 0.34)).r;
            gl_FragColor = vec4(vec3(1.0, 0.72, 0.24), edge * vTone * (1.0 - marks * 0.5));
          }`
      })
    ),
    BANDS
  );
  bands.instanceMatrix.setUsage(DynamicDrawUsage);
  bands.frustumCulled = false;
  bands.renderOrder = 3;
  disposer.add(bands);
  node.add(halos, threads, bands);

  const matrix = new Matrix4();
  const right = new Vector3();
  const up = new Vector3();
  const out = new Vector3();
  const origin = new Vector3();
  const spot = new Vector3();
  let spiral = 0;
  let spiralCount = 34;
  let haloCount = 0;
  let threadCount = 0;
  let bandCount = 0;
  /** Of the course drawn last: a mode runs only one at a time. */
  let beatAngle = (Math.PI * 2) / 30;

  /** The frame the next parts are drawn in: standing on the track. */
  const stand = (angle: number, height: number, yaw: number) => {
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    up.set(s, c, 0);
    right.set(c * Math.cos(yaw), -s * Math.cos(yaw), Math.sin(yaw));
    out.set(-c * Math.sin(yaw), s * Math.sin(yaw), Math.cos(yaw));
    origin.copy(up).multiplyScalar(PLANET_RADIUS + height);
  };
  /** One part at (x, y) of the frame, stretched and slanted. In head widths. */
  const put = (id: PartId, x: number, y: number, width: number, height: number, tone: number, slant = 0, thick = 1) => {
    const part = parts[id];
    if (part.count >= part.capacity || width <= 0.002) return;
    const e = matrix.elements;
    e[0] = right.x * width + up.x * slant;
    e[1] = right.y * width + up.y * slant;
    e[2] = right.z * width + up.z * slant;
    e[4] = up.x * height;
    e[5] = up.y * height;
    e[6] = up.z * height;
    e[8] = out.x * thick;
    e[9] = out.y * thick;
    e[10] = out.z * thick;
    e[12] = origin.x + (right.x * x + up.x * y) * HEAD;
    e[13] = origin.y + (right.y * x + up.y * y) * HEAD;
    e[14] = origin.z + (right.z * x + up.z * y) * HEAD;
    part.body.setMatrixAt(part.count, matrix);
    part.tone.setX(part.count, tone);
    part.count += 1;
  };
  const halo = (at: Vector3, size: number, power: number) => {
    if (haloCount >= HALOS || size * power <= 0.02) return;
    haloPosition.setXYZ(haloCount, at.x, at.y, at.z);
    haloSize.setX(haloCount, size);
    haloPower.setX(haloCount, power);
    haloCount += 1;
  };

  const locate = (angle: number, height: number) => {
    const radius = PLANET_RADIUS + height;
    return spot.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0);
  };

  /** Heads of one symbol, reused: x and y in the frame of its middle. */
  const xs = new Float32Array(4);
  const ys = new Float32Array(4);

  const drawMark = (notes: readonly CourseNote[], first: number, count: number, course: CourseView, travel: number, pulse: number) => {
    const lead = notes[first];
    const spec = symbols[lead.symbol];
    const here = travel / course.beatAngle;
    const start = lead.beat - spec.heads[lead.head].at;
    const ahead = start - here;
    if (ahead < -2.6 - spec.beats || ahead > 9) return;
    let caught = false;
    for (let i = 0; i < count; i += 1) if (notes[first + i].state === 'collected') caught = true;
    // Grows in behind the horizon; stays until its value has been heard.
    const over = here - (start + spec.beats);
    const size = smoothstep(9, 6.5, ahead) * (caught ? 1 - clamp01(over / 0.25) : smoothstep(2.6, 0.6, over));
    if (size <= 0.01) return;

    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      if (note.state === 'collected') continue;
      const at = locate(note.beat * course.beatAngle - travel, note.height);
      const missed = note.state === 'missed';
      const quiet = note.quiet ? smoothstep(2.4, 1.2, note.beat - here) : 1;
      halo(at, 0.95 * size, missed ? 0 : quiet * (count > 1 ? 0.6 : 1));
      if (threadCount < HALOS && !missed) {
        threadPosition.setXYZ(threadCount * 2, at.x, at.y, at.z);
        const share = PLANET_RADIUS / (PLANET_RADIUS + note.height);
        threadPosition.setXYZ(threadCount * 2 + 1, at.x * share, at.y * share, 0);
        threadCount += 1;
      }
    }

    const toneOf = (note: CourseNote) =>
      note.state === 'missed' ? TONE.grey : note.state === 'collected' ? TONE.caught : TONE.gold;
    const joined = caught ? TONE.caught : toneOf(lead);
    const swell = 1 + pulse * 0.05;

    if (count === 1) {
      stand(lead.beat * course.beatAngle - travel, lead.height, YAW);
      const id = spec.head === 'whole' ? 'headWhole' : spec.head === 'open' ? 'headOpen' : 'headFull';
      const tone = toneOf(lead);
      put(id, 0, 0, size * swell, size * swell, tone);
      if (spec.head !== 'whole') {
        put('bar', STEM.left * size, STEM.foot * size, (STEM.right - STEM.left) * size, (STEM.top - STEM.foot) * size, tone, 0, 0.8);
      }
      if (spec.flags) put('flag', 0, 0, size, size, tone, 0, 0.8);
      if (spec.dotted) put('headFull', 0.92 * size, 0.2 * size, 0.28 * size, 0.38 * size, tone);
      return;
    }

    const last = notes[first + count - 1];
    const middle = (lead.beat + last.beat) / 2;
    stand(middle * course.beatAngle - travel, 0, 0);
    for (let i = 0; i < count; i += 1) {
      const note = notes[first + i];
      const turn = (note.beat - middle) * course.beatAngle;
      const radius = PLANET_RADIUS + note.height;
      xs[i] = (Math.sin(turn) * radius) / HEAD;
      ys[i] = (Math.cos(turn) * radius - PLANET_RADIUS) / HEAD;
      put('headFull', xs[i], ys[i], size * swell, size * swell, toneOf(note));
    }
    const span = Math.max(0.1, xs[count - 1] - xs[0]);
    const slope = Math.max(-BEAM.slope, Math.min(BEAM.slope, ((ys[count - 1] - ys[0]) / span) * 0.5));
    const shortest = BEAM.shortest[spec.beams.length - 1];
    let raise = -Infinity;
    for (let i = 0; i < count; i += 1) raise = Math.max(raise, ys[i] + shortest - slope * xs[i]);
    for (let i = 0; i < count; i += 1) {
      const foot = ys[i] + STEM.foot;
      put('bar', xs[i] + STEM.left, foot, (STEM.right - STEM.left) * size, (raise + slope * (xs[i] + STEM.right) - foot) * size, joined, 0, 0.8);
    }
    spec.beams.forEach(([from, to], row) => {
      const x = xs[from] + STEM.left;
      const width = xs[to] + STEM.right - x;
      put('bar', x, raise + slope * x - BEAM.thick - row * BEAM.next, width * size, BEAM.thick, joined, slope * width * size, 0.8);
    });
  };

  const drawBand = (note: CourseNote, course: CourseView, travel: number) => {
    const here = travel / course.beatAngle;
    const end = note.beat + note.beats - 0.12;
    if (note.beat - here > 9 || here - end > 2.6) return;
    const ledge = course.ledges.find((entry) => entry.state !== 'folded' && note.beat >= entry.from && note.beat <= entry.to);
    for (let beat = note.beat; beat < end - 0.01 && bandCount < BANDS; beat += BAND_STEP) {
      const length = Math.min(BAND_STEP, end - beat);
      stand((beat + length / 2) * course.beatAngle - travel, (ledge?.height ?? 0) + 0.035, 0);
      const e = matrix.elements;
      const width = length * course.beatAngle * (PLANET_RADIUS + (ledge?.height ?? 0)) * 1.01;
      e[0] = right.x * width; e[1] = right.y * width; e[2] = 0;
      e[4] = up.x; e[5] = up.y; e[6] = 0;
      e[8] = 0; e[9] = 0; e[10] = 1;
      e[12] = origin.x; e[13] = origin.y; e[14] = origin.z;
      bands.setMatrixAt(bandCount, matrix);
      const heard = note.state === 'collected' ? smoothstep(beat - 0.1, beat + 0.3, here) : 0;
      const seen = smoothstep(9, 6.5, beat - here) * smoothstep(2.6, 1, here - end);
      bandTone.setX(bandCount, seen * (note.state === 'missed' ? 0.08 : 0.25 + 0.7 * heard));
      bandCount += 1;
    }
  };

  return {
    node,
    get spiral() {
      return spiral;
    },
    set spiral(value) {
      spiral = value;
    },
    get spiralCount() {
      return spiralCount;
    },
    set spiralCount(value) {
      spiralCount = value;
    },
    locate(note, travel, at) {
      return at.copy(locate(note.beat * beatAngle - travel, note.height));
    },
    update(course, travel, time, pulse, camera, calm) {
      beatAngle = course.beatAngle;
      haloCount = 0;
      threadCount = 0;
      bandCount = 0;
      for (const part of everyPart) part.count = 0;

      const { notes } = course;
      for (let first = 0; first < notes.length; ) {
        let count = 1;
        while (
          first + count < notes.length &&
          notes[first + count].mark === notes[first].mark &&
          notes[first + count].phrase === notes[first].phrase
        ) count += 1;
        drawMark(notes, first, count, course, travel, calm ? 0 : pulse);
        if (notes[first].beats >= 2) drawBand(notes[first], course, travel);
        first += count;
      }
      const here = travel / course.beatAngle;
      for (const rest of course.rests) {
        const ahead = rest.beat - here;
        const size = 0.85 * smoothstep(9, 6.5, ahead) * smoothstep(-2, -0.4, ahead);
        stand(rest.beat * course.beatAngle - travel, REST_HEIGHT, YAW);
        put('rest', 0, 0, size, size, TONE.grey, 0, 0.8);
      }

      if (spiral > 0.01) {
        for (let i = 0; i < spiralCount; i += 1) {
          const climb = (i / spiralCount + time * (calm ? 0.012 : 0.03)) % 1;
          const theta = climb * Math.PI * 5 + (i % 2) * Math.PI + time * (calm ? 0.05 : 0.16);
          const radius = 12.6 + Math.sin(climb * Math.PI) * 2.2;
          origin.set(Math.cos(theta) * radius, -13 + climb * 32, Math.sin(theta) * radius);
          // None of them passes in front of the hero.
          const near = smoothstep(0.05, 0.4, origin.dot(TOWARDS_VIEWER) / radius);
          const level = smoothstep(7, 9, origin.y) * smoothstep(19, 17, origin.y);
          const size = 1.9 * spiral * Math.sin(climb * Math.PI) ** 0.6 * (1 - near * level);
          if (size <= 0.02) continue;
          right.setFromMatrixColumn(camera.matrixWorld, 0);
          up.setFromMatrixColumn(camera.matrixWorld, 1);
          out.setFromMatrixColumn(camera.matrixWorld, 2);
          halo(origin, 0.95 * size, 1);
          const pair = i % 3 === 0;
          for (const x of pair ? [-1, 0.9] : [0]) {
            put('headFull', x * size, -size, size, size, TONE.gold, 0, size);
            put('bar', (x + STEM.left) * size, (STEM.foot - 1) * size, 0.17 * size, 2.3 * size, TONE.gold, 0, 0.8 * size);
          }
          if (pair) put('bar', (STEM.left - 1) * size, 1.14 * size, 2.07 * size, BEAM.thick * size, TONE.gold, 0, 0.8 * size);
          else if (i % 3 === 1) put('flag', 0, -size, size, size, TONE.gold, 0, 0.8 * size);
        }
      }

      for (const part of everyPart) {
        part.body.count = part.count;
        part.line.count = part.count;
        part.body.instanceMatrix.needsUpdate = true;
        part.tone.needsUpdate = true;
      }
      haloGeometry.setDrawRange(0, haloCount);
      haloPosition.needsUpdate = true;
      haloSize.needsUpdate = true;
      haloPower.needsUpdate = true;
      threadGeometry.setDrawRange(0, threadCount * 2);
      threadPosition.needsUpdate = true;
      bands.count = bandCount;
      bands.instanceMatrix.needsUpdate = true;
      bandTone.needsUpdate = true;
    }
  };
};
