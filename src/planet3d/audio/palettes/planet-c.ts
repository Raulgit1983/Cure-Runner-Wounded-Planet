import type { Palette } from '../palette';

/**
 * C. Players and machines in one band, neither above the other: every note of
 * the tune is breath and metal at once, and every wooden figure is answered by
 * a small electric pulse from the other side.
 */
export const planetC: Palette = {
  volume: 0.58,
  space: {
    room: 'cabin',
    echo: { beats: 0.75, again: 0.22, tone: 1800, wow: 0.0007 },
    far: { beats: 1.5, again: 0.38, tone: 2400, wow: 0.0007 }
  },
  loose: { level: 0.1, late: 7 },

  lead: [
    { plays: 'clarinet', level: 0.31, force: [0.5, 0.8], dark: [1500, 6000], eq: [[340, -5, 0.7], [1300, 5, 0.7]], body: { rest: 0.26, settle: 49, attack: 18 }, send: { room: 0.22 } },
    // The bar is struck and touched at once, so that it withdraws with the reed.
    { plays: 'vibraphone', level: 0.21, touched: { rest: 0.32, settle: 60 }, force: 0.55, dark: [2000, 9000], eq: [[340, -4, 0.7]], send: { room: 0.18, echo: 0.105, when: 'long' } },
    // An engineer's strike: the octave, never longer than the note, and a flash.
    { plays: 'tones', level: 0.34, tones: [[2, 0.28, 3, 300], [5.4, 0.095, 1, 50]], send: { echo: 0.105, when: 'long' } },
    { plays: 'air', level: 0.36, air: [3100, 0.87, 0.091, 9, 280], send: { room: 0.1 } },
    { plays: 'celesta', level: 0.065, octave: 1, pan: 0.12, rings: 400, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.15, echo: 0.15, when: 'long' } }
  ],
  memory: [
    { plays: 'piano', only: 'shadow', level: 0.065, pan: -0.5, force: 0.25, send: { room: 0.25 } },
    { plays: 'piano', only: 'alone', level: 0.09, pan: -0.4, force: 0.5, send: { room: 0.25, echo: 0.15 } }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.14, force: 0.4, dark: 600, body: { rest: 0.32, settle: 185, attack: 24 }, send: { room: 0.08 } },
    { plays: 'sub', level: 0.14, dark: 400, body: { rest: 0.32, settle: 185 } },
    { plays: 'cello', only: 'long', octave: 1, level: 0.06, force: 0.3, dark: 750, light: [[0.3, 0], [0.6, 1]], body: { rest: 0.6, settle: 250, attack: 90 }, send: { room: 0.2 } }
  ],
  figure: [
    { plays: 'marimba', level: 0.05, rings: 300, pan: -0.7, force: 0.4, light: [[0, 0.7], [1, 1]], send: { room: 0.2, echo: 0.15 } },
    { plays: 'tones', level: 0.026, tones: [[1, 1, 12, 140], [3, 0.25, 8, 80]], after: 0.5, pan: 0.75, dark: [700, 2600], light: [[0, 0.6], [1, 1]], send: { echo: 0.35 } }
  ],
  bell: [
    { plays: 'celesta', level: 0.095, rings: 900, pan: 0.5, force: 0.45, send: { room: 0.2, hall: 0.08, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.62, light: [[0, 0.3], [1, 1]], opens: 145, closes: 20, tone: [340, 1300, 1.3], eq: [[350, -6, 0.8], [900, -8, 0.6]], send: { room: 0.3 } },
    { plays: 'analogue', level: 0.23, light: [[0, 1], [1, 0.4]], opens: 145, closes: 20, tone: [240, 800, 1.3], eq: [[350, -4, 0.8], [900, -4, 0.6]], seats: [0, 0.75, -0.7], send: { room: 0.2 } }
  ],
  dips: { by: 1.5, back: 240 },

  heart: [{ plays: 'frameDrum', level: 0.62, dark: 500, eq: [[330, -5, 0.9]], send: { room: 0.08 } }],
  shake: [
    { plays: 'shaker', level: 0.17, pan: 0.5, light: [[0, 0.5], [1, 1]], send: { room: 0.15 } },
    // Specks of electricity, on some of the steps between.
    { plays: 'air', level: 0.085, air: [4200, 5, 1, 1, 22], odds: 0.3, pan: 0.65, swings: true, send: { echo: 0.3 } }
  ],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.22 } },
    { plays: 'brush', level: 0.14, pan: 0.4, odds: 0.6, send: { room: 0.18 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.2 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.15 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.12, echo: 0.15 } }],
  found: [
    { plays: 'celesta', level: 0.08, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.2, far: 0.28 } },
    { plays: 'bell', keys: [0], octave: -2, level: 0.08, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  beds: [{ plays: 'dust', level: 0.032, dark: 4500, send: { room: 0.15, echo: 0.1 } }]
};
