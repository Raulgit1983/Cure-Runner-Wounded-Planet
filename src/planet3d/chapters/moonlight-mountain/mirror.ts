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
    float away = acos(clamp(normalize(world).y, -1.0, 1.0)) - uFront.x;
    return vec2(uFront.y * exp(-away * away * 26.0), mix(1.0, smoothstep(0.12, -0.3, away), uFront.z));
  }
`;

/**
 * "MIRROR", as Mateo wrote on his sheet. No second picture is drawn: a mirror
 * is painted with the sky it would see, the moon, and a soft ball of the
 * hero's colour exactly where he would appear.
 */
export const mirrorGlsl = /* glsl */ `
  uniform vec3 uSkyTop; uniform vec3 uSkyMid; uniform vec3 uSkyLow; uniform vec3 uSkyGlow;
  uniform vec3 uMoonDir; uniform vec3 uMoonlight; uniform float uMoonBeat;
  uniform vec3 uHero; uniform vec3 uHeroTint;
  /** 0..1 where a mirror shows the hero. */
  float heroIn(vec3 world, vec3 r) {
    vec3 to = uHero - world;
    float along = dot(to, r);
    float beside = length(to - r * along);
    return smoothstep(0.92, 0.62, beside) * step(0.0, along) * smoothstep(9.0, 5.0, along);
  }
  vec3 mirrored(vec3 world, vec3 r, float moonSize) {
    vec3 seen = mix(uSkyLow, uSkyMid, smoothstep(-0.25, 0.3, r.y));
    seen = mix(seen, uSkyTop, smoothstep(0.35, 0.95, r.y));
    float near = acos(clamp(dot(r, uMoonDir), -1.0, 1.0)) / moonSize;
    seen += uSkyGlow * exp(-near * 0.9) * 0.35;
    seen = mix(seen, uMoonlight * (0.92 + 0.16 * uMoonBeat), smoothstep(1.04, 0.94, near) * 0.95);
    return mix(seen, uHeroTint, heroIn(world, r) * 0.85);
  }
`;
