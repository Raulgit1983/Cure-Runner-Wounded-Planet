import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera
} from 'three';
import type { Kit, SymbolId } from '../contracts';
import { planetPalette } from '../content/worldConfig';
import { symbols } from '../game/notation';

/**
 * Written notes that always face the camera: the orbit around a healed world
 * and the trail between two of them. They are seen small and by the hundred, so
 * they are flat cut-outs of a few triangles; the notes on the path have volume.
 *
 * Sizes are in head widths, as in `notation/shapes.ts`. Higher is higher in
 * pitch here too.
 */
export interface Glyphs {
  readonly node: Group;
  /** Forgets the last picture; what is drawn now faces this camera. */
  begin(camera: PerspectiveCamera | null): void;
  /**
   * One sign with its first head at `at`. `size` is the width of a head in
   * world units. `glows` has one value per head: 0 resting, 1 sounding.
   */
  draw(symbol: SymbolId | 's', steps: readonly number[], at: Vector3, size: number, glows: ArrayLike<number>): void;
  /** Hands everything drawn since `begin` to the graphics card. */
  end(): void;
}

type PartId = 'full' | 'open' | 'whole' | 'bar' | 'flag' | 'halo';
type Point = readonly [number, number];

const STEM = { left: 0.33, right: 0.5, foot: 0.1, top: 2.5 };
const BEAM = { thick: 0.3, next: 0.48, slope: 0.18, shortest: 2.3 };
/** One step of the scale. On five lines it is half a head; so it is here. */
export const STEP = 0.36;
/** From one head of a group to the next. */
const NEXT_HEAD = { eighth: 1.75, sixteenth: 1.4 };

/** Room a sign takes in a line of music, in head widths: longer notes get more. */
export const roomOf = (symbol: SymbolId | 's') => {
  if (symbol === 's' || symbol === 'e') return 2.2;
  const { heads, beats } = symbols[symbol];
  return headAt(symbol, heads.length - 1) + (beats >= 4 ? 3.8 : beats >= 2 ? 3.2 : 2.5);
};
const headAt = (symbol: SymbolId, head: number) => {
  let x = 0;
  for (let i = 0; i < head; i += 1) x += symbols[symbol].heads[i].beats >= 0.5 ? NEXT_HEAD.eighth : NEXT_HEAD.sixteenth;
  return x;
};

const oval = (rx: number, ry: number, tilt: number, count: number): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const theta = (i / count) * Math.PI * 2;
    const [x, y] = [Math.cos(theta) * rx, Math.sin(theta) * ry];
    return [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
  });

/** Flat shapes. `aEdge` points out of the shape: the ink grows that way. */
const shape = (points: readonly Point[], edges: readonly Point[], faces: readonly number[]) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap(([x, y]) => [x, y, 0])), 3));
  geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(edges.flatMap(([x, y]) => [x, y])), 2));
  geometry.setIndex([...faces]);
  return geometry;
};
const disc = (rx: number, ry: number, tilt: number, count = 14) => {
  const rim = oval(rx, ry, tilt, count);
  const faces: number[] = [];
  for (let i = 1; i < count - 1; i += 1) faces.push(0, i, i + 1);
  return shape(rim, oval(1, 1, tilt, count), faces);
};
const ring = (outer: Point[], inner: Point[]) => {
  const count = outer.length;
  const faces: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    faces.push(i, j, count + i, j, count + j, count + i);
  }
  const away = ([x, y]: Point, sign: number): Point => {
    const length = Math.hypot(x, y) || 1;
    return [(x / length) * sign, (y / length) * sign];
  };
  return shape([...outer, ...inner], [...outer.map((p) => away(p, 1)), ...inner.map((p) => away(p, -0.7))], faces);
};
const FLAG: readonly Point[] = [[0.34, 2.5], [0.5, 2.5], [0.42, 1.85], [0.72, 2.0], [0.72, 1.55], [1.06, 1.55], [0.92, 1.1], [1.02, 1.08]];

const create: Record<PartId, () => BufferGeometry> = {
  full: () => disc(0.52, 0.37, 0.36),
  open: () => ring(oval(0.54, 0.38, 0.36, 16), oval(0.36, 0.17, 0.6, 16)),
  whole: () => ring(oval(0.66, 0.4, 0, 16), oval(0.27, 0.21, 2.15, 16)),
  /** One by one from its lower left corner: stems and beams, stretched. */
  bar: () => shape([[0, 0], [1, 0], [1, 1], [0, 1]], [[-1, -1], [1, -1], [1, 1], [-1, 1]], [0, 1, 2, 0, 2, 3]),
  flag: () =>
    shape(
      FLAG,
      FLAG.map((_, i): Point => (i % 2 ? [0.8, 0.6] : [-0.8, -0.6])),
      [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 4, 6, 5, 5, 6, 7]
    ),
  /** Light around a head that sounds. */
  halo: () => shape([[-1, -1], [1, -1], [1, 1], [-1, 1]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 1, 2, 0, 2, 3])
};

