import { BackSide, Color, Group, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { ChapterId, Kit } from '../contracts';
import { chapterOrder } from '../chapters/registry';
import { between, createRandom } from '../core/random';
import { bow, mixInk, ToyBuilder } from '../render/toy';

/**
 * The four worlds as beads: small toys with the silhouette of the real thing,
 * seen between one world and the next. Radius 1, and the hero stands on top, so
 * nothing grows there. One that is finished keeps its light.
 */
export interface Bead {
  readonly node: Group;
  /** 0 asleep .. 1 with all its light. */
  lit: number;
}

const up = new Vector3(0, 1, 0);
/** Turns "up" towards a direction on the ball. */
const standing = (direction: Vector3) => {
  const across = Math.abs(direction.y) > 0.98 ? new Vector3(1, 0, 0) : up.clone().cross(direction).normalize();
  return new Matrix4().makeBasis(across, direction, across.clone().cross(direction));
};
const onBall = (direction: Vector3, height: number) => direction.clone().multiplyScalar(height);
/** Taper of a trunk, a pine, a twig. */
const taper = (base: number, tip = 0.01) => (t: number) => [base + (tip - base) * t, base + (tip - base) * t] as const;

/** The film's lens looks from here, and this is its right. */
const LENS = new Vector3(-0.9, 0, 0.44).normalize();
const RIGHT = new Vector3(0.44, 0, 0.9).normalize();
/**
 * A place on the outline of the ball as the lens sees it: what makes each world
 * known when it is thirty pixels wide. `turn` in degrees from the right, up.
 */
const outline = (turn: number, forward = 0) => {
  const angle = (turn * Math.PI) / 180;
  return RIGHT.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle)).addScaledVector(LENS, forward).normalize();
};
/** On the face of the ball: right and up, -1..1. */
const facing = (x: number, y: number) =>
  RIGHT.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(LENS, Math.sqrt(Math.max(0, 1 - x * x - y * y)));

/** The wounded planet: panels of green light between ribs, and its roots. */
const wounded = (toy: ToyBuilder) => {
  toy.glow = 0.3;
  toy.block({ a: 1, b: 1, c: 1, n: 2 }, 10, (p) => mixInk('#5fae84', '#8fdcae', 0.5 + p.y * 0.5));
  toy.glow = 0;
  const hubs = [facing(-0.05, 0.02), facing(-0.72, 0.42), facing(0.62, 0.5), facing(0.78, -0.35), facing(0.12, -0.8), facing(-0.72, -0.48), facing(-0.02, 0.8)];
  const ribs = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 6], [6, 2], [2, 3], [3, 4], [4, 5], [5, 1]];
  for (const [i, j] of ribs) {
    const path = Array.from({ length: 6 }, (_, k) => onBall(hubs[i].clone().lerp(hubs[j], k / 5).normalize(), 0.985));
    toy.loft({ path, profile: () => [0.055, 0.045], sides: 5, paint: '#a59b92', depth: hubs[i].clone().add(hubs[j]).normalize() });
  }
  hubs.forEach((hub, i) => {
    const wide = i === 0 ? 1.25 : 1;
    toy.block({ a: 0.2 * wide, b: 0.07, c: 0.2 * wide, n: 2.6 }, 4, '#b3a99f', onBall(hub, 0.99), standing(hub));
    toy.glow = 1;
    toy.block({ a: 0.13 * wide, b: 0.05, c: 0.13 * wide, n: 2 }, 4, '#8ff5b4', onBall(hub, 1.05), standing(hub));
    toy.glow = 0;
  });
  // Roots that branch, as on the cover: from the sides and below.
  for (const [turn, bend, size] of [[12, 24, 1], [168, -26, 1], [208, 30, 1.1], [-38, -26, 0.95], [248, -18, 0.8]] as const) {
    const start = onBall(outline(turn), 0.9);
    const elbow = onBall(outline(turn), 1.3 + 0.12 * size);
    const tip = onBall(outline(turn + bend), 1.5 + 0.32 * size);
    const bark = (t: number) => mixInk('#5b463c', '#94786a', t);
    toy.loft({ path: bow(start, elbow, tip, 7), profile: taper(0.12 * size, 0.012), sides: 6, paint: bark, depth: LENS });
    const fork = bow(start, elbow, tip, 7)[4];
    toy.loft({ path: bow(fork, fork.clone().lerp(elbow, 0.2).multiplyScalar(1.12), onBall(outline(turn - bend * 0.6), 1.62), 5), profile: taper(0.055 * size, 0.008), sides: 5, paint: bark, depth: LENS });
  }
};

