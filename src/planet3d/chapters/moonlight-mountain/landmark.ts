import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Kit } from '../../contracts';
import { between, createRandom, type Random } from '../../core/random';
import { GeometryBuilder } from '../../render/GeometryBuilder';
import { lightingGlsl } from '../../render/inkMaterials';
import { addShard } from './crystals';
import { surfaceUniforms, type MountainUniforms } from './mirror';
import { palette } from './skin';

/**
 * The great double peak. One unit is the height of its main tip. The numbers
 * are measured on Mateo's pencil sheet: the left tip at four fifths, the notch
 * between them at seven tenths, a gentle left flank and a steep right one.
 */
const NOTCH = { x: -0.2, y: 0.69 };
const LEFT_TIP = { x: -0.29, y: 0.815 };
const ROCK = 0;
const CRYSTAL = 1;

const rockTones = palette.rock.map((hex) => new Color(hex));
const pale = palette.mirror.map((hex) => new Color(hex).lerp(new Color('#cfe6dc'), 0.35));

interface PeakPlan {
  tip: Vector3;
  /** Where its two flanks reach the ground, and how deep it is. */
  left: number;
  right: number;
  depth: number;
  rings: readonly number[];
  sides: number;
}

/** A peak cut in facets. Some of its edges carry a drawn line. */
const addPeak = (builder: GeometryBuilder, random: Random, { tip, left, right, depth, rings, sides }: PeakPlan) => {
  const rows = rings.map((t, row) => {
    const y = tip.y * t;
    const from = left + (tip.x - left) * t;
    const to = right + (tip.x - right) * t;
    const middle = (from + to) / 2;
    const half = (to - from) / 2;
    if (t === 1) return Array.from({ length: sides }, () => tip.clone());
    return Array.from({ length: sides }, (_, i) => {
      // Every ring stands half a step round from the one below: the faces are
      // long points up and down, as rock breaks, and never a wall of tiles.
      const theta = ((i + row / 2) / sides) * Math.PI * 2 + 0.2 + (t === 0 ? 0 : between(random, -0.13, 0.13));
      const reach = 1 + (t === 0 ? 0 : between(random, -0.15, 0.17));
      return new Vector3(
        middle + Math.cos(theta) * half * reach,
        y + (t === 0 ? 0 : between(random, -0.09, 0.09) * (1 - t * 0.5)),
        tip.z + Math.sin(theta) * depth * (1 - t) * reach
      );
    });
  });
  const centre = new Vector3((left + right) / 2, 0, tip.z);
  const triangle = (a: Vector3, b: Vector3, c: Vector3, lines: readonly [number, number, number], colour: Color, chance: number) => {
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.lengthSq() < 1e-12) return;
    normal.normalize();
    const ids = [a, b, c].map((point, k) => {
      const out = point.clone().sub(centre);
      out.y = out.y * 0.4 + (point.distanceToSquared(tip) < 1e-9 ? 1 : 0);
      // How far from each side, for the pencil line; 1 where there is none.
      const edge = [0, 1, 2].map((side) => (lines[side] ? (side === k ? 1 : 0) : 1));
      return builder.vertex({ position: point, normal, hull: out.normalize(), colour, mark: [edge[0], edge[1]], sway: edge[2], light: [chance, ROCK], along: point.y });
    });
    builder.triangle(ids[0], ids[1], ids[2]);
  };
  for (let row = 0; row < rows.length - 1; row += 1) {
    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      const [a, b, c, d] = [rows[row][i], rows[row][j], rows[row + 1][i], rows[row + 1][j]];
      const tone = () => rockTones[Math.floor(random() * rockTones.length)].clone().lerp(rockTones[0], 0.3).multiplyScalar(between(random, 0.94, 1.08));
      const up = random() < 0.7 ? 1 : 0;
      const other = random() < 0.7 ? 1 : 0;
      const flat = random() < 0.22 ? 1 : 0;
      // Lines on what runs down the mountain, few on what runs across it.
      triangle(a, c, b, [other, 0, up], tone(), random());
      triangle(b, c, d, [flat, 0, 0], tone(), random());
    }
  }
};

const createPeaks = () => {
  const random = createRandom(63);
  const builder = new GeometryBuilder();
  addPeak(builder, random, { tip: new Vector3(0, 1, 0), left: -0.66, right: 0.44, depth: 0.42, rings: [0, 0.36, 0.66, 0.87, 1], sides: 9 });
  addPeak(builder, random, { tip: new Vector3(LEFT_TIP.x, LEFT_TIP.y, 0.1), left: -0.72, right: 0.12, depth: 0.36, rings: [0, 0.4, 0.74, 1], sides: 8 });
  // The two horns on the right lean out, as he drew them.
  addPeak(builder, random, { tip: new Vector3(0.5, 0.53, 0.14), left: 0.0, right: 0.4, depth: 0.2, rings: [0, 0.45, 0.8, 1], sides: 6 });
  addPeak(builder, random, { tip: new Vector3(0.6, 0.45, 0.06), left: 0.3, right: 0.66, depth: 0.16, rings: [0, 0.5, 1], sides: 6 });
  return builder.build();
};

