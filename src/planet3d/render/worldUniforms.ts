import { Color, Vector3, Vector4 } from 'three';
import { moods, moodStops, type Mood, type MoodId } from '../content/worldConfig';
import { smoothstep } from '../core/random';
import type { PencilTextures } from './pencilTextures';

/** Ripples of light that can cross the panels at the same time. */
export const WAVE_SLOTS = 3;

/**
 * One set of uniform objects shared by reference by every material, so a mood
 * change or a beat is written once per frame.
 */
export const createWorldUniforms = (textures: PencilTextures, lightCount: number) => ({
  uTime: { value: 0 },
  uPulse: { value: 0 },
  uProgress: { value: 0 },
  uDetail: { value: textures.detail },
  uPatina: { value: textures.patina },
  uLight: { value: new Float32Array(lightCount) },
  uWave: { value: Array.from({ length: WAVE_SLOTS }, () => new Vector4(0, 1, 0, -1)) },
  uWavePower: { value: new Float32Array(WAVE_SLOTS) },
  /**
   * The finale. x: radians the wave has gone from the hero, y: light it leaves
   * behind, z: where the glow is along the roots, w: strength of its ring.
   */
  uGlory: { value: new Vector4(0, 0, -1, 0) },
  uKeyDir: { value: new Vector3(-0.56, 0.76, -0.14).normalize() },
  uKey: { value: new Color() },
  uRimDir: { value: new Vector3(0.78, 0.22, -0.6).normalize() },
  uRim: { value: new Color() },
  uFillSky: { value: new Color() },
  uFillGround: { value: new Color() },
  uAtmosphere: { value: new Color() },
  uSkyTop: { value: new Color() },
  uSkyMid: { value: new Color() },
  uSkyLow: { value: new Color() },
  uSkyGlow: { value: new Color() },
  uCloud: { value: new Color() },
  uMoon: { value: new Color() },
  uStars: { value: 1 },
  uShadowTint: { value: new Color() },
  uLightTint: { value: new Color() }
});

export type WorldUniforms = ReturnType<typeof createWorldUniforms>;

interface LinearMood {
  colours: Record<string, Color>;
  mood: Mood;
}

const toLinear = (mood: Mood): LinearMood => ({
  mood,
  colours: {
    uKey: new Color(mood.key).multiplyScalar(mood.keyIntensity),
    uRim: new Color(mood.rim).multiplyScalar(mood.rimIntensity),
    uFillSky: new Color(mood.fillSky),
    uFillGround: new Color(mood.fillGround),
    uAtmosphere: new Color(mood.atmosphere),
    uSkyTop: new Color(mood.skyTop),
    uSkyMid: new Color(mood.skyMid),
    uSkyLow: new Color(mood.skyLow),
    uSkyGlow: new Color(mood.skyGlow),
    uCloud: new Color(mood.cloud),
    uMoon: new Color(mood.moon),
    uShadowTint: new Color(mood.shadowTint),
    uLightTint: new Color(mood.lightTint)
  }
});

/** Blends night, teal and dawn along the overall progress (0..1). */
export const createMoodBlender = (uniforms: WorldUniforms) => {
  const linear = Object.fromEntries(
    Object.entries(moods).map(([id, mood]) => [id, toLinear(mood)])
  ) as Record<MoodId, LinearMood>;
  const names = Object.keys(linear.night.colours);
  return (progress: number) => {
    let index = 0;
    while (index < moodStops.length - 2 && progress > moodStops[index + 1][0]) index += 1;
    const [start, fromId] = moodStops[index];
    const [end, toId] = moodStops[index + 1];
    const t = smoothstep(start, end, progress);
    const from = linear[fromId];
    const to = linear[toId];
    for (const name of names) {
      const target = uniforms[name as keyof WorldUniforms].value as Color;
      target.copy(from.colours[name]).lerp(to.colours[name], t);
    }
    uniforms.uStars.value = from.mood.stars + (to.mood.stars - from.mood.stars) * t;
  };
};
