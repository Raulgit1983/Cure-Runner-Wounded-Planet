import type { Mood } from '../../content/worldConfig';
import type { PlanetSkin } from '../../world/planetWorld';

/**
 * Placeholder: the first world's ball in earth and pine. The three moods are
 * the final ones of the art direction and can stay.
 */
const asleep: Mood = {
  skyTop: '#030e27', skyMid: '#08152e', skyLow: '#0f1f39', skyGlow: '#294449', cloud: '#294449',
  key: '#a9c4d8', keyIntensity: 0.75, rim: '#5d7375', rimIntensity: 0.7,
  fillSky: '#2c4a5c', fillGround: '#131b2c', atmosphere: '#3f8078', moon: '#c9d8d4', stars: 0.5,
  shadowTint: '#e9f4ff', lightTint: '#f6fff8'
};
const listening: Mood = {
  ...asleep,
  skyTop: '#08152e', skyMid: '#0f2a4a', skyLow: '#1f4a5e', skyGlow: '#3f7a72', cloud: '#3f7a72',
  key: '#b9dcd8', keyIntensity: 0.85, rim: '#79c0a8', rimIntensity: 0.8, fillSky: '#3a6a70', fillGround: '#1a2a38'
};
const awake: Mood = {
  ...listening,
  skyTop: '#132a5c', skyMid: '#1f4d78', skyLow: '#3f8a8a', skyGlow: '#ffb070', cloud: '#5f9c96',
  key: '#dff0dc', keyIntensity: 0.95, rim: '#ffbe86', rimIntensity: 0.95, fillSky: '#4f8a86', fillGround: '#33304a', atmosphere: '#8ff0cf'
};

export const skin: PlanetSkin = {
  palette: {
    panel: '#4f7a72', panelDeep: '#2a4a52', panelAwake: '#6fa08c', strut: '#8a7060', hub: '#6b5650', core: '#8ff0cf',
    root: '#4a3a34', rootLight: '#7a5f66', moss: '#4f9189', mossDeep: '#1f4a4a', rust: '#6b3d1c', bandage: '#a99a86', ink: '#080d16'
  },
  moods: { moods: { asleep, listening, awake }, stops: [[0, 'asleep'], [0.12, 'asleep'], [0.5, 'listening'], [0.88, 'awake'], [1, 'awake']] }
};
