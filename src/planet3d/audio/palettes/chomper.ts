import type { Palette } from '../palette';

/** The encounter: a low reed against soft horns in the dark, and a bell far below. A first draft. */
export const chomper: Palette = {
  volume: 0.66,
  warm: true,
  space: {
    room: 'workshop',
    echo: { beats: 0.75, again: 0.22, tone: 1600, wow: 0.0006 },
    far: { beats: 1.5, again: 0.36, tone: 2000, wow: 0.0006 }
  },
  loose: { level: 0.08, late: 6 },
  lead: [
    { plays: 'bassClarinet', level: 0.3, force: [0.6, 0.85], body: { rest: 0.4, settle: 60 }, send: { room: 0.15 } },
    { plays: 'marimba', level: 0.11, rings: 260, force: 0.5, send: { room: 0.12, echo: 0.12, when: 'long' } },
    { plays: 'clarinet', level: 0.05, octave: 1, pan: 0.12, force: 0.4, body: { rest: 0.35, settle: 60 }, light: [[0.4, 0], [0.7, 1]], send: { room: 0.2 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.05, pan: -0.28, force: 0.3, body: { rest: 0.6, settle: 120, attack: 42, trembles: 410 }, send: { room: 0.25 } },
    { plays: 'piano', only: 'alone', level: 0.075, pan: -0.24, force: 0.5, send: { room: 0.25, echo: 0.12 } }
  ],
  bass: [
    { plays: 'sub', level: 0.2, body: { rest: 0.4, settle: 185 } },
    { plays: 'cello', level: 0.08, octave: 1, force: 0.45, body: { rest: 0.45, settle: 200, attack: 30 }, send: { room: 0.12 } }
  ],
  figure: [{ plays: 'pizzicato', level: 0.05, rings: 380, pan: -0.34, swings: true, force: 0.4, send: { room: 0.2, echo: 0.2 } }],
  bell: [{ plays: 'bell', third: 'minor', level: 0.06, octave: -2, rings: 2600, pan: 0.22, force: 0.45, send: { hall: 0.15, far: 0.2 } }],
  pad: [
    { plays: 'brass', voices: [1], level: 0.05, force: 0.35, body: { rest: 0.75, settle: 300, attack: 160 }, send: { room: 0.2 } },
    { plays: 'analogue', level: 0.2, light: [[0, 1], [1, 0.7]], opens: 145, closes: 20, tone: [280, 1000, 1.3], eq: [[350, -4, 0.8]], seats: [0, 0.6, -0.6] }
  ],
  dips: { by: 1.5, back: 240 },
  heart: [{ plays: 'frameDrum', level: 0.55, dark: 500, eq: [[330, -4, 0.9]], send: { room: 0.1 } }],
  shake: [{ plays: 'shaker', level: 0.06, pan: 0.3, send: { room: 0.15 } }],
  knock: [{ plays: 'knock', level: 0.1, pan: -0.2, send: { room: 0.25 } }],
  swell: [{ plays: 'swell', level: 0.13, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.32, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.2 } }],
  found: [{ plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.2, far: 0.28 } }],
  beds: [{ plays: 'dust', level: 0.012, dark: 3000, send: { room: 0.2 } }]
};
