import type { Palette } from '../palette';

/**
 * C. Players and machines in one band, neither above the other: every note of
 * the tune is breath and metal at once, and every wooden figure is answered by
 * a small electric pulse from the other side.
 */
export const planetC: Palette = {
  volume: 1,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.22, tone: 1800, wow: 0.0007 },
    far: { beats: 1.5, again: 0.38, tone: 2400, wow: 0.0007 }
  },
  loose: { level: 0.1, late: 7 },

  lead: [
    { plays: 'clarinet', level: 0.24, force: [0.5, 0.78], body: { rest: 0.245, settle: 49 }, send: { room: 0.18 } },
    { plays: 'vibraphone', level: 0.15, rings: 260, force: 0.5, send: { room: 0.1, echo: 0.105, when: 'long' } },
    // An engineer's strike: the octave, never longer than the note, and a flash.
    { plays: 'tones', level: 0.24, tones: [[2, 0.28, 3, 300], [5.4, 0.095, 1, 50]], send: { echo: 0.105, when: 'long' } },
    { plays: 'air', level: 0.24, air: [3100, 0.87, 0.091, 9, 280], send: { room: 0.1 } },
    { plays: 'celesta', level: 0.04, octave: 1, pan: 0.12, rings: 600, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.15, echo: 0.15, when: 'long' } }
  ],
  memory: [
    { plays: 'piano', only: 'shadow', level: 0.07, pan: -0.28, force: 0.3, send: { room: 0.25 } },
    { plays: 'piano', only: 'alone', level: 0.075, pan: -0.24, force: 0.5, send: { room: 0.25, echo: 0.15 } }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.13, force: 0.5, body: { rest: 0.32, settle: 185, attack: 24 }, send: { room: 0.08 } },
    { plays: 'sub', level: 0.13, body: { rest: 0.32, settle: 185 } },
    { plays: 'cello', only: 'long', octave: 1, level: 0.05, force: 0.35, light: [[0.3, 0], [0.6, 1]], body: { rest: 0.6, settle: 250, attack: 90 }, send: { room: 0.2 } }
  ],
  figure: [
    { plays: 'marimba', level: 0.05, rings: 420, pan: -0.36, force: 0.4, send: { room: 0.2, echo: 0.15 } },
    { plays: 'tones', level: 0.022, tones: [[1, 1, 12, 170], [2, 0.35, 8, 110], [3, 0.15, 6, 70]], after: 0.5, pan: 0.42, dark: 1200, send: { echo: 0.35 } }
  ],
  bell: [
    { plays: 'celesta', level: 0.055, rings: 1700, pan: 0.3, force: 0.45, send: { room: 0.2, hall: 0.08, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.1, light: [[0, 0.35], [1, 1]], opens: 145, closes: 20, tone: [700, 3600, 1.3], send: { room: 0.2 } },
    { plays: 'analogue', level: 0.09, light: [[0, 1], [1, 0.4]], opens: 145, closes: 20, tone: [420, 1800, 1.3], seats: [-0.18, 0.21, -0.06], send: { room: 0.1 } }
  ],
  dips: { by: 1.5, back: 240 },

  heart: [{ plays: 'frameDrum', level: 0.34, eq: [[330, -1.7, 0.9]], send: { room: 0.08 } }],
  shake: [
    { plays: 'shaker', level: 0.055, pan: 0.3, send: { room: 0.15 } },
    // Specks of electricity, on some of the steps between.
    { plays: 'air', level: 0.03, air: [4200, 5, 1, 1, 22], odds: 0.4, pan: 0.45, swings: true, send: { echo: 0.3 } }
  ],
  knock: [
    { plays: 'knock', level: 0.09, pan: -0.2, send: { room: 0.22 } },
    { plays: 'brush', level: 0.06, pan: 0.22, send: { room: 0.18 } }
  ],
  swell: [{ plays: 'swell', level: 0.13, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.12, echo: 0.15 } }],
  found: [
    { plays: 'celesta', level: 0.08, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.2, far: 0.28 } },
    { plays: 'bell', keys: [0], octave: -2, level: 0.08, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  beds: [{ plays: 'dust', level: 0.014, dark: 4500, send: { room: 0.15, echo: 0.1 } }]
};
