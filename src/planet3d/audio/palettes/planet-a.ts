import type { Palette } from '../palette';

/**
 * A. A small chamber band in a wooden cabin: reeds, strings, a harp, a drum of
 * skin. The only machine is a tape that repeats the end of each phrase.
 */
export const planetA: Palette = {
  volume: 0.472,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.22, tone: 1800, wow: 0.0005 },
    far: { beats: 1.5, again: 0.36, tone: 2600, wow: 0.0005 }
  },
  loose: { level: 0.1, late: 8 },

  lead: [
    // The reed sings the written value; a finger on wood says when it began.
    { plays: 'clarinet', level: 0.33, force: [0.55, 0.85], dark: [1500, 6000], eq: [[340, -5, 0.7], [1300, 5, 0.7]], body: { rest: 0.42, settle: 65, attack: 15 }, send: { room: 0.22 } },
    { plays: 'kalimba', level: 0.2, rings: 220, force: 0.5, dark: [2600, 9000], eq: [[340, -4, 0.7]], send: { room: 0.12, echo: 0.105, when: 'end' } },
    // Dawn: somebody joins an octave above.
    { plays: 'flute', level: 0.075, octave: 1, pan: 0.12, light: [[0.4, 0], [0.75, 1]], body: { rest: 0.42, settle: 65, attack: 20 }, send: { room: 0.3 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.04, pan: -0.5, force: 0.25, dark: 1200, eq: [[340, -3, 0.8]], body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, send: { room: 0.3 } },
    { plays: 'piano', only: 'alone', level: 0.07, pan: -0.4, force: 0.5, send: { room: 0.3, echo: 0.12 } },
    { plays: 'clarinet', only: 'alone', level: 0.02, pan: -0.4, force: 0.3, body: { rest: 0.6, settle: 120, attack: 18 }, send: { room: 0.35 } }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.19, force: 0.45, dark: 650, body: { rest: 0.4, settle: 185, attack: 24 }, send: { room: 0.1 } },
    { plays: 'pizzicato', only: 'bar', level: 0.19, rings: 700, force: 0.4, dark: 1000, send: { room: 0.12 } }
  ],
  figure: [
    { plays: 'harp', level: 0.05, rings: 600, pan: 0.7, swings: true, force: 0.45, light: [[0, 0.7], [1, 1]], dark: [1400, 5000], eq: [[350, -3, 0.7]], send: { room: 0.3, echo: 0.25 } }
  ],
  bell: [
    { plays: 'vibraphone', level: 0.08, rings: 1000, pan: 0.5, force: 0.4, send: { room: 0.25, hall: 0.08, far: 0.3 } },
    { plays: 'glockenspiel', level: 0.03, rings: 700, pan: 0.6, force: 0.35, odds: 0.3, light: [[0.5, 0], [0.8, 1]], send: { hall: 0.12, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.76, light: [[0, 0.55], [1, 1]], opens: 145, closes: 20, tone: [340, 1300, 1.3], eq: [[350, -6, 0.8], [900, -8, 0.6]], send: { room: 0.3 } },
    { plays: 'cello', voices: [0], level: 0.13, pan: -0.2, force: 0.3, dark: 500, light: [[0.2, 0], [0.5, 1]], body: { rest: 0.75, settle: 250, attack: 140 }, send: { room: 0.2 } }
  ],
  dips: { by: 1.5, back: 260 },

  heart: [{ plays: 'frameDrum', level: 0.64, dark: 500, eq: [[330, -5, 0.9]], send: { room: 0.1 } }],
  shake: [{ plays: 'shaker', level: 0.2, pan: 0.5, light: [[0, 0.5], [1, 1]], send: { room: 0.2 } }],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.25 } },
    { plays: 'brush', level: 0.15, pan: 0.4, send: { room: 0.2 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.2 } }],
  found: [
    { plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.25, far: 0.25 } },
    { plays: 'glockenspiel', level: 0.03, rings: 1200, pan: -0.2, force: 0.35, send: { hall: 0.12, far: 0.25 } }
  ],
  beds: [{ plays: 'dust', level: 0.03, dark: 3200, send: { room: 0.25 } }]
};
