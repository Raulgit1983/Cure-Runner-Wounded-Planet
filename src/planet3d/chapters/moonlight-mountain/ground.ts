import { AdditiveBlending, BackSide, Color, Group, IcosahedronGeometry, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Direction, Kit } from '../../contracts';
import { PLANET_RADIUS } from '../../content/worldConfig';
import { between, createRandom } from '../../core/random';
import { windowed } from '../../render/arcWindow';
import { GeometryBuilder } from '../../render/GeometryBuilder';
import { lightingGlsl, wavesGlsl } from '../../render/inkMaterials';
import { LIGHT_SLOTS } from '../../render/worldUniforms';
import type { MountainLayout } from './layout';
import { frontGlsl, mirrorGlsl, surfaceUniforms, type MountainUniforms } from './mirror';
import { alongGround } from './plates';
import { palette } from './skin';

/** What a vertex of the ground belongs to; travels in `aLight.y`. */
const SLATE = 0;
const MIRROR = 1;
/** Drawn outlines that no light takes away: Mateo's line around each mirror. */
const STAYS_INK = 3;
const LINE = 2;
const CRACK = 3;
/** Nothing rises above the running height inside this band. */
const PATH = 1.75;
const FLOOR = PLANET_RADIUS - 0.34;

const v = (d: Direction) => new Vector3(d[0], d[1], d[2]);

/**
 * Slabs of dark slate with pencil scratches, cracks that carry light, and cut
 * mirrors set into the slabs on the viewer's side. One mesh, one draw.
 */
