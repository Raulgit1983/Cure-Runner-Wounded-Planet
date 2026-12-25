import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import type { MoodTrack } from '../../contracts';
import type { Mood } from '../../content/worldConfig';

/**
 * The colours of Moonlight Mountain. Asleep it is the teal night of the painted
 * plate; awake it becomes the violet of the one Mateo coloured himself.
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

export const moods: MoodTrack = {
  moods: { sleeping, waking, awake },
  stops: [[0, 'sleeping'], [0.12, 'sleeping'], [0.5, 'waking'], [0.88, 'awake'], [1, 'awake']]
};

export const palette = {
  /** Pencil line around everything in this world. */
  ink: '#16232a',
  /** The plates he runs on, and the dark between them. */
  slate: ['#35454b', '#3b4d53', '#304046', '#3f5358', '#33464f'],
  slateEdge: '#5d7a7e',
  slateDark: '#1b2e31',
  /** Faces of the mountain, from the painted plate. */
  rock: ['#3f585c', '#2d3d43', '#243a3f', '#496769', '#35454b'],
  ridge: '#e8ddc9',
  /** Crystals: lilac and blue mirrors, mint and ice on their cut edges. */
  mirror: ['#9fb8d6', '#aebbe0', '#93b9cc', '#b3c9e4'],
  cut: ['#a9d9bd', '#8fc4b0', '#dff3f1', '#88ada9', '#b7e6d2'],
  /** Light that wakes inside them. */
  core: '#8ff0cf',
  moon: '#fff1d2'
} as const;

/** What the mirrors show of whoever runs past: his body colour. */
export const heroTint: Record<PlayableCharacterId, string> = {
  hero: '#e8604f',
  devi: '#f34533',
  lovu: '#fa9f0b',
  divu: '#df3467'
};
/** And how long his horns are: Devi's are the great ones, Divu's two small points. */
export const heroHorn: Record<PlayableCharacterId, number> = { hero: 0.62, devi: 1, lovu: 0.72, divu: 0.42 };