/** The row of crystals at its foot, crossing each other. */
const createFoot = () => {
  const random = createRandom(310);
  const builder = new GeometryBuilder();
  const face = new Vector3(0, 0, 1);
  const up = new Vector3(0, 1, 0);
  const count = 19;
  for (let i = 0; i < count; i += 1) {
    const x = ((i + 0.5) / count) * 1.9 - 0.95 + between(random, -0.03, 0.03);
    const lean = (i % 2 ? 1 : -1) * between(random, 0.18, 0.62);
    const tall = between(random, 0.24, 0.4) * (1 - 0.3 * Math.abs(x)) * (i % 3 ? 1 : 1.3);
    addShard(builder, random, {
      foot: new Vector3(x, -0.02, 0.5 + (i % 3) * 0.05), up, face: face.clone().applyAxisAngle(up, between(random, -0.5, 0.5)),
      lean, height: tall, width: tall * between(random, 0.3, 0.52), tip: Math.sign(lean) * between(random, 0.4, 0.95), light: random()
    });
  }
  const geometry = builder.build();
  const colour = geometry.attributes.color as BufferAttribute;
  const kind = geometry.attributes.aLight as BufferAttribute;
  const along = geometry.attributes.aAlong as BufferAttribute;
  const { position } = geometry.attributes;
  for (let i = 0; i < colour.count; i += 1) {
    kind.setY(i, CRYSTAL + kind.getY(i));
    along.setX(i, position.getY(i));
    if (kind.getY(i) > CRYSTAL) {
      const tone = pale[Math.floor(kind.getX(i) * 7.99) % pale.length];
      colour.setXYZ(i, tone.r, tone.g, tone.b);
    }
  }
  return geometry;
};

/** How solid the mountain is at a height. The row at its foot is only for close by. */
const footGlsl = /* glsl */ `
  uniform float uAfar;
  float solid(float height, float kind) {
    float rock = smoothstep(mix(0.02, -0.02, uAfar), mix(0.20, 0.26, uAfar), height);
    return kind < 0.5 ? rock : smoothstep(-0.02, 0.15, height) * (1.0 - smoothstep(0.0, 0.5, uAfar));
  }
`;

export interface Landmark {
  readonly node: Group;
  /** Ending: height of the light on it, moonlight in the notch, and the rays. */
  climb: number;
  /** 0..1: seen from far away its foot dissolves in the air, so that nothing floats. */
  afar: number;
  notch: number;
  rays: number;
}