const createGroundGeometry = ({ plates, mirrorOf, lightOf }: MountainLayout) => {
  const random = createRandom(405);
  const builder = new GeometryBuilder();
  const slates = palette.slate.map((hex) => new Color(hex));
  const edge = new Color(palette.slateEdge);
  const dark = new Color(palette.slateDark);
  const ink = new Color(palette.ink);
  const pane = palette.mirror.map((hex) => new Color(hex));

  plates.forEach(({ centre, outline }, index) => {
    const light = lightOf[index];
    const middle = v(centre);
    const [a, b] = alongGround(centre).map(v);
    const corners = outline.map(v);
    const nearest = Math.min(...corners.map((corner) => Math.abs(corner.z))) * PLANET_RADIUS;
    const across = corners.some((corner) => corner.z > 0) && corners.some((corner) => corner.z < 0);
    const top = PLANET_RADIUS + (across || nearest < PATH ? between(random, -0.03, 0) : between(random, -0.05, 0.13));
    // Flat like a cut stone, each slab tilted its own way.
    const slope = middle.clone().addScaledVector(a, between(random, -0.13, 0.13)).addScaledVector(b, between(random, -0.13, 0.13)).normalize();
    const tone = slates[Math.floor(random() * slates.length)].clone().multiplyScalar(between(random, 0.9, 1.1));

    const at = (direction: Vector3, height: number) => direction.clone().setLength(height);
    const mark = (p: Vector3) => [p.dot(a), p.dot(b)] as const;
    const put = (position: Vector3, normal: Vector3, colour: Color, kind: number, along = 0) =>
      builder.vertex({ position, normal, colour, mark: mark(position), light: [light, kind], along });
    const towards = (corner: Vector3, share: number) => middle.clone().lerp(corner, share);
    const normalAt = (corner: Vector3) => slope.clone().lerp(corner, 0.4).normalize();

    const rim = tone.clone().lerp(edge, 0.55);
    const count = corners.length;
    const band = (low: number[], high: number[]) => {
      for (let i = 0; i < count; i += 1) {
        const j = (i + 1) % count;
        builder.triangle(low[i], high[i], high[j]);
        builder.triangle(low[i], high[j], low[j]);
      }
    };
    // Pencil scratches: thin lines that wander from one side to another.
    const scratch = (from: Vector3, to: Vector3, width: number) => {
      const steps = 3;
      const line = Array.from({ length: steps + 1 }, (_, i) => {
        const p = from.clone().lerp(to, i / steps);
        if (i > 0 && i < steps) p.addScaledVector(a, between(random, -0.012, 0.012)).addScaledVector(b, between(random, -0.012, 0.012));
        return p.normalize();
      });
      const side = to.clone().sub(from).cross(middle).normalize();
      const pairs = line.map((p, i) => {
        const half = (width * (1 - 0.75 * Math.abs((i / steps) * 2 - 1)) + 0.003) / PLANET_RADIUS;
        return [half, -half].map((shift) => put(at(p.clone().addScaledVector(side, shift), top + 0.012), normalAt(p), ink, LINE, i / steps));
      });
      for (let i = 0; i < steps; i += 1) {
        builder.triangle(pairs[i][0], pairs[i + 1][0], pairs[i][1]);
        builder.triangle(pairs[i][1], pairs[i + 1][0], pairs[i + 1][1]);
      }
    };
    // The top is cut, not smooth: a fan of facets around a point off the middle,
    // each tilted a little its own way. On the path they are almost flat.
    const path = top <= PLANET_RADIUS;
    const heart = middle.clone().addScaledVector(a, between(random, -0.05, 0.05)).addScaledVector(b, between(random, -0.05, 0.05));
    const EDGE = 0.972;
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % count];
      const tilt = path ? 0.07 : 0.17;
      const normal = slope.clone().addScaledVector(a, between(random, -tilt, tilt)).addScaledVector(b, between(random, -tilt, tilt)).normalize();
      const shade = tone.clone().multiplyScalar(between(random, 0.86, 1.14));
      const inCorner = heart.clone().lerp(corner, EDGE);
      const inNext = heart.clone().lerp(next, EDGE);
      // Half way in, so that a long facet follows the curve of the ball.
      const [p, q] = [0.5, 0.5].map((share, k) => heart.clone().lerp(k ? next : corner, share));
      const face = (points: readonly Vector3[]) => {
        const ids = points.map((point) => put(at(point, top), normal, shade, SLATE));
        for (let k = 1; k < ids.length - 1; k += 1) builder.triangle(ids[0], ids[k], ids[k + 1]);
      };
      face([heart, p, q]);
      face([p, inCorner, inNext, q]);
      const lip = [
        put(at(inCorner, top), normal, rim, SLATE), put(at(corner, top - 0.03), normalAt(corner), rim, SLATE),
        put(at(next, top - 0.03), normalAt(next), rim, SLATE), put(at(inNext, top), normal, rim, SLATE)
      ];
      builder.triangle(lip[0], lip[1], lip[2]);
      builder.triangle(lip[0], lip[2], lip[3]);
      // An ink line along some of the cuts, wide where it starts.
      if (random() < 0.7) scratch(inCorner, heart.clone().lerp(corner, between(random, 0.05, 0.5)), between(random, 0.018, 0.03));
    });
    // The side of the slab, down into the crack.
    const wall = (height: number, along: number) =>
      corners.map((corner) => put(at(corner, height), corner.clone().sub(middle).normalize().lerp(corner, 0.35).normalize(), dark, CRACK, along));
    band(wall(top - 0.03, 0), wall(FLOOR, 1));

    const holds = mirrorOf[index] >= 0;
    if (holds) {
      // Splinters of mirror lying in the slate: pointed, never a window.
      const room = Math.min(...corners.map((corner) => corner.distanceTo(middle)));
      const splinter = (x: number, y: number, long: number, wide: number, turn: number) => {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const shape: Array<[number, number]> = [
          [-1, between(random, -0.3, 0.3)], [between(random, -0.55, -0.2), -between(random, 0.7, 1)], [between(random, 0.3, 0.6), -between(random, 0.55, 0.95)],
          [1, between(random, -0.35, 0.35)], [between(random, -0.1, 0.4), between(random, 0.7, 1)]
        ];
        const spot = (s: number, t: number, height: number) =>
          at(middle.clone().addScaledVector(a, x + (s * long * cos - t * wide * sin) * room).addScaledVector(b, y + (s * long * sin + t * wide * cos) * room), height);
        const pad = 0.05 / (room * PLANET_RADIUS);
        const outer = shape.map(([s, t]) => spot(s * (1 + pad / long), t * (1 + (pad * 1.2) / wide), top + 0.034));
        const middleOf = put(spot(0, 0, top + 0.034), normalAt(middle), ink, LINE, STAYS_INK);
        const ids = outer.map((p) => put(p, normalAt(middle), ink, LINE, STAYS_INK));
        ids.forEach((id, i) => builder.triangle(middleOf, id, ids[(i + 1) % ids.length]));
        // Cut in facets around a point off its middle; each shows another bit of sky.
        const point = spot(between(random, -0.25, 0.25), between(random, -0.2, 0.2), top + 0.085);
        const face = shape.map(([s, t]) => spot(s, t, top + 0.045));
        face.forEach((p, i) => {
          const q = face[(i + 1) % face.length];
          const normal = p.clone().sub(point).cross(q.clone().sub(point)).normalize();
          normal.lerp(slope, 0.35).addScaledVector(a, between(random, -0.06, 0.06)).addScaledVector(b, between(random, -0.06, 0.06)).normalize();
          const colour = pane[Math.floor(random() * pane.length)];
          const trio = [point, p, q].map((corner, k) => put(corner, normal, colour, MIRROR, k ? 1 : 0));
          builder.triangle(trio[0], trio[1], trio[2]);
        });
      };
      const turn = random() * Math.PI;
      splinter(0, 0, 0.9, between(random, 0.4, 0.52), turn);
      const aside = turn + Math.PI / 2;
      const reach = room * 0.72 * (random() < 0.5 ? 1 : -1);
      splinter(Math.cos(aside) * reach, Math.sin(aside) * reach, between(random, 0.34, 0.5), 0.15, turn + between(random, -0.5, 0.5));
    }

    const onEdge = (share: number) => {
      const place = random() * count;
      const i = Math.floor(place);
      return towards(corners[i].clone().lerp(corners[(i + 1) % count], place - i), share);
    };
    for (let i = 0; i < 6; i += 1) {
      const from = onEdge(0.96);
      scratch(from, i < 3 ? onEdge(0.96) : from.clone().lerp(middle, between(random, 0.3, 0.9)), between(random, 0.008, 0.016));
    }
  });
  return builder.build();
};

