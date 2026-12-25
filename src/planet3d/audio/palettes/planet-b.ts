import type { Palette } from '../palette';

/**
 * B. A toy of steel tongues beside a tape machine, under a big sky: the first
 * song of the planet made of real things. The tine is the note; a reed behind
 * it, hardly there, keeps its value.
 */
export const planetB: Palette = {
  volume: 1,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.26, tone: 2000, wow: 0.0009 },
    far: { beats: 1.5, again: 0.4, tone: 2400, wow: 0.0009 }
  },
  loose: { level: 0.08, late: 6 },

  lead: [
    // The pluck of the first planet: the tone, its twelfth, its octave and a flash of metal.
    {
      plays: 'tones', level: 0.27, tones: [[1, 1, 4, 620], [2, 0.28, 3, 300], [3, 0.11, 3, 260], [5.4, 0.1, 1, 50]],
      send: { room: 0.1, echo: 0.26 }
    },
    { plays: 'musicBox', level: 0.05, octave: 1, rings: 420, force: 0.4, send: { room: 0.1, echo: 0.2 } },
    { plays: 'clarinet', level: 0.085, force: 0.35, body: { rest: 0.4, settle: 45 }, send: { room: 0.2 } },
    // The octave climbs in with the light.
    { plays: 'celesta', level: 0.05, octave: 1, pan: 0.12, rings: 700, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.15, echo: 0.25 } }
  ],
  memory: [
    { plays: 'vibraphone', only: 'shadow', level: 0.055, pan: -0.28, rings: 1200, force: 0.3, send: { room: 0.25 } },
    { plays: 'celesta', only: 'alone', level: 0.065, pan: -0.24, force: 0.5, send: { room: 0.2, echo: 0.22 } },
    { plays: 'clarinet', only: 'alone', level: 0.018, pan: -0.24, force: 0.3, body: { rest: 0.5, settle: 90, attack: 18 }, send: { room: 0.3 } }
  ],
  bass: [
    { plays: 'sub', level: 0.2, body: { rest: 0.4, settle: 185 } },
    { plays: 'pizzicato', only: 'bar', level: 0.11, rings: 600, force: 0.45, send: { room: 0.1 } }
  ],
  figure: [
    { plays: 'musicBox', level: 0.03, octave: 1, rings: 500, pan: 0.34, swings: true, force: 0.35, send: { echo: 0.35 } }
  ],
  bell: [
    { plays: 'glockenspiel', level: 0.03, rings: 1800, pan: 0.32, force: 0.35, send: { hall: 0.12, far: 0.35 } },
    { plays: 'celesta', level: 0.04, rings: 1500, pan: 0.3, force: 0.4, send: { room: 0.2, far: 0.3 } }
  ],
  pad: [
    { plays: 'analogue', level: 0.1, light: [[0, 0.8], [1, 1]], opens: 145, closes: 20, tone: [420, 2200, 1.3], seats: [-0.18, 0.21, -0.06], send: { room: 0.15 } },
    { plays: 'organ', voices: [1, 2], level: 0.012, pan: 0.1, light: [[0.35, 0], [0.7, 1]], send: { room: 0.25 } }
  ],
  dips: { by: 1.5, back: 220 },

  heart: [{ plays: 'frameDrum', level: 0.34, eq: [[330, -1.7, 0.9]], send: { room: 0.06 } }],
  shake: [
    { plays: 'shaker', level: 0.05, pan: 0.3, send: { room: 0.12 } },
    // The works of the toy: one tooth on each side.
    { plays: 'air', level: 0.03, air: [6800, 2.5, 1, 1, 16], pan: 0.4, swings: true }
  ],
  knock: [{ plays: 'knock', level: 0.09, pan: -0.2, send: { room: 0.2 } }],
  swell: [{ plays: 'swell', level: 0.12, send: { room: 0.15, echo: 0.1 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.1, echo: 0.2 } }],
  found: [
    { plays: 'glockenspiel', level: 0.05, rings: 1500, pan: 0.2, force: 0.4, send: { hall: 0.12, far: 0.3 } },
    // The deep bell only where its own third belongs to the song.
    { plays: 'bell', keys: [0], octave: -2, level: 0.09, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  beds: [{ plays: 'dust', level: 0.018, dark: 4500, send: { room: 0.15 } }]
};