/** Moonlight Mountain: cut stone, crystals on one side, the double peak. */
const mountain = (toy: ToyBuilder) => {
  // A ball of flat faces, no two alike in tone, like the stone of the real one.
  const rings = [-1, -0.86, -0.5, -0.05, 0.42, 0.8, 1];
  toy.loft({
    path: rings.map((y) => new Vector3(0, y, 0)),
    profile: (t) => {
      const reach = Math.sqrt(Math.max(0, 1 - rings[Math.round(t * 6)] ** 2)) * 1.03;
      return [reach, reach];
    },
    sides: 9,
    cut: true,
    paint: (t, theta) => mixInk('#36406a', '#8791c4', 0.2 + t * 0.35 + 0.45 * Math.abs(Math.sin(theta * 3.7 + t * 23))),
    depth: LENS
  });
  // Behind the hero as he stands: away from the lens, higher than him.
  const behind = (x: number, y: number, depth: number) => RIGHT.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(LENS, -depth);
  const peak = (at: Vector3, tip: Vector3, wide: number) =>
    toy.loft({ path: [at, at.clone().lerp(tip, 0.45), tip], profile: taper(wide), sides: 5, cut: true, paint: (t, theta) => mixInk('#262d58', '#6470ac', t * 0.7 + 0.25 * Math.sin(theta * 2)), depth: LENS });
  peak(behind(0.5, 0.3, 0.6), behind(0.55, 2.05, 0.7), 0.62);
  peak(behind(-0.42, 0.3, 0.65), behind(-0.5, 1.62, 0.7), 0.52);
  const random = createRandom(41);
  for (const turn of [150, 163, 176, 189, 203, 217, 232, 5, -14, -36]) {
    const size = turn > 100 ? between(random, 0.95, 1.5) : between(random, 0.6, 0.9);
    const lean = outline(turn + between(random, -16, 16), between(random, -0.2, 0.35));
    const root = onBall(outline(turn, between(random, 0, 0.3)), 0.9);
    const tip = root.clone().addScaledVector(lean, 0.42 * size);
    toy.glow = 0.7;
    toy.loft({ path: [root, root.clone().lerp(tip, 0.72), tip], profile: (t) => (t < 0.9 ? [0.085 * size, 0.085 * size] : [0, 0]), sides: 5, cut: true, paint: (t) => mixInk('#8f9bd0', '#dcf2ee', t), depth: LENS });
    toy.glow = 0;
  }
};

/** The Black Forest: round crowns, a pale road, little low trees with some light under them. */
const forest = (toy: ToyBuilder) => {
  toy.block({ a: 1, b: 1, c: 1, n: 2 }, 12, (p) => (Math.abs(p.dot(RIGHT) + 0.28) < 0.12 ? new Color('#86aa98') : mixInk('#1d3f42', '#3a6f64', 0.5 + p.y * 0.5)));
  const random = createRandom(7);
  for (const turn of [152, 172, 193, 214, 236, 262, 290, 312, 334, 353, 14]) {
    const at = outline(turn, between(random, -0.05, 0.25));
    const size = between(random, 0.85, 1.25);
    const reach = 1.12 + 0.14 * size;
    toy.loft({ path: [onBall(at, 0.93), onBall(at, reach)], profile: taper(0.075, 0.055), sides: 5, paint: '#6a4a3a', depth: LENS });
    toy.block({ a: 0.25 * size, b: 0.15 * size, c: 0.25 * size, n: 2.3 }, 4, (p) => mixInk('#1f5a55', '#46988a', 0.5 + p.y * 3), onBall(at, reach + 0.05), standing(at));
  }
  toy.glow = 0.35;
  for (const [x, y, size] of [[0.35, 0.3, 1.2], [0.6, -0.1, 0.9], [0.18, -0.3, 1], [0.5, -0.55, 1.15], [-0.62, 0.15, 0.9], [-0.6, -0.4, 1.1], [0.02, 0.62, 0.8]] as const) {
    const at = facing(x, y);
    toy.block({ a: 0.1 * size, b: 0.06 * size, c: 0.07 * size, n: 2 }, 3, '#3f8a7c', onBall(at, 1.03), standing(at));
  }
  toy.glow = 0;
};

/** The far shore: grey still water, the paler tongue of earth at its top, and the round trees at the left. */
const shore = (toy: ToyBuilder) => {
  const edge = (x: number) => 0.72 + 0.75 * x + 0.06 * Math.sin(x * 9);
  toy.block({ a: 1, b: 1, c: 1, n: 2 }, 14, (p) => (p.y > edge(p.dot(RIGHT)) ? new Color('#7fb4bd') : mixInk('#3c5660', '#587984', 0.5 + p.y * 0.5)));
  // The ink line where the land ends.
  const bank = Array.from({ length: 12 }, (_, k) => -0.88 + k * 0.105).map((x) => onBall(facing(x, edge(x)), 0.998));
  toy.loft({ path: bank, profile: () => [0.022, 0.016], sides: 4, paint: '#14242e', depth: LENS });
  for (const [turn, tall, lean] of [[158, 0.34, 4], [193, 0.22, -4]] as const) {
    const top = onBall(outline(turn + lean), 1 + tall);
    toy.loft({ path: bow(onBall(outline(turn), 0.92), onBall(outline(turn), 1 + tall * 0.5), top, 6), profile: taper(0.07, 0.045), sides: 6, paint: '#4d454d', depth: LENS });
    for (const [across, out, size] of [[-0.6, 0, 0.62], [0.6, 0, 0.58], [0, 0.42, 0.75]] as const) {
      const at = onBall(outline(turn + lean + across * 13), 1 + tall + out * tall);
      toy.block({ a: tall * size, b: tall * size * 0.72, c: tall * size, n: 2.3 }, 4, (p) => mixInk('#1c4a50', '#3f8078', 0.5 + (p.y / tall) * 0.8), at, standing(outline(turn + lean)));
    }
  }
  // Grass, small and dark, on the land and along its edge.
  for (const [x, y] of [[-0.62, 0.52], [-0.5, 0.2], [-0.28, 0.36], [-0.3, 0.8], [0.02, 0.58], [0.3, 0.7], [-0.12, 0.12], [0.52, 0.46]] as const) {
    const foot = facing(x, y);
    for (const side of [-1, 0, 1]) {
      const tip = onBall(foot, 1.05).addScaledVector(up, 0.1).addScaledVector(RIGHT, side * 0.05);
      toy.loft({ path: [onBall(foot, 0.98), tip], profile: taper(0.024, 0.003), sides: 4, paint: '#1d4048', depth: LENS });
    }
  }
};

