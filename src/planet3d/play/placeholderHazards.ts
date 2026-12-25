import { BackSide, Color, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { CourseHazard, CourseView, HazardField, Kit, World } from '../contracts';
import { planetPalette, PLANET_RADIUS } from '../content/worldConfig';
import { between, createRandom, mix, type Random } from '../core/random';
import { GeometryBuilder } from '../render/GeometryBuilder';
import { lightingGlsl } from '../render/inkMaterials';

/**
 * What must be jumped: dark thorns that push up through a crack, and a root
 * that has knotted over the path. Dark plum with ember tips, pointed and low,
 * so they can never be taken for a round gold note. Once jumped, the ember
 * turns to the planet's green.
 *
 * The drawings are taller and wider than what counts as a touch.
 */
const POOL = 4;
const KINDS = ['thorns', 'snag', 'crown'] as const;
const DRAWN_HEIGHT = 1.16;
const LEDGE_BLOCKS = 7;
interface Tones {
  dark: Color;
  body: Color;
}

interface Spike {
  base: Vector3;
  lean: Vector3;
  length: number;
  radius: number;
  bend: Vector3;
}

/** A curved, slightly crooked thorn. `aAlong` runs 0..1 to the tip. */
const addThorn = (builder: GeometryBuilder, spike: Spike, random: Random, { dark, body }: Tones) => {
  const rings = 8;
  const sides = 8;
  const axis = spike.lean.clone().normalize();
  const side = new Vector3(0, 0, 1).cross(axis).normalize();
  const other = new Vector3().crossVectors(axis, side);
  const first = builder.count;
  const twist = random() * 6;
  for (let ring = 0; ring < rings; ring += 1) {
    const t = ring / (rings - 1);
    const centre = spike.base
      .clone()
      .addScaledVector(axis, t * spike.length)
      .addScaledVector(spike.bend, t * t);
    const radius = spike.radius * (1 - t) ** 0.78 * (ring === rings - 1 ? 0 : 1) + 0.004;
    const colour = dark.clone().lerp(body, Math.min(1, t * 1.7));
    for (let i = 0; i <= sides; i += 1) {
      const theta = (i / sides) * Math.PI * 2 + twist;
      const wobble = 1 + 0.13 * Math.sin(theta * 3 + t * 5);
      const normal = side
        .clone()
        .multiplyScalar(Math.cos(theta))
        .addScaledVector(other, Math.sin(theta))
        .addScaledVector(axis, 0.28)
        .normalize();
      builder.vertex({
        position: centre
          .clone()
          .addScaledVector(side, Math.cos(theta) * radius * wobble)
          .addScaledVector(other, Math.sin(theta) * radius * wobble),
        normal,
        colour,
        mark: [i / sides * 1.6, t * spike.length * 2.4],
        along: t
      });
    }
  }
  builder.grid(first, rings, sides + 1, true);
};

/** The knotted root: half a loop along the path, thick in the middle. */
const addLoop = (builder: GeometryBuilder, reach: number, rise: number, radius: number, depth: number, twist: number, { dark, body }: Tones) => {
  const rings = 18;
  const sides = 9;
  const first = builder.count;
  const point = (t: number) => {
    const angle = Math.PI * t;
    return new Vector3(
      -Math.cos(angle) * reach,
      Math.sin(angle) * rise - 0.06,
      depth + Math.sin(t * Math.PI * 2 + twist) * 0.13
    );
  };
  for (let ring = 0; ring < rings; ring += 1) {
    const t = ring / (rings - 1);
    const centre = point(t);
    const axis = point(Math.min(1, t + 0.02)).sub(point(Math.max(0, t - 0.02))).normalize();
    const side = new Vector3(0, 0, 1).cross(axis).normalize();
    const other = new Vector3().crossVectors(axis, side);
    const thick = radius * (0.72 + 0.4 * Math.sin(Math.PI * t)) * (1 + 0.1 * Math.sin(t * 21));
    for (let i = 0; i <= sides; i += 1) {
      const theta = (i / sides) * Math.PI * 2 + t * 2.4;
      const normal = side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(other, Math.sin(theta));
      const groove = 1 + 0.12 * Math.sin(theta * 3);
      builder.vertex({
        position: centre.clone().addScaledVector(normal, thick * groove),
        normal,
        colour: dark.clone().lerp(body, 0.35 + 0.4 * Math.sin(Math.PI * t)),
        mark: [(i / sides) * 1.4, t * 3],
        along: 0.15
      });
    }
  }
  builder.grid(first, rings, sides + 1, true);
};

type HazardKind = 'thorns' | 'snag' | 'crown';

const geometryOf: Record<HazardKind, (tones: Tones) => ReturnType<GeometryBuilder['build']>> = {
  /** Hangs from a stalk, so it belongs somewhere; its lowest tip is at 2.2. */
  crown: (tones) => {
    const random = createRandom(63);
    const builder = new GeometryBuilder();
    const spike = (lean: number, depth: number, length: number, radius: number) =>
      addThorn(
        builder,
        {
          base: new Vector3(Math.sin(lean) * 0.2, 3.05 + Math.cos(lean) * 0.2, depth * 0.2),
          lean: new Vector3(Math.sin(lean), Math.cos(lean), depth),
          length,
          radius,
          bend: new Vector3()
        },
        random,
        tones
      );
    spike(0, 0, 3.2, 0.17);
    for (let i = 0; i < 9; i += 1) spike(1.1 + i * 0.51, (i % 3) * 0.4 - 0.4, 0.62, 0.17);
    return builder.build();
  },
  thorns: (tones) => {
    const random = createRandom(91);
    const builder = new GeometryBuilder();
    // [along the path, across it, length, thickness, lean]
    const plan: Array<[number, number, number, number, number]> = [
      [0.02, 0, 1.08, 0.2, 0.05],
      [-0.27, 0.1, 0.78, 0.16, -0.34],
      [0.3, 0.06, 0.82, 0.165, 0.36],
      [-0.1, -0.3, 0.72, 0.14, -0.14],
      [0.14, 0.33, 0.56, 0.13, 0.2],
      [-0.42, -0.14, 0.44, 0.11, -0.62]
    ];
    for (const [x, z, length, radius, lean] of plan) {
      addThorn(
        builder,
        {
          base: new Vector3(x, -0.08, z),
          lean: new Vector3(Math.sin(lean), Math.cos(lean), z * 0.5),
          length,
          radius,
          bend: new Vector3(between(random, -0.12, 0.12) - lean * 0.12, 0, between(random, -0.06, 0.06))
        },
        random,
        tones
      );
    }
    return builder.build();
  },
  snag: (tones) => {
    const random = createRandom(17);
    const builder = new GeometryBuilder();
    addLoop(builder, 0.62, 0.5, 0.125, 0.1, 0.4, tones);
    addLoop(builder, 0.5, 0.36, 0.105, -0.16, 2.6, tones);
    const plan: Array<[number, number, number, number, number]> = [
      [-0.36, 0.34, 0.5, 0.11, -0.5],
      [-0.08, 0.47, 0.7, 0.125, -0.08],
      [0.24, 0.42, 0.58, 0.115, 0.34],
      [0.5, 0.2, 0.46, 0.105, 0.85],
      [-0.56, 0.12, 0.42, 0.1, -0.95]
    ];
    for (const [x, y, length, radius, lean] of plan) {
      addThorn(
        builder,
        {
          base: new Vector3(x, y - 0.05, mix(0.02, 0.12, random())),
          lean: new Vector3(Math.sin(lean), Math.cos(lean), between(random, -0.16, 0.2)),
          length,
          radius,
          bend: new Vector3(-lean * 0.1, 0, 0)
        },
        random,
        tones
      );
    }
    return builder.build();
  }
};

/** A ragged hole in the panel with a warm rim, drawn flat on the ground. */
const holeGeometry = (reach: number, colour: Color) => {
  const random = createRandom(5);
  const builder = new GeometryBuilder();
  const up = new Vector3(0, 1, 0);
  const add = (x: number, z: number, along: number) =>
    // Follows the planet's curve.
    builder.vertex({
      position: new Vector3(x, 0.05 - (x * x + z * z) / 20, z),
      normal: up,
      colour,
      mark: [x, z],
      along
    });
  const centre = add(0, 0, 0);
  const points = 26;
  const rings = [0.62, 1].map((share) =>
    Array.from({ length: points }, (_, i) => {
      const theta = (i / points) * Math.PI * 2;
      const ragged = share * (i % 2 ? between(random, 0.94, 1.12) : between(random, 0.76, 0.9));
      return add(Math.cos(theta) * reach * ragged, Math.sin(theta) * reach * 0.62 * ragged, share);
    })
  );
  for (let i = 0; i < points; i += 1) {
    const j = (i + 1) % points;
    builder.triangle(centre, rings[0][j], rings[0][i]);
    builder.triangle(rings[0][i], rings[0][j], rings[1][i]);
    builder.triangle(rings[0][j], rings[1][j], rings[1][i]);
  }
  return builder.build();
};

/** A drawn block: a rough box with ink edges, for what is still a placeholder. */
const blockGeometry = (width: number, height: number, depth: number, colour: Color) => {
  const random = createRandom(31);
  const builder = new GeometryBuilder();
  const corner = (x: number, y: number, z: number) =>
    new Vector3((x * width) / 2 + between(random, -0.03, 0.03), y * height, (z * depth) / 2 + between(random, -0.03, 0.03));
  const faces: Array<[Vector3, Vector3, Vector3]> = [
    [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
    [new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
    [new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)],
    [new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
    [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)],
    [new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(1, 0, 0)]
  ];
  for (const [normal, a, b] of faces) {
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => {
      const at = normal.clone().addScaledVector(a, s).addScaledVector(b, t);
      return builder.vertex({
        position: corner(at.x, (at.y + 1) / 2, at.z),
        normal,
        hull: at.clone().normalize(),
        colour,
        mark: [s * width + at.y, t * height + at.z],
        along: 0.1
      });
    });
    builder.triangle(ids[0], ids[1], ids[2]);
    builder.triangle(ids[0], ids[2], ids[3]);
  }
  return builder.build();
};

const kindOf = (hazard: CourseHazard): HazardKind =>
  hazard.form === 'high' ? 'crown' : hazard.variant === 1 ? 'snag' : 'thorns';

export interface HazardSkin {
  /** Dark foot, body and tip. */
  dark: string;
  body: string;
  tip: string;
  ledge: string;
}

/**
 * Two low shapes, one thing overhead and a ledge, tinted per world. Every
 * chapter uses this until its own builder replaces it.
 */
export const createPlaceholderHazards = ({ uniforms, disposer }: Kit, world: World, skin: HazardSkin): HazardField => {
  const DARK = new Color(skin.dark);
  const BODY = new Color(skin.body);
  const TIP = new Color(skin.tip);
  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-hazard-ink',
      side: BackSide,
      uniforms: { uInk: { value: new Color('#170f1e') } },
      vertexShader: /* glsl */ `
        attribute vec3 aHull;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          float away = distance(cameraPosition, world.xyz);
          world.xyz += normalize(mat3(modelMatrix) * aHull) * (0.022 + away * 0.0014);
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  const createBody = (eased: { value: number }) =>
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-hazard',
        vertexColors: true,
        uniforms: {
          ...uniforms,
          uEased: eased,
          uTip: { value: TIP },
          uCore: { value: new Color(planetPalette.core) }
        },
        vertexShader: /* glsl */ `
          attribute vec2 aMark; attribute float aAlong;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz; vColour = color; vMark = aMark; vAlong = aAlong;
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          uniform sampler2D uDetail; uniform float uEased; uniform vec3 uTip; uniform vec3 uCore;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vAlong;
          void main() {
            vec3 n = normalize(vNormalW);
            vec3 view = normalize(cameraPosition - vWorld);
            vec3 marks = texture2D(uDetail, vMark * 0.8).rgb;
            float heat = smoothstep(0.30, 0.95, vAlong + (marks.x - 0.3) * 0.22);
            vec3 tip = mix(uTip, uCore * vec3(0.62, 0.95, 0.60), uEased);
            vec3 albedo = mix(vColour, tip, heat) * (1.0 - marks.x * 0.28);
            vec3 colour = pencilLight(albedo, n, view, marks);
            // Its own rim, so the dark shape never sinks into a dark sky.
            colour += mix(vec3(0.52, 0.20, 0.34), uCore * 0.4, uEased) * pow(1.0 - clamp(dot(n, view), 0.0, 1.0), 2.4) * 0.8;
            // A thin cold edge cuts the silhouette out of ground and sky.
            colour += vec3(0.62, 0.78, 1.0) * smoothstep(0.42, 0.14, clamp(dot(n, view), 0.0, 1.0)) * (0.34 + marks.x * 0.3) * (1.0 - uEased);
            colour += tip * heat * (0.38 + 0.30 * uPulse);
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    );
  const createHole = (eased: { value: number }) =>
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-hazard-hole',
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
        uniforms: { uEased: eased, uPulse: uniforms.uPulse, uCore: { value: new Color(planetPalette.core) } },
        vertexShader: `
          attribute float aAlong; varying float vAlong;
          void main() { vAlong = aAlong; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uEased; uniform float uPulse; uniform vec3 uCore; varying float vAlong;
          void main() {
            vec3 dark = vec3(0.022, 0.012, 0.03);
            vec3 ember = mix(vec3(0.95, 0.24, 0.12), uCore * 0.8, uEased) * (0.55 + 0.35 * uPulse);
            float rim = smoothstep(0.45, 0.86, vAlong) * smoothstep(1.0, 0.90, vAlong);
            gl_FragColor = vec4(mix(dark, ember, rim * 0.75), smoothstep(1.0, 0.95, vAlong) * 0.94);
          }`
      })
    );

  interface Piece {
    node: Group;
    id: number;
    eased: { value: number };
  }
  const kinds = {} as Record<HazardKind, Piece[]>;
  for (const kind of KINDS) {
    const shape = disposer.add(geometryOf[kind]({ dark: DARK, body: BODY }));
    const hole = disposer.add(holeGeometry(kind === 'snag' ? 1.02 : 0.86, DARK));
    kinds[kind] = Array.from({ length: POOL }, () => {
      const eased = { value: 0 };
      const node = new Group();
      const ground = new Mesh(hole, createHole(eased));
      ground.renderOrder = 1;
      ground.visible = kind !== 'crown';
      node.add(ground, new Mesh(shape, createBody(eased)), new Mesh(shape, ink));
      for (const child of node.children) child.frustumCulled = false;
      node.visible = false;
      world.ground.add(node);
      return { node, id: 0, eased };
    });
  }

  // Ledges: blocks in a row that lie down for whoever stays on the ground.
  const slab = disposer.add(blockGeometry(1, 0.18, 1.1, new Color(skin.ledge)));
  const slabEase = { value: 0 };
  const slabBody = createBody(slabEase);
  const ledgePool = Array.from({ length: 3 }, () => {
    const slabs = Array.from({ length: LEDGE_BLOCKS }, () => {
      const node = new Group();
      node.add(new Mesh(slab, slabBody), new Mesh(slab, ink));
      for (const child of node.children) child.frustumCulled = false;
      node.visible = false;
      world.ground.add(node);
      return node;
    });
    return { slabs, id: 0, height: 0, up: 1 };
  });
  const placeLedges = ({ ledges, beatAngle }: CourseView, seconds: number, retreat: number) => {
    for (const piece of ledgePool) {
      const ledge = ledges.find((entry) => entry.id === piece.id);
      if (!ledge) {
        if (piece.id && (retreat === 0 || retreat >= 1)) {
          piece.id = 0;
          for (const block of piece.slabs) block.visible = false;
        }
        continue;
      }
      const wanted = ledge.state === 'folded' ? 0 : 1;
      piece.up += (wanted - piece.up) * (1 - Math.exp(-seconds * 11));
      const step = (ledge.to - ledge.from) / LEDGE_BLOCKS;
      piece.slabs.forEach((block, index) => {
        world.placeOnTrack(block, (ledge.from + step * (index + 0.5)) * beatAngle, piece.up * ledge.height - 0.18);
        block.scale.x = step * beatAngle * (PLANET_RADIUS + 1) * 0.94;
      });
    }
    for (const ledge of ledges) {
      if (ledgePool.some((piece) => piece.id === ledge.id)) continue;
      const free = ledgePool.find((piece) => piece.id === 0);
      if (!free) break;
      free.id = ledge.id;
      free.up = 1;
      for (const block of free.slabs) block.visible = true;
    }
  };

  return {
    update(course, seconds, retreat) {
      const { hazards, beatAngle } = course;
      placeLedges(course, seconds, retreat);
      for (const kind of KINDS) {
        const pool = kinds[kind];
        for (const piece of pool) {
          const hazard = hazards.find((entry) => entry.id === piece.id);
          if (hazard) {
            const wanted = hazard.state === 'cleared' ? 1 : 0;
            piece.eased.value += (wanted - piece.eased.value) * (1 - Math.exp(-seconds * 7));
            // A touched one crumples: the hero has pushed through.
            if (hazard.state === 'touched') {
              if (kind !== 'crown') piece.node.scale.y += (0.22 - piece.node.scale.y) * (1 - Math.exp(-seconds * 9));
            }
          } else if (piece.id) {
            // The finale sends them home: down through the crack.
            const size = Math.max(0, 1 - retreat);
            piece.node.scale.set(0.6 + 0.4 * size, Math.max(0.001, size * DRAWN_HEIGHT), 0.6 + 0.4 * size);
            piece.eased.value += (1 - piece.eased.value) * (1 - Math.exp(-seconds * 7));
            if (retreat === 0 || size === 0) {
              piece.id = 0;
              piece.node.visible = false;
            }
          }
        }
        for (const hazard of hazards) {
          if (kindOf(hazard) !== kind || pool.some((piece) => piece.id === hazard.id)) continue;
          const free = pool.find((piece) => piece.id === 0);
          if (!free) break;
          free.id = hazard.id;
          free.eased.value = 0;
          free.node.visible = true;
          // Drawn taller than what counts as a touch, so it reads early.
          free.node.scale.set(1.06, kind === 'crown' ? 1 : DRAWN_HEIGHT, 1.06);
          world.placeOnTrack(free.node, hazard.beat * beatAngle);
          // No two of them stand the same way round.
          if (hazard.id % 2) free.node.rotateY(kind === 'snag' ? Math.PI : 2.3);
        }
      }
    }
  };
};
