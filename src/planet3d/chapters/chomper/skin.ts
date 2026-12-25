import type { Mood } from '../../content/worldConfig';
import type { MoodTrack } from '../../contracts';

/** The forest's far shore: still and nearly dark, and dawn as the notes come back. */
const still: Mood = {
  skyTop: '#030817', skyMid: '#0d1d3a', skyLow: '#1f3a5a', skyGlow: '#335a6c', cloud: '#2a4a68',
  key: '#b4cfe2', keyIntensity: 0.85, rim: '#86b4c8', rimIntensity: 0.8,
  fillSky: '#3a5c78', fillGround: '#141f33', atmosphere: '#4d79a8', moon: '#8fa6bd', stars: 0.75,
  shadowTint: '#eaf2ff', lightTint: '#fbfdff'
};
const listening: Mood = {
  skyTop: '#0c1636', skyMid: '#26386c', skyLow: '#5a5f93', skyGlow: '#8a86a8', cloud: '#7a82b4',
  key: '#cddcea', keyIntensity: 0.92, rim: '#b7a8cf', rimIntensity: 0.9,
  fillSky: '#4d668e', fillGround: '#1f2843', atmosphere: '#7a86b8', moon: '#a9b4cc', stars: 0.5,
  shadowTint: '#efeeff', lightTint: '#fffaf6'
};
const dawn: Mood = {
  skyTop: '#28417f', skyMid: '#8a78ae', skyLow: '#f0a487', skyGlow: '#ffd092', cloud: '#ffc6a4',
  key: '#fff0dc', keyIntensity: 1.02, rim: '#ffbe86', rimIntensity: 1.0,
  fillSky: '#7488b0', fillGround: '#4a3f58', atmosphere: '#ffc79c', moon: '#ffe6c8', stars: 0.12,
  shadowTint: '#f6efff', lightTint: '#fff8ee'
};

export const moods: MoodTrack = { moods: { still, listening, dawn }, stops: [[0, 'still'], [0.5, 'listening'], [1, 'dawn']] };