const build: Readonly<Record<ChapterId, (toy: ToyBuilder) => void>> = {
  'wounded-planet': wounded,
  'moonlight-mountain': mountain,
  'black-forest': forest,
  chomper: shore
};

// The pointed tips of the toys have triangles without a surface, and so without a
// normal: no length divides without a floor.
export const createBeads = ({ uniforms, disposer }: Kit): Bead[] =>
  chapterOrder.map((id) => {
    const toy = new ToyBuilder();
    build[id](toy);
    const { body, hull } = toy.build();
    disposer.add(body);
    disposer.add(hull);
    const lit = { value: 0 };
    const node = new Group();
    const drawn = new Mesh(
      body,
      disposer.add(
        new ShaderMaterial({
          name: 'planet3d-bead',
          vertexColors: true,
          uniforms: { uDetail: uniforms.uDetail, uPulse: uniforms.uPulse, uLit: lit },
          vertexShader: /* glsl */ `
            attribute float aGlow; attribute vec2 aMark;
            varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow;
            void main() {
              vec4 world = modelMatrix * vec4(position, 1.0);
              vec3 turned = mat3(modelMatrix) * normal;
              vWorld = world.xyz; vNormalW = turned / max(length(turned), 0.000001);
              vColour = color; vMark = aMark; vGlow = aGlow;
              gl_Position = projectionMatrix * viewMatrix * world;
            }`,
          fragmentShader: /* glsl */ `
            uniform sampler2D uDetail; uniform float uPulse; uniform float uLit;
            varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow;
            void main() {
              vec3 marks = texture2D(uDetail, vMark * 0.7).rgb;
              vec3 n = vNormalW / max(length(vNormalW), 0.000001);
              float side = dot(n, normalize(vec3(-0.75, 0.62, -0.1))) + (marks.x - 0.35) * 0.3;
              float band = smoothstep(-0.25, 0.2, side) * 0.6 + smoothstep(0.35, 0.75, side) * 0.4;
              vec3 colour = vColour * (1.06 - marks.x * 0.32);
              // Asleep it is still there: moonlight on one side, ink on the other.
              vec3 asleep = colour * mix(vec3(0.12, 0.18, 0.24), vec3(0.42, 0.60, 0.65), band);
              vec3 awake = colour * mix(vec3(0.48, 0.46, 0.60), vec3(1.10, 1.06, 0.98), band);
              vec3 lit = mix(asleep, awake, uLit) * (1.0 - (1.0 - band) * marks.y * 0.4);
              float edge = pow(clamp(1.0 - dot(n, normalize(cameraPosition - vWorld)), 0.0, 1.0), 2.4);
              lit += edge * mix(vec3(0.16, 0.20, 0.34), vec3(0.46, 0.38, 0.28), uLit);
              lit += vColour * vGlow * (0.10 + uLit * (0.62 + 0.22 * uPulse));
              gl_FragColor = vec4(lit, 1.0);
            }`
        })
      )
    );
    const line = new Mesh(
      hull,
      disposer.add(
        new ShaderMaterial({
          name: 'planet3d-bead-ink',
          side: BackSide,
          vertexShader: /* glsl */ `
            attribute vec3 aHull;
            void main() {
              vec4 world = modelMatrix * vec4(position, 1.0);
              float away = distance(cameraPosition, world.xyz);
              vec3 hull = mat3(modelMatrix) * aHull;
              world.xyz += hull / max(length(hull), 0.000001) * min(0.006 + away * 0.0016, 0.05 * length(modelMatrix[0].xyz));
              gl_Position = projectionMatrix * viewMatrix * world;
            }`,
          fragmentShader: `void main() { gl_FragColor = vec4(0.010, 0.006, 0.012, 1.0); }`
        })
      )
    );
    node.add(line, drawn);
    return {
      node,
      get lit() {
        return lit.value;
      },
      set lit(value) {
        lit.value = value;
      }
    };
  });
