import { Color, Vector3, Vector4 } from 'three';
import type { MoodTrack } from '../contracts';
import type { Mood } from '../content/worldConfig';
import { smoothstep } from '../core/random';
import type { PencilTextures } from './pencilTextures';

/** Ripples of light that can cross the panels at the same time. */
export const WAVE_SLOTS = 3;
/** Lights a world may have. Fixed, so every world shares one set of uniforms. */
export const LIGHT_SLOTS = 96;

/**
 * One set of uniform objects shared by reference by every material, so a mood
 * change or a beat is written once per frame.
 */
export const createWorldUniforms = (textures: PencilTextures) => ({
  uTime: { value: 0 },
  uPulse: { value: 0 },
  uProgress: { value: 0 },
  /**
   * How plain a slow phone paints: 0 everything, 1 one layer of pencil instead
   * of two or three, 2 no hero in the mirrors either. Every shader asks for it
   * where it would do its dearest work; nothing is compiled again.
   */
  uPlain: { value: 0 },
  uDetail: { value: textures.detail },
  uPatina: { value: textures.patina },
  uLight: { value: new Float32Array(LIGHT_SLOTS) },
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

/** Nothing of one world may be seen in the next. */
export const resetWorldUniforms = (uniforms: WorldUniforms) => {
  uniforms.uLight.value.fill(0);
  uniforms.uWavePower.value.fill(0);
  for (const wave of uniforms.uWave.value) wave.set(0, 1, 0, -1);
  uniforms.uGlory.value.set(0, 0, -1, 0);
  uniforms.uProgress.value = 0;
};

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

/** Blends the moods of one world along its light (0..1). */
export const createMoodBlender = (uniforms: WorldUniforms, { moods, stops }: MoodTrack) => {
  const linear = Object.fromEntries(Object.entries(moods).map(([id, mood]) => [id, toLinear(mood)]));
  const names = Object.keys(linear[stops[0][1]].colours);
  return (progress: number) => {
    let index = 0;
    while (index < stops.length - 2 && progress > stops[index + 1][0]) index += 1;
    const [start, fromId] = stops[index];
    const [end, toId] = stops[index + 1];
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
