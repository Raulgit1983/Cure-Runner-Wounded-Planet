import { Color, Vector3 } from 'three';
import type { WorldUniforms } from '../../render/worldUniforms';
import { palette } from './skin';

/**
 * What every surface of this world shares: where the moon is, how it beats, who
 * is running past, and how far the ending has gone. Written once per picture by
 * `world.ts`.
 */
export const createMountainUniforms = () => ({
  /** Towards the moon as the mirrors see it: higher than it stands in the sky. */
  uMoonDir: { value: new Vector3(0.8, 0.4, -0.5).normalize() },
  /** 0..1: strong on the first beat of each bar, soft on the others. */
  uMoonBeat: { value: 0 },
  uMoonlight: { value: new Color(palette.moon) },
  uCore: { value: new Color(palette.core) },
  /** The middle of the hero, and his colour. */
  uHero: { value: new Vector3(0, 11, 0) },
  uHeroTint: { value: new Color('#f34533') },
  uHeroHornTint: { value: new Color('#e8604a') },
  /** How far his horns stand up. */
  uHeroHorn: { value: 1 },
  /** 0 while the entry card is up: the friend in front can still change there. */
  uHeroThere: { value: 1 },
  /** Ending: 0..1, the crystals lean towards the moon. */
  uTip: { value: 0 },
  /** Ending: x = radians the light has run from the hero, y = its strength, z = 0..1 what it has not reached waits in the dark. */
  uFront: { value: new Vector3(0, 0, 0) }
});
export type MountainUniforms = ReturnType<typeof createMountainUniforms>;

/** Everything a drawn surface of this world reads. */
export const surfaceUniforms = (world: WorldUniforms, own: MountainUniforms) => ({ ...world, ...own });

/** The light that runs from crystal to crystal in the ending. */
export const frontGlsl = /* glsl */ `
  uniform vec3 uFront;
  /** x: the crest of the light. y: how much of its own light a place shows. */
  vec2 runningLight(vec3 world) {
    if (uFront.y <= 0.0 && uFront.z <= 0.0) return vec2(0.0, 1.0);
    float away = acos(clamp(normalize(world).y, -1.0, 1.0)) - uFront.x;
    return vec2(uFront.y * exp(-away * away * 26.0), mix(1.0, 1.0 - smoothstep(-0.3, 0.12, away), uFront.z));
  }
`;

/**
 * "MIRROR", as Mateo wrote on his sheet. No second picture is drawn: a mirror
 * is painted with the sky it would see, the moon, and a small drawing of the
 * hero exactly where he would appear. Goes after `lightingGlsl`.
 * `facing` is divided by a floored length: a camera that looks straight down has none.
 */
export const mirrorGlsl = /* glsl */ `
  uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform vec3 uSkyGlow;
  uniform vec3 uMoonDir; uniform vec3 uMoonlight; uniform float uMoonBeat;
  uniform vec3 uHero; uniform vec3 uHeroTint; uniform vec3 uHeroHornTint; uniform float uHeroHorn; uniform float uHeroThere;
  /**
   * What a mirror shows of the hero: he is drawn on a sheet of paper that
   * stands where he runs, and the reflected ray looks for it. Round body, two
   * horns, the open eye and the X. In alpha, how much of him is there.
   */
  vec4 heroSeen(vec3 world, vec3 r) {
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 facing = vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]);
    facing /= max(length(facing), 0.000001);
    vec3 to = uHero - world;
    float slope = dot(r, facing);
    float along = dot(to, facing) / (abs(slope) < 0.02 ? 0.02 : slope);
    vec3 off = r * along - to;
    vec2 q = vec2(dot(off, right), off.y);
    if (along < 0.0 || along > 9.0 || dot(q, q) > 4.0) return vec4(0.0);
    float body = 1.0 - smoothstep(0.92, 1.06, length(q / vec2(0.76, 0.64)));
    float t = (q.y - 0.30) / uHeroHorn;
    float horn = (1.0 - smoothstep(-0.03, 0.03, abs(abs(q.x) - 0.50 - 0.16 * t) - 0.19 * (1.0 - t))) * step(0.0, t) * step(t, 1.0);
    float eye = 1.0 - smoothstep(0.8, 1.15, length((q - vec2(0.30, 0.14)) / vec2(0.20, 0.12)));
    vec2 x = q - vec2(-0.28, 0.14);
    float crossed = (1.0 - smoothstep(0.03, 0.07, abs(abs(x.x) - abs(x.y)))) * step(max(abs(x.x), abs(x.y)), 0.19);
    float mouth = 1.0 - smoothstep(0.85, 1.1, length((q - vec2(0.02, -0.25)) / vec2(0.34, 0.045)));
    vec3 drawn = mix(mix(uHeroTint, uHeroHornTint, horn * (1.0 - body)), vec3(0.70, 0.74, 0.06), eye);
    drawn *= 1.0 - 0.72 * max(crossed, mouth);
    return vec4(drawn, max(body, horn) * (1.0 - smoothstep(5.0, 9.0, along)) * uHeroThere);
  }
  vec3 mirrored(vec3 world, vec3 r, float moonSize) {
    vec3 seen = mix(uSkyLow, uSkyMid, smoothstep(-0.25, 0.3, r.y));
    seen = mix(seen, uSkyTop, smoothstep(0.35, 0.95, r.y));
    float near = acos(clamp(dot(r, uMoonDir), -1.0, 1.0)) / moonSize;
    seen += uSkyGlow * exp(-near * 0.8) * 0.45;
    seen = mix(seen, uMoonlight * (0.92 + 0.16 * uMoonBeat), (1.0 - smoothstep(0.94, 1.04, near)) * 0.95);
    if (uPlain > 1.5) return seen;
    vec4 him = heroSeen(world, r);
    return mix(seen, him.rgb, him.a * 0.88);
  }
`;
