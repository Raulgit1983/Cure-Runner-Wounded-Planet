import type { Palette } from '../palette';

/**
 * C. Players and machines in one band, neither above the other: an engineer's
 * own path, his numbers rebuilt with instruments that breathe. Every note of the
 * tune is a bar and an engineer's tones, with a flute that holds them; the world
 * answers with a reed that takes air, and something small and hard is struck
 * beside it.
 */
export const planetC: Palette = {
  volume: 0.75,
  trim: 0.63,
  space: {
    room: 'walls',
    echo: { beats: 0.75, again: 0.22, tone: 1800 },
    far: { beats: 1.5, again: 0.38, tone: 2400 }
  },
  loose: { level: 0.1, late: 7 },

  lead: [
    // The breath in it is a flute: neither the reed of the first band nor the one that answers here.
    {
      plays: 'flute', level: 0.21, force: [0.7, 1], breath: false, dark: [2600, 14000], eq: [[340, -8, 0.7], [1200, 5, 0.7], [2900, 10, 0.8]],
      body: { rest: 0.47, settle: 45, attack: 14, swell: 0.07 }, send: { room: 0.1 }
    },
    // The bar is struck and touched at once, so that it withdraws with the flute.
    { plays: 'vibraphone', level: 0.385, touched: { rest: 0.38, settle: 24 }, force: 0.65, dark: [2400, 10000], eq: [[340, -10, 0.7], [1300, 4, 0.7]], send: { room: 0.1 } },
    // An engineer's strike: the octave, never longer than the note, and a flash.
    { plays: 'tones', level: 0.365, tones: [[2, 0.28, 3, 300], [5.4, 0.095, 1, 50]], send: { room: 0.1, echo: 0.105, when: 'end' } },
    { plays: 'air', level: 0.38, air: [3100, 0.87, 0.091, 9, 280], send: { room: 0.1 } },
    // Two octaves up, glass: the doubling climbs with the light.
    { plays: 'tones', level: 0.055, tones: [[4, 1, 2, 240]], pan: 0.12, light: [[0.4, 0], [0.8, 1]], send: { room: 0.1, echo: 0.105, when: 'end' } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.043, pan: -0.4, force: 0.25, dark: 1200, body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.1 } },
    {
      plays: 'clarinet', only: 'alone', level: 0.061, light: [[0.2, 0.86], [0.4, 0.97]], pan: -0.37, dark: [1650, 16000],
      partials: [1, 0.115, 0.32, 0.045, 0.15, 0.025, 0.062, 0.015, 0.025],
      body: { rest: 0.53, settle: 100, attack: 58, bright: [9, 5.2] },
      breath: { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.18, 45] },
      eq: [[330, -4, 0.8], [1100, 3, 0.7]], send: { room: 0.1 }
    }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.07, force: 0.4, dark: 480, body: { rest: 0.32, settle: 185, attack: 24 }, breath: false, send: { room: 0.05 } },
    { plays: 'sub', level: 0.16, dark: 400, body: { rest: 0.32, settle: 185 } },
    { plays: 'cello', only: 'bar', octave: 1, level: 0.05, force: 0.3, dark: 900, light: [[0.45, 0], [0.8, 1]], body: { rest: 0.6, settle: 250, attack: 90, trembles: false }, send: { room: 0.1 } }
  ],
  figure: [
    // Wood while he runs; metal in the same seat when the world answers.
    { plays: 'marimba', level: 0.05, rings: 240, force: 0.35, pan: 0.6, touched: { rest: 0.1, settle: 60 }, send: { room: 0.1 }, answers: -12 },
    { plays: 'tones', level: 0.02, tones: [[1, 1, 6, 235], [4.07, 0.148, 2, 90]], pan: 0.6, send: { room: 0.1 }, answers: 12 },
    { plays: 'air', level: 0.02, air: [2650, 1.15, 0.2, 2, 40], pan: 0.6, answers: 12 },
    // The machine says it again from the other side, one semicorchea later: the wood on
    // every corchea and the current in between, two halves of one wheel.
    { plays: 'tones', level: 0.022, octave: 1, after: 0.25, tones: [[1, 1, 7, 125]], pan: -0.65, light: [[0.12, 0], [0.45, 1]], answers: -24 }
  ],
  bell: [
    { plays: 'celesta', level: 0.078, rings: 900, pan: 0.65, force: 0.45, send: { room: 0.1, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.71, light: [[0, 0.12], [1, 0.8]], opens: 145, closes: 20, tone: [300, 1700, 1.3], eq: [[350, -9, 0.8], [900, -8, 0.6]], send: { room: 0.15 } },
    { plays: 'analogue', level: 0.35, light: [[0, 0.65], [0.3, 0.75], [1, 0.45]], opens: 145, closes: 20, tone: [240, 800, 1.3], eq: [[170, -4, 0.8], [350, -5, 0.8], [900, -4, 0.6]], seats: [0, 0.9, -0.9], send: { room: 0.1 }, answers: -7 }
  ],
  dips: { by: 3, back: 240 },
  // His numbers, at every answer. The shaker steps back a little, and the skin of the heart comes a step forward to be counted.
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.19, answers: -9 },
    { plays: 'drumSkin', answers: 3.3, level: 0.42, dark: 500, thin: 190, eq: [[330, -7, 0.9]], send: { room: 0.05 } }
  ],
  shake: [
    { plays: 'shaker', level: 0.16, pan: 0.5, dark: [4200, 14000], light: [[0, 0.35], [1, 1]], send: { room: 0.1 }, answers: -4 },
    // The machine half: a wheel with a tooth on every step, one side and the other.
    { plays: 'tones', level: 0.07, hertz: 3150, tones: [[1, 1, 1, 22]], light: [[0, 0.6], [0.6, 1]], pan: 0.65, swings: true }
  ],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.12 } },
    { plays: 'brush', level: 0.17, pan: 0.4, light: [[0.4, 0], [0.8, 1]], send: { room: 0.1 } }
  ],
  swell: [{ plays: 'swell', level: 0.2, send: { room: 0.1 } }],
  jump: [{ plays: 'cry', level: 0.07, pan: -0.12, voice: [0.2, 0.6, 1, 0.6, 0.3, 0.1], bend: [7, 7], mouth: [640, 1100, 0.6], air: 1, lasts: 210, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.18, pan: 0.12, falls: [['drumSkin', 0, 1], ['knock', 75, 0.6], ['knock', 140, 0.45], ['splash', 205, 0.7]], send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.08, echo: 0.15 } }],
  found: [
    { plays: 'celesta', level: 0.08, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.12, far: 0.28 } },
    { plays: 'bell', keys: [0], octave: -2, level: 0.08, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  exit: { layer: { plays: 'vibraphone', level: 0.17, pan: 0.1, force: 0.45, send: { hall: 0.28 } }, after: 1200, cuts: true },
  beds: []
};