export const createLandmark = ({ uniforms, disposer }: Kit, own: MountainUniforms): Landmark => {
  const node = new Group();
  const uClimb = { value: 0 };
  const uNotch = { value: 0 };
  const uRays = { value: 0 };
  const uAfar = { value: 0 };
  const material = disposer.add(
    new ShaderMaterial({
      name: 'mountain-rock',
      vertexColors: true,
      transparent: true,
      uniforms: { ...surfaceUniforms(uniforms, own), uClimb, uNotch, uAfar },
      vertexShader: /* glsl */ `
        attribute vec2 aMark; attribute vec2 aLight; attribute float aAlong; attribute float aSway;
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vAt; varying vec3 vEdge; flat varying vec2 vFace; flat varying float vKind;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz; vAt = position; vColour = color;
          vEdge = vec3(aMark, aSway); vFace = aLight; vKind = aLight.y;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail; uniform sampler2D uPatina; uniform vec3 uCore; uniform vec3 uMoonlight; uniform float uMoonBeat;
        uniform vec3 uSkyLow; uniform vec3 uSkyMid; uniform vec3 uSkyGlow; uniform float uClimb; uniform float uNotch;
        ${footGlsl}
        varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vAt; varying vec3 vEdge; flat varying vec2 vFace; flat varying float vKind;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 view = normalize(cameraPosition - vWorld);
          vec2 paper = vAt.xy * vec2(1.7, 2.6) + vAt.yx * 0.7;
          vec3 marks = texture2D(uDetail, paper).rgb;
          vec3 fine = uPlain < 0.5 ? texture2D(uDetail, paper * 2.3 + 0.4).rgb : marks.yxz;
          float reached = smoothstep(vAt.y - 0.02, vAt.y + 0.14, uClimb);
          vec3 colour;
          if (vKind < 0.5) {
            vec3 albedo = vColour * (1.18 + texture2D(uPatina, paper * 0.4).r * 0.34) * (1.0 - marks.x * 0.26 - fine.x * 0.12);
            // His plate is blue on the left tip and violet below.
            albedo = mix(albedo, albedo * mix(vec3(1.16, 0.92, 1.26), vec3(0.72, 0.98, 1.34), 1.0 - smoothstep(-0.32, -0.05, vAt.x + (0.5 - vAt.y) * 0.3)), uProgress * 0.95);
            colour = pencilLight(albedo, n, view, marks) * (1.0 + 0.04 * uProgress);
            // One more face catches the moon with every quarter of light.
            float quarter = floor(vFace.x * 4.0) * 0.25 + 0.16;
            float caught = smoothstep(quarter, quarter + 0.14, uProgress) * step(0.45, fract(vFace.x * 7.0));
            colour += uMoonlight * albedo * caught * (0.34 + 0.36 * uMoonBeat);
            vec3 width = fwidth(vEdge) + 0.0001;
            vec3 lines = 1.0 - smoothstep(width * 0.7, width * 1.9, vEdge);
            float line = max(lines.x, max(lines.y, lines.z)) * (0.45 + 0.55 * smoothstep(0.1, 0.5, fine.x + 0.25));
            vec3 ridge = mix(vec3(0.030, 0.040, 0.076), uMoonlight * 0.80, clamp(smoothstep(0.55, 1.0, uProgress) * 0.55 + reached * 0.65, 0.0, 1.0));
            colour = mix(colour, ridge, line * 0.8);
            // The ending: light climbs both sides and gathers below the notch.
            float off = (vAt.y - uClimb) * 9.0;
            float crest = exp(-off * off) * step(0.001, uClimb) * step(uClimb, 1.19);
            colour += uMoonlight * (crest * 0.55 + reached * albedo * 0.9);
            float gap = length((vAt.xy - vec2(${NOTCH.x.toFixed(2)}, ${NOTCH.y.toFixed(2)} + 0.06)) * vec2(1.0, 0.9));
            // Moonlight in the notch falls on the rock around it.
            colour += uMoonlight * uNotch * (exp(-gap * 12.0) * 0.62 + exp(-gap * 5.0) * 0.20) * (0.85 + 0.35 * uMoonBeat);
          } else {
            float woken = clamp(smoothstep(vFace.x * 0.7, vFace.x * 0.7 + 0.25, uProgress) + reached, 0.0, 1.0);
            vec3 albedo = vColour * mix(vec3(0.42, 0.47, 0.60), vec3(0.98), woken) * (1.0 - marks.x * 0.28);
            colour = pencilLight(albedo, n, view, marks);
            float bar = abs(fract((vAt.x + vAt.y * 0.7) * 3.1 + vFace.x) - 0.5);
            if (vKind > 1.5) colour += (uSkyGlow * 0.4 + 0.3) * (1.0 - smoothstep(0.05, 0.07, bar)) * (0.05 + 0.18 * woken);
            colour += uCore * woken * (0.05 + 0.07 * uMoonBeat);
          }
          // It stands far away: the air between lifts its foot into the sky.
          float mist = 1.0 - smoothstep(mix(-0.02, 0.12, uAfar), mix(0.50, 0.66, uAfar), vAt.y);
          colour = mix(colour, mix(uSkyLow, uSkyMid, 0.35), mist * mist * (vKind < 0.5 ? mix(0.72, 0.94, uAfar) : 0.30) + 0.05);
          gl_FragColor = vec4(colour, clamp(solid(vAt.y, vKind), 0.0, 1.0));
        }`
    })
  );
  const inkMaterial = disposer.add(
    new ShaderMaterial({
      name: 'mountain-rock-ink',
      side: BackSide,
      transparent: true,
      uniforms: { uInk: { value: new Color(palette.ink) }, uSkyMid: uniforms.uSkyMid, uAfar },
      vertexShader: /* glsl */ `
        attribute vec3 aHull; attribute vec2 aLight; varying float vHeight; flat varying float vKind;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vHeight = position.y; vKind = aLight.y;
          world.xyz += normalize(mat3(modelMatrix) * aHull) * distance(cameraPosition, world.xyz) * 0.0026;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `
        uniform vec3 uInk; uniform vec3 uSkyMid; varying float vHeight; flat varying float vKind;
        ${footGlsl}
        void main() { gl_FragColor = vec4(mix(uInk, uSkyMid, (1.0 - smoothstep(mix(-0.02, 0.16, uAfar), mix(0.35, 0.62, uAfar), vHeight)) * mix(0.6, 1.0, uAfar)), clamp(solid(vHeight - 0.22 * uAfar, vKind), 0.0, 1.0)); }`
    })
  );
  for (const geometry of [disposer.add(createPeaks()), disposer.add(createFoot())]) {
    const [body, ink] = [new Mesh(geometry, material), new Mesh(geometry, inkMaterial)];
    // Behind everything else that lets light through.
    body.renderOrder = -6;
    ink.renderOrder = -5;
    node.add(body, ink);
  }

  // Moonlight that fills the notch like water: a surface that rises in the V.
  const pool = new Mesh(
    disposer.add(new PlaneGeometry(0.62, 0.62)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-notch',
        transparent: true,
        depthWrite: false,
        // Covers a little and adds a little: the moon behind it is almost as pale.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uNotch, uMoonBeat: own.uMoonBeat },
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uNotch; uniform float uMoonBeat; varying vec2 vAt;
          void main() {
            // Level of the light: from the bottom of the notch to the left tip.
            float level = mix(-0.02, 0.095, uNotch);
            // Never past the left tip.
            float held = smoothstep(-0.105, -0.075, vAt.x) * (1.0 - smoothstep(0.12, 0.17, vAt.x));
            float fill = (1.0 - smoothstep(level - 0.012, level + 0.012, vAt.y)) * held * smoothstep(-0.10, -0.03, vAt.y);
            float glow = exp(-length(vAt - vec2(0.0, 0.05)) * 11.0) * (1.0 - smoothstep(0.2, 0.31, length(vAt)));
            float brim = (1.0 - smoothstep(0.004, 0.014, abs(vAt.y - level))) * held;
            float white = clamp(fill * 0.9 + glow * (0.45 + 0.35 * uMoonBeat), 0.0, 1.0) * uNotch;
            gl_FragColor = vec4(vec3(1.0, 0.985, 0.94) * white * 1.18 + vec3(0.6, 0.7, 0.9) * brim * uNotch * 0.5, clamp(white, 0.0, 1.0));
          }`
      })
    )
  );
  pool.position.set(NOTCH.x, NOTCH.y, -0.02);

  // The pencil rays of his coloured plate, going out into the violet.
  const random = createRandom(77);
  const positions: number[] = [];
  const along: number[] = [];
  const phase: number[] = [];
  const indices: number[] = [];
  const RAYS = 16;
  for (let i = 0; i < RAYS; i += 1) {
    const side = i % 2 ? 1 : -1;
    const theta = between(random, 0.42, 1.12);
    const direction = new Vector3(Math.cos(theta) * side, Math.sin(theta), 0);
    // They leave from its two flanks, all the way up.
    const high = 0.34 + 0.5 * ((i + random()) / RAYS);
    const start = new Vector3(side > 0 ? 0.47 * (1 - high) + 0.03 : -0.72 + 0.5 * high, high, -0.3);
    const length = between(random, 0.22, 0.5);
    const wide = new Vector3(-direction.y, direction.x, 0).multiplyScalar(0.0055);
    const first = positions.length / 3;
    for (const t of [0, 1]) {
      for (const sign of [1, -1]) {
        positions.push(...start.clone().addScaledVector(direction, t * length).addScaledVector(wide, sign).toArray());
        along.push(t);
        phase.push(random());
      }
    }
    indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  }
  const rayGeometry = disposer.add(new BufferGeometry());
  rayGeometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  rayGeometry.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 1));
  rayGeometry.setAttribute('aPhase', new BufferAttribute(new Float32Array(phase), 1));
  rayGeometry.setIndex(indices);
  const rays = new Mesh(
    rayGeometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-rays',
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uRays, uMoonBeat: own.uMoonBeat, uDetail: uniforms.uDetail },
        vertexShader: `
          attribute float aAlong; attribute float aPhase; varying float vAlong; varying vec2 vAt;
          void main() { vAlong = aAlong; vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uRays; uniform float uMoonBeat; uniform sampler2D uDetail; varying float vAlong; varying vec2 vAt;
          void main() {
            float drawn = 1.0 - smoothstep(uRays * 1.2 - 0.2, uRays * 1.2, vAlong);
            float pencil = 0.45 + 0.55 * texture2D(uDetail, vAt * 5.0).b;
            gl_FragColor = vec4(vec3(0.72, 0.86, 0.55) * drawn * pencil * uRays * (0.34 + 0.26 * uMoonBeat), 1.0);
          }`
      })
    )
  );
  node.add(pool, rays);
  for (const child of node.children) child.frustumCulled = false;

  return {
    node,
    get afar() {
      return uAfar.value;
    },
    set afar(value) {
      uAfar.value = value;
    },
    get climb() {
      return uClimb.value;
    },
    set climb(value) {
      uClimb.value = value;
    },
    get notch() {
      return uNotch.value;
    },
    set notch(value) {
      uNotch.value = value;
      pool.visible = value > 0.001;
    },
    get rays() {
      return uRays.value;
    },
    set rays(value) {
      uRays.value = value;
      rays.visible = value > 0.001;
    }
  };
};
