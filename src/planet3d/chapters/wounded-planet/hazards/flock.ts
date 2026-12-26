import { BackSide, Color, FrontSide, Group, InstancedMesh, Matrix4, ShaderMaterial, type Object3D } from 'three';
import type { Kit } from '../../../contracts';
import { planetPalette } from '../../../content/worldConfig';
import { lightingGlsl } from '../../../render/inkMaterials';
import { TOY_INK, type ToyBuilder } from '../../../render/toy';

/**
 * Several copies of one creature in two draws, each in its own pose. The shared
 * `createToy` is one figure with two draws; here the poses of all copies lie one
 * after another in the same uniform, and every copy reads its own row.
 *
 * What the builder's extra numbers mean here:
 *  - `sway`: how much ember the tip of the next pieces carries (0..1);
 *  - `glow`: a piece that watches, coral, with light of its own.
 *  - `light` from 0 on: a hole in the ground, which catches no light.
 * Ember and eyes turn to the planet's green once the danger is over.
 */
export interface Flock {
  readonly node: Group;
  /** Forgets the copies of the picture before. */
  clear(): void;
  /** Draws one more copy as the pivots stand now. `calmed` 0..1: danger over. */
  add(bones: readonly Object3D[], calmed: number): void;
}

const EMBER = '#ff7440';

export const createFlock = ({ uniforms, disposer }: Kit, builder: ToyBuilder, parts: number, slots: number): Flock => {
  const matrices = Array.from({ length: parts * slots }, () => new Matrix4());
  const calmed = new Float32Array(slots);
  const own = { uBone: { value: matrices }, uCalmed: { value: calmed } };
  const place = /* glsl */ `
    attribute float aBone;
    uniform mat4 uBone[${parts * slots}];
    mat4 placed() { return uBone[gl_InstanceID * ${parts} + int(aBone + 0.5)]; }
  `;
  const geometry = builder.build();
  disposer.add(geometry.body);
  disposer.add(geometry.hull);

  const body = disposer.add(
    new InstancedMesh(
      geometry.body,
      disposer.add(
        new ShaderMaterial({
          name: 'planet3d-hazard',
          side: FrontSide,
          vertexColors: true,
          uniforms: { ...uniforms, ...own, uTip: { value: new Color(EMBER) }, uCore: { value: new Color(planetPalette.core) } },
          vertexShader: /* glsl */ `
            ${place}
            uniform float uCalmed[${slots}];
            attribute vec2 aMark; attribute float aAlong; attribute float aSway; attribute float aGlow; attribute vec2 aLight;
            varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark;
            varying float vAlong; varying float vHeat; varying float vWatch; varying float vCalmed; varying float vHole;
            void main() {
              mat4 at = placed();
              mat3 turn = mat3(at);
              vec4 world = at * vec4(position, 1.0);
              vWorld = world.xyz;
              vNormalW = normalize(turn * (normal / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]))));
              vColour = color; vMark = aMark; vAlong = aAlong; vHeat = aSway; vWatch = aGlow * step(0.2, color.r); vHole = step(-0.5, aLight.x);
              vCalmed = uCalmed[gl_InstanceID];
              gl_Position = projectionMatrix * viewMatrix * world;
            }`,
          // Multisampling reads the normal outside the triangle, where it may have no length.
          fragmentShader: /* glsl */ `
            ${lightingGlsl}
            uniform sampler2D uDetail; uniform vec3 uTip; uniform vec3 uCore;
            varying vec3 vColour; varying vec3 vNormalW; varying vec3 vWorld; varying vec2 vMark;
            varying float vAlong; varying float vHeat; varying float vWatch; varying float vCalmed; varying float vHole;
            void main() {
              vec3 n = vNormalW / max(length(vNormalW), 0.000001);
              vec3 view = normalize(cameraPosition - vWorld);
              vec3 marks = texture2D(uDetail, vMark * 0.9).rgb;
              vec3 safe = uCore * vec3(0.62, 0.95, 0.60);
              float heat = vHeat * smoothstep(0.38, 0.95, vAlong + (marks.x - 0.3) * 0.22);
              vec3 tip = mix(uTip, safe, vCalmed);
              vec3 watching = mix(vColour, safe, vCalmed);
              vec3 albedo = mix(mix(vColour, watching, vWatch), tip, heat) * (1.04 - marks.x * 0.30);
              vec3 colour = pencilLight(albedo, n, view, marks);
              // A plum rim and a thin cold edge: a dark shape never sinks into a dark sky.
              float away = 1.0 - clamp(dot(n, view), 0.0, 1.0);
              float shape = (1.0 - vWatch) * (1.0 - vHole);
              colour = mix(colour, albedo * 0.7, vHole);
              colour += mix(vec3(0.42, 0.18, 0.32), uCore * 0.3, vCalmed) * pow(max(away, 0.0), 2.4) * 0.42 * shape;
              colour += vec3(0.62, 0.78, 1.0) * smoothstep(0.58, 0.86, away) * (0.20 + marks.x * 0.24) * (1.0 - vCalmed) * shape;
              colour += tip * heat * (0.34 + 0.22 * uPulse) + watching * vWatch * (0.55 + 0.2 * uPulse);
              gl_FragColor = vec4(colour, 1.0);
            }`
        })
      ),
      slots
    )
  );
  const ink = disposer.add(
    new InstancedMesh(
      geometry.hull,
      disposer.add(
        new ShaderMaterial({
          name: 'planet3d-hazard-ink',
          side: BackSide,
          uniforms: { ...own, uInk: { value: new Color(TOY_INK) } },
          vertexShader: /* glsl */ `
            ${place}
            attribute vec3 aHull;
            void main() {
              mat4 at = placed();
              vec4 world = at * vec4(position, 1.0);
              float away = distance(cameraPosition, world.xyz);
              world.xyz += normalize(mat3(at) * aHull) * (0.02 + away * 0.0013);
              gl_Position = projectionMatrix * viewMatrix * world;
            }`,
          fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
        })
      ),
      slots
    )
  );
  // Placed by the pivots, so three.js cannot know where they are.
  body.frustumCulled = ink.frustumCulled = false;
  const node = new Group();
  node.add(body, ink);
  node.visible = false;

  return {
    node,
    clear() {
      body.count = ink.count = 0;
      node.visible = false;
    },
    add(bones, over) {
      const slot = body.count;
      if (slot >= slots) return;
      bones[0].updateWorldMatrix(true, true);
      for (let i = 0; i < bones.length; i += 1) matrices[slot * parts + i].copy(bones[i].matrixWorld);
      calmed[slot] = over;
      body.count = ink.count = slot + 1;
      node.visible = true;
    }
  };
};
