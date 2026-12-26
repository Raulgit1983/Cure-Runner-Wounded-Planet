import { BackSide, Color, FrontSide, Group, Matrix4, Mesh, ShaderMaterial, Vector2, Vector4, type Object3D } from 'three';
import type { Kit } from '../../contracts';
import { lightingGlsl } from '../inkMaterials';
import { TOY_INK, type ToyBuilder } from './ToyBuilder';

/** Pivots one toy may have. */
export const BONES = 16;

/**
 * One toy, two draws, however many parts move. Vertices name their pivot; the
 * shader reads the pivots' world matrices. Call `pose()` after moving them.
 */
export interface Toy {
  /** Holds the two meshes. Where it hangs does not matter: only the pivots place them. */
  readonly node: Group;
  readonly body: Mesh;
  readonly ink: Mesh;
  /** 0..1: how much the pieces built with `glow` give off. */
  glow: number;
  /** 1 = solid, less = a still dither. Never fades by blending. */
  opacity: number;
  /** 1 = full light; less for someone who waits behind. */
  shade: number;
  /**
   * The same `glow` pieces, pivot by pivot. x, y, z: light they give off, in any
   * colour (an eye that lights up). w: their own light, 1 = as painted, less =
   * dimmed. Write into it; it is never replaced.
   */
  part(bone: number): Vector4;
  /** Copies the pivots' world matrices. Allocates nothing. */
  pose(): void;
}

export interface ToyOptions {
  /** Index = `ToyBuilder.bone`. The first one is the root of all the others. */
  bones: readonly Object3D[];
  thickness?: number;
  /** Pencil strokes per unit: 1.1 on heroes, 0.7 Chomper, 0.5 trees. */
  marks?: number;
  /** How hard the pencil was pressed: share of light a stroke takes away. */
  press?: number;
  /** 0 = a stroke is a grey shadow, 1 = more of the same wax: it deepens the colour (orange turns red). */
  wax?: number;
  ink?: string;
}

const placeGlsl = /* glsl */ `
  attribute float aBone;
  uniform mat4 uBone[${BONES}];
  mat4 placed() { return uBone[int(aBone + 0.5)]; }
`;
const ditherGlsl = /* glsl */ `
  uniform float uOpacity;
  void dither() {
    if (uOpacity > 0.995) return;
    vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
    if ((cell.x + mod(cell.x + cell.y, 2.0) * 2.0 + 0.5) / 4.0 > uOpacity) discard;
  }
`;

export const createToy = ({ uniforms, disposer }: Kit, builder: ToyBuilder, options: ToyOptions): Toy => {
  const { bones, thickness = 0.02, marks = 1.1, press = 0.34, wax = 0, ink: inkColour = TOY_INK } = options;
  if (bones.length > BONES) throw new Error(`A toy has at most ${BONES} pivots.`);
  const matrices = Array.from({ length: BONES }, () => new Matrix4());
  const parts = Array.from({ length: BONES }, () => new Vector4(0, 0, 0, 1));
  const own = { uBone: { value: matrices }, uPart: { value: parts }, uOpacity: { value: 1 }, uGlow: { value: 0 }, uShade: { value: 1 } };
  const geometry = builder.build();
  disposer.add(geometry.body);
  disposer.add(geometry.hull);

  const body = new Mesh(
    geometry.body,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-toy',
        side: FrontSide,
        vertexColors: true,
        uniforms: { ...uniforms, ...own, uMarkScale: { value: marks }, uPress: { value: new Vector2(press, 1.06 + (press - 0.34) * 0.3) }, uWax: { value: wax } },
        // A part scaled to nothing has no slope: the floors give it none, not an infinite one.
        vertexShader: /* glsl */ `
          ${placeGlsl}
          attribute vec2 aMark;
          attribute float aGlow;
          uniform vec4 uPart[${BONES}];
          varying vec4 vPart;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow;
          void main() {
            mat4 place = placed();
            mat3 turn = mat3(place);
            vec4 world = place * vec4(position, 1.0);
            vWorld = world.xyz;
            // Squashed bodies need the inverse of their scale, or light slides off.
            vec3 slope = turn * (normal / max(vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2])), vec3(1e-12)));
            vNormalW = slope / max(length(slope), 0.000001);
            vColour = color; vMark = aMark; vGlow = aGlow;
            vec4 part = uPart[int(aBone + 0.5)];
            vPart = vec4(part.rgb * aGlow, mix(1.0, part.a, min(1.0, aGlow)));
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          ${lightingGlsl}
          ${ditherGlsl}
          uniform sampler2D uDetail; uniform float uMarkScale; uniform vec2 uPress; uniform float uWax; uniform float uGlow; uniform float uShade;
          varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark; varying float vGlow; varying vec4 vPart;
          void main() {
            dither();
            // Pressed harder, the paper between the strokes is lighter: same colour from afar.
            vec3 marks = texture2D(uDetail, vMark * uMarkScale).rgb;
            vec3 albedo = vColour * (uPress.y - marks.x * uPress.x * mix(vec3(1.0), 1.35 - vColour, uWax));
            albedo = max(vec3(0.0), mix(vec3(dot(albedo, vec3(0.3, 0.59, 0.11))), albedo, 1.10));
            vec3 toLens = cameraPosition - vWorld;
            vec3 lit = pencilLight(albedo, vNormalW / max(length(vNormalW), 0.000001), toLens / max(length(toLens), 0.000001), marks);
            // Half of it lights itself: no mood may turn Mateo's red into brown.
            lit = mix(lit, albedo * 1.04, 0.5) * uShade * vPart.a;
            gl_FragColor = vec4(lit + vColour * vGlow * uGlow + vPart.rgb, 1.0);
          }`
      })
    )
  );
  const ink = new Mesh(
    geometry.hull,
    disposer.add(
      new ShaderMaterial({
        name: 'planet3d-toy-ink',
        side: BackSide,
        uniforms: { ...own, uThickness: { value: thickness }, uInk: { value: new Color(inkColour) } },
        vertexShader: /* glsl */ `
          ${placeGlsl}
          attribute vec3 aHull;
          uniform float uThickness;
          void main() {
            mat4 place = placed();
            vec4 world = place * vec4(position, 1.0);
            float away = distance(cameraPosition, world.xyz);
            vec3 outward = mat3(place) * aHull;
            world.xyz += outward / max(length(outward), 0.000001) * (uThickness + away * 0.0011);
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        fragmentShader: /* glsl */ `
          ${ditherGlsl}
          uniform vec3 uInk;
          void main() { dither(); gl_FragColor = vec4(uInk, 1.0); }`
      })
    )
  );
  // The vertices are placed by the pivots: three.js cannot know where they are.
  body.frustumCulled = ink.frustumCulled = false;
  const node = new Group();
  node.add(body, ink);

  return {
    node,
    body,
    ink,
    get glow() {
      return own.uGlow.value;
    },
    set glow(value) {
      own.uGlow.value = value;
    },
    get opacity() {
      return own.uOpacity.value;
    },
    set opacity(value) {
      own.uOpacity.value = value;
    },
    get shade() {
      return own.uShade.value;
    },
    set shade(value) {
      own.uShade.value = value;
    },
    part: (bone) => parts[bone],
    pose() {
      bones[0].updateWorldMatrix(true, true);
      for (let i = 0; i < bones.length; i += 1) matrices[i].copy(bones[i].matrixWorld);
    }
  };
};
