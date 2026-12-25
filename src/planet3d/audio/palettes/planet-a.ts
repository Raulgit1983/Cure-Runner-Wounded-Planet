import type { Palette } from '../palette';

/**
 * A. A small chamber band in a wooden cabin: reeds, strings, a harp, a drum of
 * skin. The only machine is a tape that repeats the end of each phrase.
 */
export const planetA: Palette = {
  volume: 1,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.22, tone: 1800, wow: 0.0005 },
    far: { beats: 1.5, again: 0.36, tone: 2600, wow: 0.0005 }
  },
  loose: { level: 0.1, late: 8 },

  lead: [
    // The reed sings the written value; a finger on wood says when it began.
    { plays: 'clarinet', level: 0.3, force: [0.5, 0.74], body: { rest: 0.4, settle: 65 }, send: { room: 0.2 } },
    { plays: 'kalimba', level: 0.11, rings: 220, force: 0.45, send: { room: 0.1, echo: 0.105, when: 'end' } },
    // Dawn: somebody joins an octave above.
    { plays: 'flute', level: 0.05, octave: 1, pan: 0.12, light: [[0.5, 0], [0.75, 1]], body: { rest: 0.4, settle: 70, attack: 30 }, send: { room: 0.3 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.06, pan: -0.28, force: 0.3, body: { rest: 0.6, settle: 120, attack: 42, trembles: 410 }, send: { room: 0.3 } },
    { plays: 'piano', only: 'alone', level: 0.075, pan: -0.24, force: 0.5, send: { room: 0.3, echo: 0.12 } },
    { plays: 'clarinet', only: 'alone', level: 0.022, pan: -0.24, force: 0.3, body: { rest: 0.6, settle: 120, attack: 18 }, send: { room: 0.35 } }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.17, force: 0.55, body: { rest: 0.42, settle: 185, attack: 24 }, send: { room: 0.1 } },
    { plays: 'pizzicato', only: 'bar', level: 0.13, rings: 700, force: 0.5, send: { room: 0.12 } }
  ],
  figure: [
    { plays: 'harp', level: 0.05, rings: 800, pan: 0.34, swings: true, force: 0.4, send: { room: 0.25, echo: 0.25 } }
  ],
  bell: [
    { plays: 'vibraphone', level: 0.07, rings: 1700, pan: 0.3, force: 0.4, send: { room: 0.25, hall: 0.08, far: 0.3 } },
    { plays: 'glockenspiel', level: 0.016, rings: 1500, pan: 0.36, force: 0.3, light: [[0.6, 0], [0.85, 1]], send: { hall: 0.12, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.11, light: [[0, 0.7], [1, 1]], opens: 145, closes: 20, tone: [700, 3800, 1.3], send: { room: 0.2 } },
    { plays: 'cello', voices: [0], level: 0.05, pan: -0.14, force: 0.35, light: [[0.2, 0], [0.5, 1]], body: { rest: 0.75, settle: 250, attack: 140 }, send: { room: 0.2 } }
  ],
  dips: { by: 1.5, back: 260 },

  heart: [{ plays: 'frameDrum', level: 0.34, eq: [[330, -1.7, 0.9]], send: { room: 0.1 } }],
  shake: [{ plays: 'shaker', level: 0.075, pan: 0.3, send: { room: 0.2 } }],
  knock: [
    { plays: 'knock', level: 0.1, pan: -0.2, send: { room: 0.25 } },
    { plays: 'brush', level: 0.06, pan: 0.22, send: { room: 0.2 } }
  ],
  swell: [{ plays: 'swell', level: 0.12, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.2 } }],
  found: [
    { plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.25, far: 0.25 } },
    { plays: 'glockenspiel', level: 0.03, rings: 1200, pan: -0.2, force: 0.35, send: { hall: 0.12, far: 0.25 } }
  ],
  beds: [{ plays: 'dust', level: 0.01, dark: 3200, send: { room: 0.25 } }]
};
