import type { Mood } from '../../content/worldConfig';
import type { PlanetSkin } from '../../world/planetWorld';

/** Placeholder: the forest's far shore, still and nearly dark. */
const still: Mood = {
  skyTop: '#02040d', skyMid: '#0c1a33', skyLow: '#1f3550', skyGlow: '#39557a', cloud: '#26405e',
  key: '#b9d0e6', keyIntensity: 0.85, rim: '#8fb0d6', rimIntensity: 0.8,
  fillSky: '#3a5878', fillGround: '#141f33', atmosphere: '#4d79a8', moon: '#8fa6bd', stars: 0.6,
  shadowTint: '#eaf2ff', lightTint: '#fbfdff'
};
const calm: Mood = {
  ...still,
  skyTop: '#0c1a33', skyMid: '#1f3f66', skyLow: '#4d7896', skyGlow: '#ffd9a0', rim: '#ffd9a0', rimIntensity: 0.95, fillSky: '#567ea0', fillGround: '#2a3350'
};

export const skin: PlanetSkin = {
  palette: {
    panel: '#3d5f74', panelDeep: '#1b3142', panelAwake: '#6c93a6', strut: '#4b6a7c', hub: '#3f5b6c', core: '#9fd6ff',
    root: '#22384a', rootLight: '#3f5b6c', moss: '#335a68', mossDeep: '#1c3440', rust: '#2f4a63', bandage: '#8da4b3', ink: '#04070f'
  },
  moods: { moods: { still, calm }, stops: [[0, 'still'], [0.2, 'still'], [1, 'calm']] }
};
