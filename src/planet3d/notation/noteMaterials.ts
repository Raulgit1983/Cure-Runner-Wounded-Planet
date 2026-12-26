import { AdditiveBlending, BackSide, Color, DoubleSide, ShaderMaterial } from 'three';
import type { Kit } from '../contracts';
import { PLANET_RADIUS, planetPalette } from '../content/worldConfig';
import { lightingGlsl } from '../render/inkMaterials';

/**
 * What is caught keeps its place on the screen but is measured a step nearer:
 * the hero stands on it, and the written shape must stay whole while it sounds.
 * Both divisors keep a floor: a corner can lie exactly in the plane of the lens.
 */
const forwardGlsl = /* glsl */ `
  vec4 forward(vec3 world, float by) {
    vec4 clip = projectionMatrix * viewMatrix * vec4(world, 1.0);
    vec3 toLens = cameraPosition - world;
    vec4 near = projectionMatrix * viewMatrix * vec4(world + toLens / max(length(toLens), 0.000001) * by, 1.0);
    clip.z = near.z / (near.w < 0.0 ? min(near.w, -0.000001) : max(near.w, 0.000001)) * clip.w;
    return clip;
  }`;

/** How the written music is painted: gold, its ink line, halos, threads, bands. */
export const createNoteMaterials = ({ uniforms, disposer }: Kit) => {
  /**
   * How much nearer to the lens a sounding note is measured, so that whoever
   * stands on it does not cover it. 0: he does, and the note passes behind him.
   */
  const nearer = { value: 1.5 };
  // A part that is still growing can have no size along one axis, and between the
  // corners a normal can pass through zero: no length divides without a floor.
  /** aTone.x: 0 = gold, 1 = sounding. aTone.y: 1 = passed by, matte and dark; 2 = a rest, matte and pale. */
  const gold = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note',
      uniforms: { ...uniforms, uNearer: nearer },
      vertexShader: /* glsl */ `
        uniform float uNearer; attribute vec2 aTone; attribute float aRise;
        varying float vRise;
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vTone;
        ${forwardGlsl}
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          vWorld = world.xyz; vLocal = position; vTone = aTone; vRise = aRise;
          vNormalW = mat3(place[0].xyz / max(length(place[0].xyz), 0.000001), place[1].xyz / max(length(place[1].xyz), 0.000001), place[2].xyz / max(length(place[2].xyz), 0.000001)) * normal;
          gl_Position = forward(world.xyz, uNearer * smoothstep(0.0, 0.12, aTone.x));
        }`,
      fragmentShader: /* glsl */ `
        ${lightingGlsl}
        uniform sampler2D uDetail;
        varying float vRise;
        varying vec3 vNormalW; varying vec3 vWorld; varying vec3 vLocal; varying vec2 vTone;
        void main() {
          vec3 n = vNormalW / max(length(vNormalW), 0.000001);
          vec3 view = normalize(cameraPosition - vWorld);
          vec3 marks = texture2D(uDetail, vLocal.xy * 0.75 + 0.2).rgb;
          float high = smoothstep(0.0, 1.0, vRise);
          vec3 gold = mix(vec3(0.90, 0.46, 0.07), vec3(1.0, 0.74, 0.22), high);
          // Against the orange dawn: paler, creamier, a thicker line around it.
          float dawn = smoothstep(0.62, 0.84, uProgress) * (1.0 - 0.75 * uGlory.y);
          gold = mix(gold, mix(vec3(1.0, 0.64, 0.17), vec3(1.0, 0.89, 0.50), high), dawn);
          gold = mix(gold, vec3(1.0, 0.88, 0.56), vTone.x);
          float grey = min(1.0, vTone.y);
          gold = mix(gold, mix(vec3(0.30, 0.34, 0.50), vec3(0.52, 0.60, 0.86), step(1.5, vTone.y)), grey);
          gold *= 1.0 - marks.x * mix(0.30, 0.16, max(dawn, vTone.x));
          vec3 lit = pencilLight(gold, n, view, marks) * 0.5;
          float front = clamp(dot(n, view), 0.0, 1.0);
          // Lit from inside: this is what the bloom picks up.
          float own = 0.76 + 0.10 * dawn + 0.12 * uPulse + 0.16 * vTone.x;
          vec3 colour = lit + (gold * own + vec3(0.46, 0.30, 0.10) * pow(max(front, 0.0), 6.0)) * (1.0 - (vTone.y > 1.5 ? 0.35 : 0.62) * grey);
          // What sounds glows, but never so much that its ink drowns.
          colour = mix(colour, min(colour, vec3(1.14, 1.0, 0.70)), vTone.x);
          // At dawn the sky is bright: only what sounds may bloom, and little, or the ink pales.
          colour = mix(colour, min(colour, mix(vec3(0.98, 0.80, 0.40), vec3(1.10, 1.02, 0.72), vTone.x)), dawn);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );

  const ink = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-ink',
      side: BackSide,
      uniforms: { uInk: { value: new Color(planetPalette.ink) }, uProgress: uniforms.uProgress, uNearer: nearer },
      vertexShader: /* glsl */ `
        uniform float uProgress; uniform float uNearer;
        attribute vec3 aHull; attribute vec2 aTone;
        ${forwardGlsl}
        void main() {
          mat4 place = modelMatrix * instanceMatrix;
          vec4 world = place * vec4(position, 1.0);
          float away = distance(cameraPosition, world.xyz);
          float size = max(length(place[2].xyz), 0.000001);
          // Stems and beams are stretched boxes: the line keeps its own width.
          mat3 turn = mat3(place[0].xyz / max(length(place[0].xyz), 0.000001), place[1].xyz / max(length(place[1].xyz), 0.000001), place[2].xyz / size);
          float wide = (0.011 + away * 0.0011) * (1.0 + 0.45 * smoothstep(0.62, 0.84, uProgress)) * min(1.0, size * 3.5);
          world.xyz += turn * aHull * wide;
          gl_Position = forward(world.xyz, uNearer * smoothstep(0.0, 0.12, aTone.x));
        }`,
      fragmentShader: `uniform vec3 uInk; void main() { gl_FragColor = vec4(uInk, 1.0); }`
    })
  );

  /** Pixels per world unit at distance one, for the points. */
  const pointScale = { value: 1 };
  /** aLook: size, strength, how much it is sounding, and 1 for a filled head, 0 for an open one, 2 for a rest. */
  // A point behind the lens is cut away, but its size must still be a size.
  const halo = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-halo',
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uPulse: uniforms.uPulse, uProgress: uniforms.uProgress, uPointScale: pointScale, uNearer: nearer },
      vertexShader: /* glsl */ `
        uniform float uPointScale; uniform float uPulse; uniform float uNearer; attribute vec4 aLook;
        varying float vPower; varying float vSounding; varying float vFull;
        void main() {
          vPower = aLook.y; vSounding = aLook.z; vFull = aLook.w;
          vec4 view = viewMatrix * vec4(position, 1.0);
          gl_PointSize = min(aLook.x * (1.0 + 0.16 * uPulse) * uPointScale / max(-view.z, 0.000001), 240.0);
          // Waiting, it shines from behind the symbol and leaves its ink alone.
          // While it sounds its light comes before the hero, still behind the symbol.
          view.xyz *= 1.0 + mix(0.5, step(0.01, uNearer) * -1.7 + 0.5, min(1.0, vSounding * 4.0)) / max(length(view.xyz), 0.000001);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uProgress; varying float vPower; varying float vSounding; varying float vFull;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float dawn = 1.0 - 0.6 * smoothstep(0.62, 0.84, uProgress);
          float soft = exp(-r * r * 4.2) * (1.0 - smoothstep(0.65, 1.0, r));
          // An open head must stay open while it shines: its light is a ring.
          float open = 1.0 - min(1.0, vFull);
          float core = exp(-r * r * 26.0) * (1.0 - open);
          float off = (r - 0.3) * 4.0;
          soft = mix(soft, exp(-off * off) * 0.8, open);
          // Silence has a light too, the pale blue of its own sign.
          vec3 own = mix(vec3(1.0, 0.62, 0.20), vec3(0.50, 0.62, 1.0), step(1.5, vFull));
          vec3 colour = own * soft * 0.42 * vPower * dawn;
          colour += (vec3(1.0, 0.64, 0.18) * soft * 0.55 + vec3(1.0, 0.88, 0.6) * core * 0.32) * vSounding * (0.5 + 0.5 * dawn);
          gl_FragColor = vec4(colour, 1.0);
        }`
    })
  );

  /**
   * From the ground up to each head. It is solid up to the home note and then
   * has one dash per step of the scale: the higher, the more dashes. The lines
   * of the staff over the path are the same ribbon, lying down and whole: those
   * come with a negative strength at the far end and theirs at the near one.
   * Once the sky is bright they get an ink line on both sides, as the notes do.
   * While a caught note sinks, head and foot meet for a moment: the thread has no
   * direction then. Multisampling reads the varyings outside the triangle.
   */
  const thread = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-thread',
      side: DoubleSide,
      defines: { RADIUS: PLANET_RADIUS.toFixed(1) },
      uniforms: { uProgress: uniforms.uProgress },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uProgress; attribute vec4 aFoot; attribute vec4 aHead;
        varying float vHigh; varying float vStrength; varying float vAcross; varying float vFine; varying float vInked;
        void main() {
          float line = step(aHead.w, 0.0);
          vInked = line * smoothstep(0.62, 0.84, uProgress);
          vec3 foot = (modelMatrix * vec4(aFoot.xyz, 1.0)).xyz;
          vec3 head = (modelMatrix * vec4(aHead.xyz, 1.0)).xyz;
          vec3 at = mix(foot, head, position.y);
          vec3 look = cameraPosition - at;
          float away = length(look);
          vec3 turn = cross(head - foot, look);
          vec3 side = turn / max(length(turn), 0.000001);
          at += side * position.x * mix(max(0.03, away * 0.0032), max(0.016, away * 0.0016) * (1.0 + 1.6 * vInked), line);
          // Counted from the ground, also where the thread starts on a ledge.
          vHigh = mix(length(aFoot.xyz) - RADIUS, aFoot.w, position.y);
          vStrength = mix(aHead.w, mix(aFoot.w, -aHead.w, position.y), line);
          vAcross = position.x;
          vFine = (1.0 - smoothstep(16.0, 26.0, away)) * (1.0 - line);
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vHigh; varying float vStrength; varying float vAcross; varying float vFine; varying float vInked;
        void main() {
          float step_ = (vHigh - 0.62) / 0.26;
          float along = abs(fract(step_) - 0.5) * 2.0;
          float dash = 1.0 - smoothstep(0.62, 0.86, along);
          dash = mix(1.0, dash, step(0.0, step_) * vFine);
          float edge = 1.0 - smoothstep(mix(0.55, 0.8, clamp(vInked, 0.0, 1.0)), 1.0, abs(vAcross));
          float ink = vInked * smoothstep(0.28, 0.5, abs(vAcross));
          gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.86), vec3(0.10, 0.06, 0.09), ink), clamp((0.5 + 0.35 * vInked) * dash * edge * vStrength, 0.0, 1.0));
        }`
    })
  );

  const beatArc = { value: 1 };
  /**
   * A shallow channel on the ground, as long as the note lasts. It is empty
   * before; it fills with light under the feet while the note sounds.
   * aSpan: this piece from, to; whole length; half width. aState: filled up to,
   * caught, passed by, in sight.
   * Multisampling reads vTop outside the triangle, hence its clamp.
   */
  const band = disposer.add(
    new ShaderMaterial({
      name: 'planet3d-note-band',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      uniforms: { uDetail: uniforms.uDetail, uPulse: uniforms.uPulse, uBeatArc: beatArc },
      vertexShader: /* glsl */ `
        attribute vec4 aSpan; attribute vec4 aState;
        varying vec2 vAt; varying vec4 vState; varying vec2 vSize; varying float vTop;
        void main() {
          vAt = vec2(mix(aSpan.x, aSpan.y, position.x + 0.5), position.z * 2.0 * aSpan.w);
          vSize = aSpan.zw; vState = aState; vTop = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDetail; uniform float uPulse; uniform float uBeatArc;
        varying vec2 vAt; varying vec4 vState; varying vec2 vSize; varying float vTop;
        void main() {
          float halfWide = vSize.y;
          float r = halfWide * 0.8;
          vec2 corner = abs(vAt - vec2(vSize.x * 0.5, 0.0)) - vec2(vSize.x * 0.5, halfWide) + r;
          float inside = r - length(max(corner, 0.0)) - min(max(corner.x, corner.y), 0.0);
          if (inside < 0.0) discard;
          float marks = texture2D(uDetail, vAt * vec2(0.5, 0.9)).r;
          float line = 1.0 - smoothstep(0.035, 0.06, inside);
          // One notch per beat inside the note.
          float beat = abs(vAt.x - floor(vAt.x / uBeatArc + 0.5) * uBeatArc);
          float notch = (1.0 - smoothstep(0.02, 0.045, beat)) * step(uBeatArc * 0.5, vAt.x) * step(vAt.x, vSize.x - uBeatArc * 0.5);
          float caught = vState.y;
          float full = (1.0 - smoothstep(vState.x - 0.05, vState.x + 0.05, vAt.x)) * caught;
          float off = (vAt.x - vState.x) * 5.0;
          float lip = exp(-off * off) * caught * step(0.02, vState.x);
          vec3 empty = mix(vec3(0.07, 0.05, 0.11), vec3(0.95, 0.50, 0.10), (0.30 + 0.42 * caught) * (1.0 - 0.9 * vState.z));
          vec3 light = vec3(1.10, 0.64, 0.15) * (1.02 + 0.14 * uPulse) + vec3(0.4, 0.34, 0.16) * lip;
          // Brighter along its middle, like the light of the head it belongs to.
          float middle = vAt.y / halfWide * 2.2;
          light += vec3(0.30, 0.34, 0.22) * exp(-middle * middle);
          vec3 colour = mix(empty, light, full) * (1.0 - marks * mix(0.34, 0.26, full));
          colour = mix(colour, vec3(0.025, 0.02, 0.03), max(line, notch * 0.75));
          colour *= 0.82 + 0.18 * clamp(vTop, 0.0, 1.0);
          float solid = mix(0.72, 1.0, full);
          solid = mix(solid, 0.35, vState.z);
          solid = max(solid, max(line, notch) * mix(0.85, 0.4, vState.z));
          gl_FragColor = vec4(colour, clamp(solid * vState.w, 0.0, 1.0));
        }`
    })
  );

  return { gold, ink, halo, pointScale, thread, band, beatArc, nearer };
};