export const createGlyphs = ({ uniforms, disposer }: Kit, heads: number): Glyphs => {
  // A sign that is only just appearing can be flat along one axis: its length keeps a floor.
  const vertexShader = (ink: boolean) => /* glsl */ `
    attribute vec2 aEdge; attribute float aGlow;
    varying float vGlow; varying vec2 vAt;
    void main() {
      mat4 place = modelMatrix * instanceMatrix;
      vec4 world = place * vec4(position, 1.0);
      vGlow = aGlow; vAt = position.xy;
      ${
        ink
          ? `
      float away = distance(cameraPosition, world.xyz);
      vec3 across = place[0].xyz / max(length(place[0].xyz), 0.000001); vec3 along = place[1].xyz / max(length(place[1].xyz), 0.000001);
      // Never thicker than a fifth of a small head, or the note turns to ink.
      float deep = length(place[2].xyz);
      float line = min(0.028 + away * 0.0022, 0.20 * deep);
      world.xyz += (across * aEdge.x + along * aEdge.y) * line - place[2].xyz / max(deep, 0.000001) * 0.05;`
          : ''
      }
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;
  const body = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-glyph',
      side: 2,
      uniforms: { uDetail: uniforms.uDetail },
      vertexShader: vertexShader(false),
      fragmentShader: /* glsl */ `
        uniform sampler2D uDetail;
        varying float vGlow; varying vec2 vAt;
        void main() {
          float marks = texture2D(uDetail, vAt * 0.35 + 0.2).r;
          float high = smoothstep(-0.4, 0.4, vAt.y + vAt.x * 0.3);
          // Always a full gold: white is only for the one that sounds.
          vec3 gold = mix(vec3(0.93, 0.50, 0.09), vec3(1.0, 0.78, 0.26), high);
          gold *= 1.0 - marks * 0.22;
          vec3 sounding = vec3(1.45, 1.40, 1.16);
          gl_FragColor = vec4(mix(gold * 0.98, sounding, clamp(vGlow, 0.0, 1.0)), 1.0);
        }`
    })
  );
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-glyph-ink',
      side: 2,
      uniforms: { uInk: { value: new Color(planetPalette.ink) } },
      vertexShader: vertexShader(true),
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  const halo = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-glyph-halo',
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      vertexShader: vertexShader(false),
      fragmentShader: /* glsl */ `
        varying float vGlow; varying vec2 vAt;
        void main() {
          float r = length(vAt);
          float cover = ((1.0 - smoothstep(0.1, 1.0, r)) * 0.75 + (1.0 - smoothstep(0.02, 0.10, abs(r - 0.72))) * 0.55) * clamp(vGlow, 0.0, 1.0);
          gl_FragColor = vec4(vec3(1.0, 0.80, 0.36) * cover, clamp(cover * 0.7, 0.0, 1.0));
        }`
    })
  );

  const node = new Group();
  const capacities: Record<PartId, number> = { full: heads, open: 40, whole: 16, bar: heads * 2, flag: heads, halo: 24 };
  const createPart = (id: PartId) => {
    const capacity = capacities[id];
    const geometry = disposer.add(create[id]());
    const glow = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
    geometry.setAttribute('aGlow', glow);
    const light = id === 'halo';
    const front = new InstancedMesh(geometry, light ? halo : body, capacity);
    // Light has no ink line.
    const line = light ? front : new InstancedMesh(geometry, ink, capacity);
    line.instanceMatrix = front.instanceMatrix;
    front.instanceMatrix.setUsage(DynamicDrawUsage);
    for (const mesh of light ? [front] : [line, front]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
      disposer.add(mesh);
      node.add(mesh);
    }
    return { front, line, glow, capacity, count: 0 };
  };
  const parts = {
    full: createPart('full'),
    open: createPart('open'),
    whole: createPart('whole'),
    bar: createPart('bar'),
    flag: createPart('flag'),
    halo: createPart('halo')
  };
  const everyPart = Object.values(parts);

  const matrix = new Matrix4();
  const right = new Vector3();
  const up = new Vector3();
  const out = new Vector3();
  const origin = new Vector3();
  /** One part at (x, y) of the sign, in head widths. `slant`: rise of a beam. */
  const put = (id: PartId, x: number, y: number, width: number, height: number, size: number, glow: number, slant = 0) => {
    const part = parts[id];
    if (part.count >= part.capacity) return;
    const e = matrix.elements;
    e[0] = (right.x * width + up.x * slant) * size;
    e[1] = (right.y * width + up.y * slant) * size;
    e[2] = (right.z * width + up.z * slant) * size;
    e[4] = up.x * height * size;
    e[5] = up.y * height * size;
    e[6] = up.z * height * size;
    e[8] = out.x * size;
    e[9] = out.y * size;
    e[10] = out.z * size;
    e[12] = origin.x + (right.x * x + up.x * y) * size;
    e[13] = origin.y + (right.y * x + up.y * y) * size;
    e[14] = origin.z + (right.z * x + up.z * y) * size;
    part.front.setMatrixAt(part.count, matrix);
    part.glow.setX(part.count, glow);
    part.count += 1;
  };
  const xs = new Float32Array(4);
  /** Behind the note, so that its shape stays written on top of the light. */
  const shineAt = (x: number, y: number, size: number, glow: number) => {
    if (glow < 0.02) return;
    origin.addScaledVector(out, -0.12);
    put('halo', x, y, 1.9 * (0.6 + 0.4 * glow), 1.9 * (0.6 + 0.4 * glow), size, glow);
    origin.addScaledVector(out, 0.12);
  };

  return {
    node,
    begin(camera) {
      for (const part of everyPart) part.count = 0;
      if (!camera) return;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      out.setFromMatrixColumn(camera.matrixWorld, 2);
    },
    draw(symbol, steps, at, size, glows) {
      if (size <= 0.004) return;
      const lone = symbol === 's' || symbol === 'e';
      const spec = symbols[symbol === 's' ? 'e' : symbol];
      const count = steps.length;
      const base = steps[0] * STEP;
      origin.copy(at);
      if (count === 1) {
        const glow = glows[0];
        const swell = 1 + 0.32 * glow;
        shineAt(0, base, size, glow);
        put(spec.head === 'whole' ? 'whole' : spec.head === 'open' ? 'open' : 'full', 0, base, swell, swell, size, glow);
        if (spec.head !== 'whole') put('bar', STEM.left, base + STEM.foot, STEM.right - STEM.left, STEM.top - STEM.foot, size, glow);
        if (lone) put('flag', 0, base, 1, 1, size, glow);
        if (symbol === 's') put('flag', 0, base - 0.62, 1, 1, size, glow);
        if (spec.dotted) put('full', 0.95, base + 0.12, 0.32, 0.42, size, glow);
        return;
      }
      let x = 0;
      for (let i = 0; i < count; i += 1) {
        xs[i] = x;
        x += spec.heads[i].beats >= 0.5 ? NEXT_HEAD.eighth : NEXT_HEAD.sixteenth;
        shineAt(xs[i], steps[i] * STEP, size, glows[i]);
        put('full', xs[i], steps[i] * STEP, 1 + 0.32 * glows[i], 1 + 0.32 * glows[i], size, glows[i]);
      }
      const span = xs[count - 1];
      const slope = Math.max(-BEAM.slope, Math.min(BEAM.slope, ((steps[count - 1] - steps[0]) * STEP * 0.5) / span));
      const shortest = BEAM.shortest + (spec.beams.length - 1) * 0.3;
      let raise = -Infinity;
      for (let i = 0; i < count; i += 1) raise = Math.max(raise, steps[i] * STEP + shortest - slope * xs[i]);
      for (let i = 0; i < count; i += 1) {
        const foot = steps[i] * STEP + STEM.foot;
        put('bar', xs[i] + STEM.left, foot, STEM.right - STEM.left, raise + slope * (xs[i] + STEM.right) - foot, size, glows[i]);
      }
      for (let row = 0; row < spec.beams.length; row += 1) {
        const [from, to] = spec.beams[row];
        const left = xs[from] + STEM.left;
        const width = xs[to] + STEM.right - left;
        put('bar', left, raise + slope * left - BEAM.thick - row * BEAM.next, width, BEAM.thick, size, 0, slope * width);
      }
    },
    end() {
      for (const part of everyPart) {
        part.front.count = part.count;
        part.line.count = part.count;
        part.front.visible = part.line.visible = part.count > 0;
        part.front.instanceMatrix.needsUpdate = true;
        part.glow.needsUpdate = true;
      }
    }
  };
};
