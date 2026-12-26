import { AdditiveBlending, BackSide, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { FoundObject, Kit } from '../../../contracts';
import { smoothstep } from '../../../core/random';
import { GeometryBuilder } from '../../../render/GeometryBuilder';
import type { MountainUniforms } from '../mirror';

/**
 * The fragment of the mountain, the same one the 2D game gives (rewardArt): six
 * uneven sides, four faces that meet off its middle, and a crescent of
 * moonlight inside. Here the faces have depth and turn a little.
 */
type Spot = readonly [number, number];
/** Measured on the 2D drawing, in its own pixels with y down. */
const OUTLINE: readonly Spot[] = [[0, -40], [28, -8], [18, 24], [0, 42], [-22, 17], [-27, -9]];
const INNER: readonly Spot[] = [[0, -37], [25, -8], [17, 23], [0, 38], [-20, 16], [-24, -9]];
const HEART: Spot = [2, 8];
const FACES: ReadonlyArray<{ corners: readonly Spot[]; colour: string }> = [
  { corners: [INNER[0], HEART, INNER[5]], colour: '#afd4de' },
  { corners: [INNER[0], INNER[1], HEART], colour: '#608ea7' },
  { corners: [INNER[5], HEART, INNER[3], INNER[4]], colour: '#80b9c5' },
  { corners: [INNER[1], INNER[2], INNER[3], HEART], colour: '#426886' }
];
const PIXEL = 0.0146;
const DEEP = 0.17;
const MOON = { x: 1, y: -3, r: 10 };
const BITE = { x: 5, y: -6, r: 9 };

const SOLID = 0;
const FACE = 1;
const LIGHT = 2;

const createShape = () => {
  const builder = new GeometryBuilder();
  const at = ([x, y]: Spot, z: number) => new Vector3(x * PIXEL, -(y - 1) * PIXEL, z);
  const add = (points: Vector3[], hex: string, kind: number) => {
    const colour = new Color(hex);
    const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    const ids = points.map((p) => builder.vertex({ position: p, normal, colour, mark: [p.x, p.y], light: [0, kind], hull: new Vector3(p.x * 1.4, p.y, p.z * 1.6).normalize() }));
    for (let i = 1; i < ids.length - 1; i += 1) builder.triangle(ids[0], ids[i], ids[i + 1]);
  };
  const raised = (spot: Spot) => (spot === HEART ? DEEP : 0.05);
  for (const side of [1, -1]) {
    const turned = (points: Vector3[]) => (side > 0 ? points : [...points].reverse());
    // Its faces, wound to look out on both sides.
    for (const { corners, colour } of FACES) {
      const flat = corners.map((spot) => at(spot, raised(spot) * side));
      const [a, b, c] = flat;
      const looks = b.clone().sub(a).cross(c.clone().sub(a)).z * side;
      add(looks > 0 ? flat : flat.reverse(), colour, FACE);
    }
    // The frame: dark, then a pale edge.
    OUTLINE.forEach((spot, i) => {
      const j = (i + 1) % OUTLINE.length;
      const middle = (k: number): Spot => [(OUTLINE[k][0] * 0.55 + INNER[k][0] * 0.45), (OUTLINE[k][1] * 0.55 + INNER[k][1] * 0.45)];
      add(turned([at(OUTLINE[j], 0), at(spot, 0), at(middle(i), 0.045 * side), at(middle(j), 0.045 * side)]), '#b5dfec', SOLID);
      add(turned([at(middle(j), 0.045 * side), at(middle(i), 0.045 * side), at(INNER[i], 0.05 * side), at(INNER[j], 0.05 * side)]), '#1c334b', SOLID);
    });
    // The crescent: between the edge of the moon and the edge of its bite.
    const z = (DEEP + 0.03) * side;
    const steps = 18;
    const gap = Math.hypot(BITE.x - MOON.x, BITE.y - MOON.y);
    const towards = Math.atan2(BITE.y - MOON.y, BITE.x - MOON.x);
    const half = Math.acos((gap * gap + MOON.r ** 2 - BITE.r ** 2) / (2 * gap * MOON.r));
    const inner = Math.acos((gap * gap + BITE.r ** 2 - MOON.r ** 2) / (2 * gap * BITE.r));
    const arc = (t: number) => {
      const outer = towards + half + (Math.PI * 2 - 2 * half) * t;
      // Angle on the bite that ends on the same two points.
      const cut = towards + Math.PI - inner + 2 * inner * t;
      return [
        [MOON.x + Math.cos(outer) * MOON.r, MOON.y + Math.sin(outer) * MOON.r],
        [BITE.x + Math.cos(cut) * BITE.r, BITE.y + Math.sin(cut) * BITE.r]
      ] as [Spot, Spot];
    };
    for (let i = 0; i < steps; i += 1) {
      const [a, b] = arc(i / steps);
      const [c, d] = arc((i + 1) / steps);
      const quad = [at(a, z), at(c, z), at(d, z), at(b, z)];
      for (const trio of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) {
        const looks = trio[1].clone().sub(trio[0]).cross(trio[2].clone().sub(trio[0])).z * side;
        add(looks > 0 ? trio : trio.reverse(), '#ffecc0', LIGHT);
      }
    }
  }
  return builder.build();
};

export const createMountainFound = ({ uniforms, disposer }: Kit, own: MountainUniforms): FoundObject => {
  const node = new Group();
  const uGlow = { value: 0 };
  const uTurn = { value: 0 };
  const uShown = { value: 0 };
  const geometry = disposer.add(createShape());
  const body = new Mesh(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-fragment',
        vertexColors: true,
        uniforms: { uGlow, uTurn, uDetail: uniforms.uDetail },
        // Lengths have a floor: at the two ends of the crescent there are triangles without a normal.
        vertexShader: /* glsl */ `
          attribute vec2 aLight; varying vec3 vColour; varying vec3 vNormalV; varying vec2 vAt; flat varying float vKind;
          void main() {
            vColour = color; vAt = position.xy; vKind = aLight.y;
            vNormalV = normalMatrix * normal;
            vNormalV /= max(length(vNormalV), 0.000001);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uGlow; uniform float uTurn; uniform sampler2D uDetail;
          varying vec3 vColour; varying vec3 vNormalV; varying vec2 vAt; flat varying float vKind;
          void main() {
            vec3 n = vNormalV / max(length(vNormalV), 0.000001);
            float marks = texture2D(uDetail, vAt * 1.3).r;
            vec3 colour = vColour * (1.0 - marks * 0.14);
            if (vKind > 1.5) {
              colour = vColour * (1.12 + 0.55 * uGlow);
            } else {
              float light = 0.90 + 0.55 * dot(n, normalize(vec3(-0.45, 0.65, 0.35)));
              colour *= light + 0.12 * uGlow;
              if (vKind > 0.5) {
                // A stroke of mirror that crosses it as it turns.
                float at = vAt.x + vAt.y * 0.55 - uTurn * 1.5;
                float bar = 2.0 - smoothstep(0.055, 0.075, abs(at + 0.08)) - smoothstep(0.012, 0.022, abs(at - 0.055));
                colour += vec3(0.95, 0.97, 0.88) * bar * 0.26;
                // The crescent lights the faces around it.
                colour += vec3(1.0, 0.88, 0.62) * exp(-length(vAt - vec2(0.01, 0.045)) * 9.0) * (0.22 + 0.30 * uGlow);
              }
            }
            gl_FragColor = vec4(colour, 1.0);
          }`
      })
    )
  );
  const ink = new Mesh(
    geometry,
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-fragment-ink',
        side: BackSide,
        vertexShader: `attribute vec3 aHull; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aHull * 0.036, 1.0); }`,
        fragmentShader: `void main() { gl_FragColor = vec4(0.043, 0.078, 0.110, 1.0); }`
      })
    )
  );
  const halo = new Mesh(
    disposer.add(new PlaneGeometry(4.2, 4.2)),
    disposer.add(
      new ShaderMaterial({
        name: 'mountain-fragment-halo',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uGlow, uShown, uMoonlight: own.uMoonlight, uSkyGlow: uniforms.uSkyGlow },
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uGlow; uniform float uShown; uniform vec3 uMoonlight; uniform vec3 uSkyGlow; varying vec2 vAt;
          void main() {
            float r = length(vAt);
            float soft = exp(-r * r * 2.0) * (0.36 + 0.30 * uGlow) * (1.0 - smoothstep(1.2, 2.1, r));
            // Two thin arcs, as around the moon.
            float side = smoothstep(0.35, 0.75, abs(vAt.x) / max(r, 0.001));
            float arcs = (1.0 - smoothstep(0.006, 0.022, abs(r - 0.92 - 0.10 * uGlow))) * side * 0.5;
            gl_FragColor = vec4((mix(uSkyGlow, uMoonlight, 0.6) * soft + uMoonlight * arcs) * uShown, 1.0);
          }`
      })
    )
  );
  halo.position.z = -0.35;
  halo.renderOrder = 3;
  node.add(halo, ink, body);
  for (const child of node.children) child.frustumCulled = false;
  node.visible = false;

  let shown = 0;
  return {
    node,
    get shown() {
      return shown;
    },
    set shown(value) {
      shown = value;
      uShown.value = smoothstep(0, 1, value);
    },
    get glow() {
      return uGlow.value;
    },
    set glow(value) {
      uGlow.value = value;
    },
    update(time, _seconds, camera, calm) {
      node.visible = shown > 0.01;
      node.quaternion.copy(camera.quaternion);
      const turn = calm ? 0.12 : Math.sin(time * 1.1) * 0.34;
      uTurn.value = turn;
      body.rotation.y = ink.rotation.y = turn;
    }
  };
};
