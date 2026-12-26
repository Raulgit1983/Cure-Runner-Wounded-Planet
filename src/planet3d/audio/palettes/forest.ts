import type { Palette } from '../palette';

/** The forest: wood that is struck and a low reed in the dark, dry, close. A first draft. */
export const forest: Palette = {
  volume: 0.68,
  warm: true,
  space: {
    room: 'workshop',
    echo: { beats: 0.75, again: 0.2, tone: 1500, wow: 0.0006 },
    far: { beats: 1.5, again: 0.36, tone: 2000, wow: 0.0006 }
  },
  loose: { level: 0.1, late: 7 },
  lead: [
    { plays: 'marimba', level: 0.22, force: 0.55, eq: [[340, -4, 0.7], [1300, 4, 0.7]], send: { room: 0.15, echo: 0.1, when: 'long' } },
    { plays: 'bassClarinet', level: 0.2, force: [0.5, 0.75], eq: [[340, -4, 0.7], [1300, 4, 0.7]], body: { rest: 0.36, settle: 55 }, send: { room: 0.15 } },
    // The key of the reed: it says where each small note begins.
    { plays: 'air', level: 0.26, air: [2200, 1.1, 0.055, 2, 25] },
    { plays: 'kalimba', level: 0.04, octave: 1, pan: 0.12, rings: 300, force: 0.4, light: [[0.5, 0], [0.8, 1]], send: { room: 0.15 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.05, pan: -0.28, force: 0.3, body: { rest: 0.55, settle: 110, attack: 42, trembles: 410 }, send: { room: 0.25 } },
    { plays: 'piano', only: 'alone', level: 0.075, pan: -0.24, force: 0.5, send: { room: 0.25, echo: 0.12 } }
  ],
  bass: [
    { plays: 'pizzicato', level: 0.16, rings: 900, force: 0.55, send: { room: 0.12 } },
    { plays: 'sub', level: 0.12, body: { rest: 0.35, settle: 185 } }
  ],
  figure: [{ plays: 'kalimba', level: 0.05, rings: 420, pan: -0.36, swings: true, force: 0.35, send: { room: 0.2, echo: 0.2 } }],
  bell: [{ plays: 'vibraphone', level: 0.06, rings: 1700, pan: 0.32, force: 0.4, send: { room: 0.2, far: 0.3 } }],
  pad: [
    { plays: 'strings', level: 0.38, light: [[0, 0.6], [1, 1]], opens: 145, closes: 20, tone: [420, 2000, 1.3], eq: [[350, -5, 0.8], [900, -6, 0.6]], send: { room: 0.2 } },
    { plays: 'cello', voices: [0], level: 0.05, pan: -0.14, force: 0.35, body: { rest: 0.75, settle: 250, attack: 140 }, send: { room: 0.2 } }
  ],
  dips: { by: 1.5, back: 240 },
  heart: [{ plays: 'frameDrum', level: 0.55, dark: 500, eq: [[330, -4, 0.9]], send: { room: 0.1 } }],
  shake: [{ plays: 'shaker', level: 0.13, pan: 0.5, send: { room: 0.15 } }],
  knock: [{ plays: 'knock', level: 0.12, pan: -0.2, send: { room: 0.25 } }],
  swell: [{ plays: 'swell', level: 0.12, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.2 } }],
  found: [{ plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.2, far: 0.28 } }],
  beds: [{ plays: 'forest', level: 0.03, sings: 50, send: { room: 0.2 } }]
};
