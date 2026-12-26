import type { Palette } from '../palette';

/**
 * B. A toy of steel tongues beside a tape machine, under a big sky: the first
 * song of the planet made of real things. The tine is the note; a reed behind
 * it, hardly there, keeps its value.
 */
export const planetB: Palette = {
  volume: 0.62,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.26, tone: 2000, wow: 0.0009 },
    far: { beats: 1.5, again: 0.4, tone: 2400, wow: 0.0009 }
  },
  loose: { level: 0.08, late: 6 },

  lead: [
    // The pluck of the first planet: the tone, its octave, its twelfth and a flash of metal.
    {
      plays: 'tones', level: 0.38, tones: [[1, 1, 4, 560], [2, 0.28, 3, 300], [3, 0.14, 3, 260], [5.4, 0.16, 1, 60]],
      dark: [1500, 9000], eq: [[340, -5, 0.7], [1400, 5, 0.6]], send: { room: 0.14, echo: 0.24 }
    },
    { plays: 'musicBox', level: 0.13, octave: 1, rings: 360, force: 0.5, light: [[0, 0.45], [1, 1]], dark: [2600, 14000], send: { room: 0.1, echo: 0.2 } },
    { plays: 'clarinet', level: 0.16, force: 0.35, dark: 1700, eq: [[340, -4, 0.7]], body: { rest: 0.2, settle: 45 }, send: { room: 0.2 } },
    // The octave climbs in with the light.
    { plays: 'celesta', level: 0.11, octave: 1, pan: 0.12, rings: 500, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.15, echo: 0.25 } }
  ],
  memory: [
    { plays: 'vibraphone', only: 'shadow', level: 0.045, pan: -0.45, rings: 900, force: 0.3, send: { room: 0.25 } },
    { plays: 'celesta', only: 'alone', level: 0.06, pan: -0.4, force: 0.5, send: { room: 0.2, echo: 0.22 } },
    { plays: 'clarinet', only: 'alone', level: 0.018, pan: -0.4, force: 0.3, body: { rest: 0.5, settle: 90, attack: 18 }, send: { room: 0.3 } }
  ],
  bass: [
    { plays: 'sub', level: 0.18, dark: 400, eq: [[340, -2, 0.8]], body: { rest: 0.4, settle: 185 } },
    { plays: 'pizzicato', only: 'bar', level: 0.12, rings: 600, force: 0.3, dark: 900, send: { room: 0.1 } }
  ],
  figure: [
    { plays: 'musicBox', level: 0.045, octave: 1, rings: 340, pan: 0.7, swings: true, force: 0.35, light: [[0, 0.6], [1, 1]], send: { echo: 0.35 } }
  ],
  bell: [
    { plays: 'glockenspiel', level: 0.045, rings: 1000, pan: 0.55, force: 0.35, send: { hall: 0.12, far: 0.35 } },
    { plays: 'celesta', level: 0.07, rings: 700, pan: 0.5, odds: 0.3, force: 0.4, send: { room: 0.2, far: 0.3 } }
  ],
  pad: [
    { plays: 'analogue', level: 0.24, light: [[0, 0.75], [1, 1]], opens: 145, closes: 20, tone: [240, 1000, 1.3], eq: [[350, -3, 0.8], [900, -6, 0.6]], seats: [0, 0.75, -0.7], send: { room: 0.25 } },
    { plays: 'organ', voices: [2], level: 0.028, pan: 0.45, dark: 1200, light: [[0.35, 0], [0.7, 1]], send: { room: 0.25 } }
  ],
  dips: { by: 1.5, back: 220 },

  heart: [{ plays: 'frameDrum', level: 0.6, dark: 450, eq: [[330, -4, 0.9]], send: { room: 0.06 } }],
  shake: [
    { plays: 'shaker', level: 0.16, pan: 0.5, light: [[0, 0.5], [1, 1]], send: { room: 0.12 } },
    // The works of the toy: one tooth on each side.
    { plays: 'air', level: 0.08, air: [6800, 2.5, 1, 1, 16], odds: 0.75, pan: 0.6, swings: true }
  ],
  knock: [{ plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.2 } }],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.15, echo: 0.1 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.1, echo: 0.2 } }],
  found: [
    { plays: 'glockenspiel', level: 0.05, rings: 1500, pan: 0.2, force: 0.4, send: { hall: 0.12, far: 0.3 } },
    // The deep bell only where its own third belongs to the song.
    { plays: 'bell', keys: [0], octave: -2, level: 0.09, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  beds: [{ plays: 'dust', level: 0.03, dark: 4500, send: { room: 0.15 } }]
};
