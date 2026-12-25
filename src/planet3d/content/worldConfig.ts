/**
 * Numbers that define the world, shared by the pure logic and the renderer.
 * Three-free on purpose: the run model of the next stage imports this file.
 *
 * Units: the hero is about 1.6 tall and the planet has radius 10.
 */
export const PLANET_RADIUS = 10;
export const HERO_HEIGHT = 1.6;

/**
 * One lap is a whole number of beats, so a beat is a fixed arc of ground.
 * Distance is always `beats * BEAT_ARC`: whatever is placed on a beat stays on
 * the beat at any tempo.
 */
export const BEATS_PER_LAP = 30;
export const BEAT_ANGLE = (Math.PI * 2) / BEATS_PER_LAP;
export const BEAT_ARC = BEAT_ANGLE * PLANET_RADIUS;

/** 112 BPM at the start is about 3.9 units per second. */
export const BASE_BPM = 112;

/** Nothing tall may grow inside this band: it is where the hero runs. */
export const TRACK_BAND_DEGREES = 30;

/** Fixed simulation step. Rendering interpolation is not needed at this rate. */
export const FIXED_STEP = 1 / 60;

export type MoodId = 'night' | 'teal' | 'lilac' | 'dawn';

export interface Mood {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyGlow: string;
  cloud: string;
  /** Moon key light, from the viewer's upper left. */
  key: string;
  keyIntensity: number;
  /** Warm back light, from behind the horizon. */
  rim: string;
  rimIntensity: number;
  fillSky: string;
  fillGround: string;
  atmosphere: string;
  moon: string;
  stars: number;
  /** Final grade: a soft tint for shadows and one for lights. */
  shadowTint: string;
  lightTint: string;
}

/**
 * Three movements. Night comes from the cover, teal from Moonlight Mountain.
 * Lilac is only passed through: teal and orange would meet in grey.
 */
export const moods: Record<MoodId, Mood> = {
  night: {
    skyTop: '#11132b',
    skyMid: '#2a2b56',
    skyLow: '#6d5482',
    skyGlow: '#b98a9f',
    cloud: '#8a6d98',
    key: '#e6eaea',
    keyIntensity: 0.98,
    rim: '#ffd9b0',
    rimIntensity: 0.75,
    fillSky: '#757a96',
    fillGround: '#40384c',
    atmosphere: '#8b8ccb',
    moon: '#ffffff',
    stars: 1,
    shadowTint: '#f1eeff',
    lightTint: '#fffaf4'
  },
  teal: {
    skyTop: '#0e2540',
    skyMid: '#1f4c66',
    skyLow: '#4b8f98',
    skyGlow: '#c3dfc0',
    cloud: '#93c2ae',
    key: '#d3f1ec',
    keyIntensity: 0.92,
    rim: '#fff0c4',
    rimIntensity: 0.8,
    fillSky: '#66909c',
    fillGround: '#2c4152',
    atmosphere: '#79e0c2',
    moon: '#fbfff6',
    stars: 0.7,
    shadowTint: '#ecfffa',
    lightTint: '#fffdf2'
  },
  lilac: {
    skyTop: '#232f63',
    skyMid: '#5661a0',
    skyLow: '#b48fbd',
    skyGlow: '#f6d3bd',
    cloud: '#d3b0cf',
    key: '#ece9f4',
    keyIntensity: 0.97,
    rim: '#ffdcae',
    rimIntensity: 0.95,
    fillSky: '#7f8bb2',
    fillGround: '#454462',
    atmosphere: '#c9b4e4',
    moon: '#fffaf2',
    stars: 0.55,
    shadowTint: '#f4f0ff',
    lightTint: '#fffaf4'
  },
  dawn: {
    skyTop: '#3d3f7c',
    skyMid: '#9a6b96',
    skyLow: '#f2a184',
    skyGlow: '#ffdc9c',
    cloud: '#ffc7a2',
    key: '#fff3e2',
    keyIntensity: 1.02,
    rim: '#ffc27e',
    rimIntensity: 1.05,
    fillSky: '#9d93b4',
    fillGround: '#5b4a5c',
    atmosphere: '#ffcf96',
    moon: '#fffaf0',
    stars: 0.3,
    shadowTint: '#fff2ec',
    lightTint: '#fffaf2'
  }
};

/** Light of the planet at which each mood is complete; equal ones are held. */
export const moodStops: ReadonlyArray<readonly [number, MoodId]> = [
  [0, 'night'],
  [0.2, 'night'],
  [0.36, 'teal'],
  [0.54, 'teal'],
  [0.66, 'lilac'],
  [0.82, 'dawn'],
  [1, 'dawn']
];

export interface PlanetPalette {
  panel: string;
  panelDeep: string;
  panelAwake: string;
  strut: string;
  hub: string;
  core: string;
  root: string;
  rootLight: string;
  moss: string;
  mossDeep: string;
  rust: string;
  bandage: string;
  ink: string;
}

/** Sampled from `planet-home.webp`, Mateo's planet in colour. */
export const planetPalette: PlanetPalette = {
  panel: '#a3c7a6',
  panelDeep: '#5a8a70',
  panelAwake: '#96cda3',
  strut: '#9eaa9a',
  hub: '#a3a694',
  core: '#b1fbb7',
  root: '#71594d',
  rootLight: '#9a7c68',
  moss: '#859861',
  mossDeep: '#5c6d3f',
  rust: '#bd6f55',
  bandage: '#e0bfa4',
  ink: '#2b2630'
};
