import type { Palette } from '../palette';

/** The moon: a flute and small bells of glass, high up, with a lot of cold air around. A first draft. */
export const moon: Palette = {
  volume: 0.56,
  warm: true,
  space: {
    room: 'cabin',
    echo: { beats: 0.5, again: 0.24, tone: 2200, wow: 0.0005 },
    far: { beats: 1.5, again: 0.4, tone: 2800, wow: 0.0005 }
  },
  loose: { level: 0.08, late: 7 },
  lead: [
    { plays: 'flute', level: 0.27, force: [0.45, 0.7], body: { rest: 0.38, settle: 60 }, send: { room: 0.2 } },
    { plays: 'celesta', level: 0.12, rings: 500, force: 0.45, send: { room: 0.12, echo: 0.12, when: 'long' } },
    // The glass of the mountain, where the planet has its wood.
    { plays: 'tones', level: 0.27, tones: [[3.98, 0.08, 2, 120]] },
    { plays: 'glockenspiel', level: 0.02, octave: 1, pan: 0.12, rings: 500, force: 0.3, light: [[0.5, 0], [0.8, 1]], send: { hall: 0.1 } }
  ],
  memory: [
    { plays: 'flute', only: 'shadow', level: 0.055, pan: -0.28, force: 0.3, body: { rest: 0.6, settle: 120, attack: 42, trembles: 410 }, send: { room: 0.3 } },
    { plays: 'piano', only: 'alone', level: 0.075, pan: -0.24, force: 0.45, send: { room: 0.3, echo: 0.15 } }
  ],
  bass: [
    { plays: 'sub', level: 0.14, body: { rest: 0.35, settle: 185 } },
    { plays: 'pizzicato', level: 0.1, octave: 1, rings: 700, force: 0.45, send: { room: 0.15 } }
  ],
  figure: [{ plays: 'harp', level: 0.045, rings: 900, pan: 0.36, swings: true, force: 0.35, send: { room: 0.25, echo: 0.2 } }],
  bell: [{ plays: 'glockenspiel', level: 0.035, rings: 1800, pan: 0.32, force: 0.3, send: { hall: 0.15, far: 0.3 } }],
  pad: [
    { plays: 'strings', level: 0.36, light: [[0, 0.6], [1, 1]], opens: 145, closes: 20, tone: [500, 2600, 1.3], eq: [[350, -4, 0.8], [900, -6, 0.6]], send: { room: 0.2, hall: 0.06 } },
    { plays: 'analogue', level: 0.14, light: [[0, 1], [1, 0.5]], opens: 145, closes: 20, tone: [300, 1100, 1.3], eq: [[350, -3, 0.8]], seats: [0, 0.6, -0.6, 0.3] }
  ],
  dips: { by: 1.5, back: 240 },
  heart: [{ plays: 'frameDrum', level: 0.55, dark: 500, eq: [[330, -4, 0.9]], send: { room: 0.1 } }],
  shake: [{ plays: 'shaker', level: 0.12, pan: 0.5, send: { room: 0.2 } }],
  knock: [{ plays: 'brush', level: 0.07, pan: -0.2, send: { room: 0.2 } }],
  swell: [{ plays: 'swell', level: 0.12, send: { room: 0.2, hall: 0.08 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.2 } }],
  found: [{ plays: 'celesta', level: 0.08, rings: 1500, pan: 0.2, force: 0.5, send: { hall: 0.12, far: 0.3 } }],
  beds: [{ plays: 'shore', level: 0.02, sings: 65, send: { hall: 0.1 } }]
};
