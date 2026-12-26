import type { PlayableCharacterId } from '@/game/content/playableCharacters';
import type { MoodTrack } from '../../contracts';
import type { Mood } from '../../content/worldConfig';

/**
 * The colours of Moonlight Mountain: the sheet Mateo coloured himself. Blue and
 * violet pencil over the whole sky and the mountain, pale lilac crystals, and
 * green only on their edges. Asleep it is the same night, with less light.
 */
const sleeping: Mood = {
  skyTop: '#232c5c', skyMid: '#3c4f86', skyLow: '#6680ac', skyGlow: '#8a9cc8', cloud: '#8a86c4',
  key: '#d6e0f2', keyIntensity: 0.9, rim: '#e8ddc9', rimIntensity: 0.7,
  fillSky: '#6275a4', fillGround: '#1c2446', atmosphere: '#93a6de', moon: '#fbfff6', stars: 0.8,
  shadowTint: '#f0f1ff', lightTint: '#fffdf4'
};
const waking: Mood = {
  ...sleeping,
  skyTop: '#2b3470', skyMid: '#4a5ea2', skyLow: '#8093c8', skyGlow: '#c0c9ec', cloud: '#a29cda',
  key: '#e6edfa', keyIntensity: 0.95, rimIntensity: 0.9, fillSky: '#8093c4', fillGround: '#2e355e', stars: 0.6
};
const awake: Mood = {
  ...waking,
  skyTop: '#38357c', skyMid: '#5558a8', skyLow: '#8c8ed0', skyGlow: '#dcc8dc', cloud: '#bcb4e6',
  key: '#fff6e2', keyIntensity: 1, rimIntensity: 1.1, fillSky: '#8c98d0', fillGround: '#40406e', atmosphere: '#b9bff0', stars: 0.45
};

export const moods: MoodTrack = {
  moods: { sleeping, waking, awake },
  stops: [[0, 'sleeping'], [0.12, 'sleeping'], [0.5, 'waking'], [0.88, 'awake'], [1, 'awake']]
};

export const palette = {
  /** Pencil line around everything in this world. */
  ink: '#151a30',
  /** The plates he runs on, and the dark between them. */
  slate: ['#374262', '#3d4a6c', '#333c5c', '#424d74', '#383f66'],
  slateEdge: '#6a78a4',
  slateDark: '#1a2140',
  /** Faces of the mountain: blue on one side, violet on the other. */
  rock: ['#475582', '#3b3a66', '#323b60', '#515c8c', '#474574'],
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
/** And their colour: only Devi's are red, like himself. */
export const heroHornTint: Record<PlayableCharacterId, string> = { hero: '#c3d10f', devi: '#e8604a', lovu: '#c3d10f', divu: '#c3d10f' };
