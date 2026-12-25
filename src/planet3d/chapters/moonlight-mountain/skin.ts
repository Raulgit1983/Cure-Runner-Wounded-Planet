import type { Mood } from '../../content/worldConfig';
import type { PlanetSkin } from '../../world/planetWorld';

/**
 * Placeholder: the first world's ball in slate and moonlight. The three moods
 * are the final ones of the art direction and can stay.
 */
const sleeping: Mood = {
  skyTop: '#1b2e31', skyMid: '#395054', skyLow: '#577475', skyGlow: '#728f8c', cloud: '#7ea29f',
  key: '#d6e6e2', keyIntensity: 0.9, rim: '#e8ddc9', rimIntensity: 0.7,
  fillSky: '#64817f', fillGround: '#1b2e31', atmosphere: '#8fc4c0', moon: '#fbfff6', stars: 0.8,
  shadowTint: '#ecfffa', lightTint: '#fffdf2'
};
const waking: Mood = {
  ...sleeping,
  skyTop: '#21405a', skyMid: '#3f6f7c', skyLow: '#7ea29f', skyGlow: '#c1dedb', cloud: '#b5d3cd',
  key: '#e4f4ee', keyIntensity: 0.95, rimIntensity: 0.9, fillSky: '#7ea29f', fillGround: '#2d3d43', stars: 0.6
};
const awake: Mood = {
  ...waking,
  skyTop: '#3a3f7a', skyMid: '#5f6fae', skyLow: '#adb8dd', skyGlow: '#e8ddc9', cloud: '#d5d6ec',
  key: '#fff6e2', keyIntensity: 1, rimIntensity: 1.1, fillSky: '#92a6d0', fillGround: '#45466a', atmosphere: '#c3cff2', stars: 0.45
};

export const skin: PlanetSkin = {
  palette: {
    panel: '#6f949c', panelDeep: '#35454b', panelAwake: '#9cc9cf', strut: '#c4d6d6', hub: '#93b1b6', core: '#8ff0cf',
    root: '#496769', rootLight: '#88ada9', moss: '#6fa3ad', mossDeep: '#3f585c', rust: '#4a6b7c', bandage: '#cfdcd8', ink: '#1b2e31'
  },
  moods: { moods: { sleeping, waking, awake }, stops: [[0, 'sleeping'], [0.12, 'sleeping'], [0.5, 'waking'], [0.88, 'awake'], [1, 'awake']] }
};
