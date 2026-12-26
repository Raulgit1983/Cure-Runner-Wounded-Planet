import type { Palette } from '../palette';

/**
 * C. Players and machines in one band, neither above the other: an engineer's
 * own path, his numbers rebuilt with instruments that breathe. Every note of the
 * tune is reed and bar at once; the world answers with one reed that takes air,
 * and something small and hard is struck beside it.
 */
export const planetC: Palette = {
  volume: 0.75,
  trim: -0.1,
  space: {
    room: 'walls',
    echo: { beats: 0.75, again: 0.22, tone: 1800 },
    far: { beats: 1.5, again: 0.38, tone: 2400 }
  },
  loose: { level: 0.1, late: 7 },

  lead: [
    { plays: 'clarinet', level: 0.32, force: [0.5, 0.8], dark: [1000, 6500], eq: [[340, -7.5, 0.7], [1300, 5, 0.7]], body: { rest: 0.245, settle: 49, attack: 18 }, send: { room: 0.1 } },
    // The bar is struck and touched at once, so that it withdraws with the reed.
    { plays: 'vibraphone', level: 0.22, touched: { rest: 0.55, settle: 60 }, force: 0.55, dark: [1300, 9000], eq: [[340, -6, 0.7], [1300, 2, 0.7]], send: { room: 0.1 } },
    // An engineer's strike: the octave, never longer than the note, and a flash.
    { plays: 'tones', level: 0.34, tones: [[2, 0.28, 3, 300], [5.4, 0.095, 1, 50]], send: { room: 0.1, echo: 0.105, when: 'end' } },
    { plays: 'air', level: 0.36, air: [3100, 0.87, 0.091, 9, 280], send: { room: 0.1 } },
    { plays: 'celesta', level: 0.065, octave: 1, pan: 0.12, rings: 400, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.1, echo: 0.105, when: 'end' } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.045, pan: -0.65, force: 0.25, dark: 1200, body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.1 } },
    {
      plays: 'clarinet', only: 'alone', level: 0.052, pan: -0.37,
      partials: [1, 0.115, 0.32, 0.045, 0.15, 0.025, 0.062, 0.015, 0.025],
      body: { rest: 0.53, settle: 100, attack: 58, bright: [9, 5.2] },
      breath: { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.18, 45] }, send: { room: 0.1 }
    }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.14, force: 0.4, dark: 600, body: { rest: 0.32, settle: 185, attack: 24 }, send: { room: 0.05 } },
    { plays: 'sub', level: 0.14, dark: 400, body: { rest: 0.32, settle: 185 } },
    { plays: 'cello', only: 'long', octave: 1, level: 0.06, force: 0.3, dark: 750, light: [[0.3, 0], [0.6, 1]], body: { rest: 0.6, settle: 250, attack: 90 }, send: { room: 0.1 } }
  ],
  figure: [
    // A round body, a point of metal and the contact, as he tried them. In the run it is quieter.
    { plays: 'tones', level: 0.042, tones: [[1, 1, 6, 235], [4.07, 0.148, 2, 90]], pan: 0.55, send: { room: 0.1 }, answers: 6 },
    { plays: 'air', level: 0.042, air: [2650, 1.15, 0.2, 2, 40], pan: 0.55, answers: 6 }
  ],
  bell: [
    { plays: 'celesta', level: 0.095, rings: 900, pan: 0.5, force: 0.45, send: { room: 0.1, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.68, light: [[0, 0.23], [1, 1]], opens: 145, closes: 20, tone: [320, 1400, 1.3], eq: [[350, -7, 0.8], [900, -8, 0.6]], send: { room: 0.15 } },
    { plays: 'analogue', level: 0.23, light: [[0, 1], [1, 0.4]], opens: 145, closes: 20, tone: [240, 800, 1.3], eq: [[170, -4, 0.8], [350, -5, 0.8], [900, -4, 0.6]], seats: [0, 0.9, -0.9], send: { room: 0.1 } }
  ],
  dips: { by: 1.5, back: 240 },
  // His numbers, at every answer. The skin of the heart and the shaker stay as they are.
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.15, answers: -9 },
    { plays: 'drumSkin', level: 0.44, dark: 500, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.05 } }
  ],
  shake: [
    { plays: 'shaker', level: 0.17, pan: 0.5, dark: [4200, 14000], light: [[0, 0.35], [1, 1]], send: { room: 0.1 } },
    // The machine half: a tooth on every step, one side and the other.
    { plays: 'air', level: 0.06, air: [4200, 5, 1, 1, 22], light: [[0.3, 0], [0.8, 1]], pan: 0.65, swings: true }
  ],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.12 } },
    { plays: 'brush', level: 0.14, pan: 0.4, light: [[0.4, 0], [0.8, 1]], send: { room: 0.1 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.1 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.1 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.08, echo: 0.15 } }],
  found: [
    { plays: 'celesta', level: 0.08, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.12, far: 0.28 } },
    { plays: 'bell', keys: [0], octave: -2, level: 0.08, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  exit: { layer: { plays: 'vibraphone', level: 0.2, pan: 0.1, force: 0.45, send: { hall: 0.28 } }, after: 1200, cuts: true },
  beds: []
};
