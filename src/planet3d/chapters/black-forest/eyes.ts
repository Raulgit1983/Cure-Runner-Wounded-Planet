import { BufferAttribute, BufferGeometry, FrontSide, ShaderMaterial } from 'three';
import { lightingGlsl } from '../../render/inkMaterials';
import type { WorldUniforms } from '../../render/worldUniforms';
import type { ForestUniforms } from './forestMaterial';

/**
 * Every eye of the forest is the same eye: a ball that looks at the hero ("Follows
 * the player", Mateo wrote) and two lids that turn about its corners. Two curved
 * lids that meet in a point give his almond by themselves.
 *
 * A copy's numbers: x how open (0..1), y its kind, z its own phase, w light.
 * Kinds: 0 the great eye with the blue iris, 1 small ones in the leaves, 2 bulbs.
 */
const ACROSS = 13;
const BALL_ROWS = 4;
const LID_ROWS = 3;

/** position = (across 0..1, from the front edge 0..1, part: 0 ball, 1 upper lid, 2 lower lid). */
export const createEyeGeometry = () => {
  const positions: number[] = [];
  const indices: number[] = [];
  const sheet = (part: number, rows: number, flip: boolean) => {
    const first = positions.length / 3;
    for (let row = 0; row <= rows; row += 1) {
      for (let i = 0; i <= ACROSS; i += 1) positions.push(i / ACROSS, row / rows, part);
    }
    for (let row = 0; row < rows; row += 1) {
      for (let i = 0; i < ACROSS; i += 1) {
        const a = first + row * (ACROSS + 1) + i;
        const [b, c, d] = [a + 1, a + ACROSS + 1, a + ACROSS + 2];
        if (flip) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  };
  sheet(0, BALL_ROWS, false);
  sheet(1, LID_ROWS, false);
  sheet(2, LID_ROWS, true);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  return geometry;
};

// In the shader, from top to bottom:
// - A blink now and then; each eye in its own time.
// - The lid is thicker than the ball and has a rounded edge.
// - Where the hero is, seen from this eye; a drawn eye turns more than a real one.
// - A bulb shuts its eye higher up: low on the face, a shut eye would be a mouth.
// - Half asleep it still looks at him: the iris stays between the lids.
// - The strokes of the iris turn about its middle; the tiny offset keeps `atan` off (0, 0).
// - The lid throws its shade on the ball.
// - The brown and black lines his pencils draw along the lashes.
// - Shut, a bulb is one soft line with a few lashes under it.
export const createEyeMaterial = (uniforms: WorldUniforms, forest: ForestUniforms) =>
  new ShaderMaterial({
    name: 'forest-eye',
    side: FrontSide,
    uniforms: { ...uniforms, ...forest },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec3 uHero; uniform float uMotion;
      attribute vec4 aTrait;
      varying vec3 vLocal; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLook; varying float vPart; varying float vEdge; varying vec4 vTrait;
      void main() {
        mat4 place = modelMatrix * instanceMatrix;
        float turn = fract(uTime * (0.13 + 0.05 * aTrait.z) + aTrait.z);
        float blink = uMotion * smoothstep(0.0, 0.012, turn) * (1.0 - smoothstep(0.020, 0.045, turn));
        float open = aTrait.x * (1.0 - 0.96 * blink);
        float part = position.z;
        float across = position.x * 3.14159265;
        float shut = aTrait.y > 1.5 ? 0.10 : -0.14;
        float upper = mix(shut - 0.03, aTrait.y < 0.5 ? 0.54 : 0.66, open);
        float lower = mix(shut + 0.01, aTrait.y < 0.5 ? -0.46 : -0.52, open);
        float angle = part < 0.5 ? mix(-1.0, 1.0, position.y)
          : part < 1.5 ? mix(upper, 1.75, position.y)
          : mix(lower, -1.75, position.y);
        vec3 p = vec3(-cos(across), sin(across) * sin(angle), sin(across) * cos(angle));
        float reach = part < 0.5 ? 1.0 : 1.03 + 0.10 * smoothstep(0.0, 0.25, position.y);
        vLocal = p; vPart = part; vEdge = position.y; vTrait = vec4(open, aTrait.yzw);
        vec4 world = place * vec4(p * reach, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(place) * p);
        vec3 to = normalize(transpose(mat3(place)) * (uHero - place[3].xyz));
        vec3 look = vec3(to.xy * 1.35, max(to.z, 0.2));
        look.x = clamp(look.x, -0.55 * look.z, 0.55 * look.z);
        look.y = clamp(look.y, -0.38 * look.z, 0.42 * look.z);
        look = normalize(look);
        float room = 0.5 * (upper - lower) * 0.45;
        float middle = 0.5 * (upper + lower);
        float tall = clamp(atan(look.y, look.z), middle - room, middle + room);
        vLook = vec3(look.x, sqrt(max(0.0, 1.0 - look.x * look.x)) * vec2(sin(tall), cos(tall)));
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${lightingGlsl}
      uniform sampler2D uDetail; uniform float uFog; uniform vec3 uSkyLow;
      varying vec3 vLocal; varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLook; varying float vPart; varying float vEdge; varying vec4 vTrait;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 marks = texture2D(uDetail, vLocal.xy * 0.34 + vTrait.z).rgb;
        vec3 ink = vec3(0.012, 0.016, 0.030);
        float kind = vTrait.y;
        vec3 colour;
        if (vPart < 0.5) {
          float away = acos(clamp(dot(normalize(vLocal), normalize(vLook)), -1.0, 1.0));
          vec3 white = mix(vec3(0.80, 0.76, 0.62), vec3(0.62, 0.70, 0.38), step(0.5, kind) * step(kind, 1.5) * 0.7);
          white *= 1.0 - marks.x * 0.16;
          vec3 rim = kind < 0.5 ? vec3(0.02, 0.09, 0.30) : vec3(0.03, 0.17, 0.17);
          vec3 iris = kind < 0.5 ? vec3(0.05, 0.27, 0.72) : kind < 1.5 ? vec3(0.09, 0.22, 0.16) : vec3(0.10, 0.55, 0.52);
          float big = kind < 0.5 ? 0.40 : 0.46;
          float streak = 0.75 + 0.5 * texture2D(uDetail, vec2(atan(vLocal.y - vLook.y, vLocal.x - vLook.x + 0.000001) * 0.45, away * 0.5)).r;
          iris = mix(iris * streak * 1.25, rim, smoothstep(big * 0.62, big * 0.95, away));
          colour = mix(iris, white, smoothstep(big, big + 0.035, away));
          colour = mix(ink, colour, smoothstep(big * 0.44, big * 0.52, away));
          vec3 spark = normalize(vLook + vec3(0.16, 0.17, 0.0));
          float glint = acos(clamp(dot(normalize(vLocal), spark), -1.0, 1.0));
          colour = mix(vec3(1.05), colour, smoothstep(0.075, 0.105, glint));
          float shade = smoothstep(0.15, 0.75, vLocal.y * 1.2 + 0.25);
          colour *= 1.0 - 0.45 * shade;
          colour *= (0.62 + 0.42 * uKey) * (0.86 + 0.28 * vTrait.w);
        } else {
          vec3 lid = kind < 0.5 ? vec3(0.040, 0.142, 0.128) : kind < 1.5 ? vec3(0.060, 0.170, 0.150) : vec3(0.120, 0.300, 0.250);
          lid *= 1.08 - marks.x * 0.45;
          vec3 lidColour = mix(pencilLight(lid, n, view, marks), lid, 0.2);
          colour = lidColour;
          colour = mix(vec3(0.090, 0.038, 0.026), colour, smoothstep(kind > 0.5 && kind < 1.5 ? 0.08 : 0.17, kind > 0.5 && kind < 1.5 ? 0.12 : 0.23, vEdge));
          float asleep = (1.0 - smoothstep(0.05, 0.35, vTrait.x)) * step(1.5, kind);
          colour = mix(colour, lidColour, asleep * smoothstep(0.05, 0.07, vEdge));
          float lash = abs(fract(vLocal.x * 3.2 + 0.5) - 0.5) + 0.22 * smoothstep(0.62, 0.72, abs(vLocal.x));
          colour = mix(colour, ink, asleep * step(1.5, vPart) * (1.0 - smoothstep(0.07, 0.11, lash)) * (1.0 - smoothstep(0.14, 0.17, vEdge)));
          colour = mix(ink, colour, smoothstep(mix(0.07, 0.03, asleep), mix(0.13, 0.06, asleep), vEdge));
        }
        colour *= 1.0 + gloryPassed(vWorld) * 0.25;
        float far = clamp((distance(cameraPosition, vWorld) - 13.0) / 17.0, 0.0, 1.0);
        colour = mix(colour, uSkyLow, far * far * 0.4 * uFog);
        gl_FragColor = vec4(colour, 1.0);
      }`
  });