export const createGround = ({ uniforms, disposer }: Kit, own: MountainUniforms, layout: MountainLayout) => {
  const node = new Group();
  const geometry = disposer.add(createGroundGeometry(layout));
  const plates = new Mesh(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-ground',
        vertexColors: true,
        uniforms: surfaceUniforms(uniforms, own),
        vertexShader: /* glsl */ `
          uniform float uLight[${LIGHT_SLOTS}];
          attribute vec2 aLight; attribute vec2 aMark; attribute float aAlong;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
          varying float vLight; flat varying float vKind; varying float vAlong;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz; vLocal = position; vMark = aMark; vColour = color; vAlong = aAlong; vKind = aLight.y;
            vLight = uLight[int(aLight.x + 0.5)];
            vNormalW = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        // `along`, not vAlong: multisampling reads this outside the triangle, and the exponential below then runs away.
        // Only the ink lines keep vAlong: STAYS_INK is 3 on purpose, so that no light ever reaches it.
        // The length of the normal has a floor: around a sharp corner of a slab it is blended from two far apart.
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          ${wavesGlsl}
          ${mirrorGlsl}
          ${frontGlsl}
          uniform sampler2D uDetail; uniform sampler2D uPatina; uniform vec3 uCore;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vMark;
          varying float vLight; flat varying float vKind; varying float vAlong;
          void main() {
            vec3 n = vNormalW / max(length(vNormalW), 0.000001);
            // How far this world has turned into the plate Mateo coloured: violet and blue.
            float plate = smoothstep(0.42, 0.95, uProgress);
            // Light in ice: mint and a cold blue, never yellow.
            vec3 seam = mix(mix(uCore, vec3(0.78, 0.90, 1.0), 0.5), vec3(0.92, 0.92, 1.0), plate * 0.75);
            vec3 view = normalize(cameraPosition - vWorld);
            vec3 r = reflect(-view, n);
            float wave = lightWaves(normalize(vLocal));
            vec2 run = runningLight(vWorld);
            float light = vLight * run.y;
            float along = clamp(vAlong, 0.0, 1.0);
            vec3 colour;
            if (vKind < 0.5) {
              vec3 marks = texture2D(uDetail, vMark * 0.3).rgb;
              vec3 fine = uPlain < 0.5 ? texture2D(uDetail, vMark.yx * 0.62 + 0.31).rgb : marks;
              float blot = texture2D(uPatina, vMark * 0.075).r;
              vec3 albedo = vColour * (1.0 + blot * 0.55) * (1.0 - marks.x * 0.30 - fine.y * 0.14);
              albedo *= 1.18 + 0.55 * light + 0.35 * uProgress;
              albedo *= mix(vec3(1.0), mix(vec3(1.24, 1.02, 1.30), vec3(0.94, 1.08, 1.36), smoothstep(0.35, 0.65, blot)), plate * (0.35 + 0.65 * light));
              colour = pencilLight(albedo, n, view, marks);
              // Polished by the wind: it hints at the moon and at whoever runs on it.
              float moon = acos(clamp(dot(r, uMoonDir), -1.0, 1.0));
              colour += uMoonlight * exp(-moon * moon * 9.0) * (0.05 + 0.03 * uMoonBeat) * (1.0 - marks.x * 0.6);
              if (uPlain < 0.5) {
                vec4 him = heroSeen(vWorld, reflect(-view, normalize(vWorld)));
                colour = mix(colour, him.rgb * 0.62, him.a * 0.34 * (1.0 - marks.x * 0.5));
              }
              colour += uCore * (wave * 0.26 + run.x * 0.22 + light * 0.014 + gloryRing(vWorld) * 0.25) + albedo * gloryPassed(vWorld) * 0.55;
            } else if (vKind < 1.5) {
              vec3 marks = texture2D(uDetail, vMark * 0.42).rgb;
              vec3 seen = mirrored(vWorld, r, 0.27);
              // Asleep: smoked glass, a thin memory of the sky. Awake: a mirror.
              float open = smoothstep(along * 0.55, along * 0.55 + 0.45, light);
              vec3 smoked = vColour * vec3(0.14, 0.17, 0.25) + seen * 0.16;
              vec3 clear = seen * (0.62 + vColour * 0.70) + vColour * (0.20 + 0.06 * uMoonBeat);
              colour = mix(smoked, clear, open) * (1.04 - marks.x * 0.22);
              float bar = vMark.x + vMark.y * 0.6 + vWorld.x * 0.35;
              bar = abs(fract(bar * 0.42) - 0.5);
              colour += (uSkyGlow * 0.5 + 0.3) * (2.0 - smoothstep(0.035, 0.055, bar) - smoothstep(0.004, 0.012, abs(bar - 0.10))) * (0.07 + 0.16 * open) * (1.0 - marks.x * 0.5);
              colour += uCore * (wave * 0.45 + run.x * 0.7);
              colour += uCore * open * exp(-(1.0 - along) * 9.0) * (0.14 + 0.12 * uMoonBeat);
            } else if (vKind < 2.5) {
              // Ink, until light runs through it.
              float open = smoothstep(vAlong * 0.6, vAlong * 0.6 + 0.4, light);
              colour = mix(vColour, seam * (0.40 + 0.20 * uMoonBeat), open * 0.5) + uCore * (wave * 0.5 + run.x * 0.5);
            } else {
              colour = mix(vColour * (0.55 - 0.35 * along), seam * (0.26 + 0.24 * uMoonBeat + 0.22 * along), light * 0.85);
              colour += uCore * (wave * 0.8 + run.x);
            }
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );

  // Seen at the bottom of the cracks: dark, until the mountain wakes.
  const deep = new Mesh(
    disposer.add(new SphereGeometry(FLOOR, 40, 24)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-deep',
        uniforms: { uProgress: uniforms.uProgress, uCore: own.uCore, uMoonBeat: own.uMoonBeat },
        vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uProgress; uniform float uMoonBeat; uniform vec3 uCore;
          void main() { gl_FragColor = vec4(vec3(0.013, 0.018, 0.036) + uCore * uProgress * (0.24 + 0.12 * uMoonBeat), 1.0); }`
      })
    )
  );

  // A breath of cold air around the ball, painted right after the sky.
  const air = new Mesh(
    disposer.add(new IcosahedronGeometry(PLANET_RADIUS * 1.2, 4)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-air',
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uAtmosphere: uniforms.uAtmosphere, uProgress: uniforms.uProgress, uMoonBeat: own.uMoonBeat, uRimDir: uniforms.uRimDir },
        vertexShader: `
          varying vec3 vWorld;
          void main() { vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
        // `at` is divided by a floored length: the ray through the middle of the ball has no side.
        fragmentShader: /* glsl */ `
          uniform vec3 uAtmosphere; uniform vec3 uRimDir; uniform float uProgress; uniform float uMoonBeat;
          varying vec3 vWorld;
          void main() {
            vec3 ray = normalize(vWorld - cameraPosition);
            float closest = length(cross(cameraPosition, ray)) / ${PLANET_RADIUS.toFixed(1)};
            float shell = clamp((1.18 - closest) / 0.18, 0.0, 1.0);
            vec3 at = cameraPosition - ray * dot(cameraPosition, ray);
            at /= max(length(at), 0.000001);
            float side = 0.5 + 0.5 * smoothstep(-0.4, 0.9, dot(at, uRimDir));
            gl_FragColor = vec4(uAtmosphere * pow(max(shell, 0.0), 2.6) * (0.16 + 0.16 * uProgress + 0.03 * uMoonBeat) * side, 1.0);
          }`
      })
    )
  );
  air.renderOrder = -4;

  node.add(plates, deep, air);
  for (const child of node.children) child.frustumCulled = false;
  const arc = windowed(geometry);
  return { node, showArc: (travel: number, whole: boolean) => arc.show(travel, whole) };
};
