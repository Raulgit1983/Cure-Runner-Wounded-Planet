import type { Palette } from '../palette';

/**
 * The forest: wood, reed and skin, near and dry. The player is a bar of wood on
 * a hollow log, and a low clarinet holds what the wood has begun. When the world
 * answers, a bass clarinet breathes, an octave under him, with its keys. Until
 * the light comes there is nothing above the wood; then seeds, a brush and a
 * smaller bar an octave higher wake up.
 */
export const forest: Palette = {
  volume: 0.64,
  space: {
    room: 'walls',
    // Hardly used: this is the driest of the worlds.
    echo: { beats: 0.75, again: 0.15, tone: 1500 },
    far: { beats: 1.5, again: 0.25, tone: 1800 }
  },
  loose: { level: 0.1, late: 7 },

  lead: [
    { plays: 'woodBar', level: 0.42, force: [0.45, 0.85], dark: [4000, 10000], eq: [[330, -7, 0.6], [1500, 4, 0.6]], send: { room: 0.1 } },
    // Low in its colour rather than in its pitch: almost no even partials, and the high odd ones that buzz.
    {
      plays: 'bassClarinet', level: 0.28, force: [0.35, 0.6], dark: [1200, 5000], eq: [[340, -8, 0.6], [1300, 1.5, 0.7]],
      partials: [1, 0.012, 0.3, 0.012, 0.18, 0.01, 0.1, 0.01, 0.06, 0.008, 0.04, 0.006, 0.02],
      body: { rest: 0.4, settle: 52, attack: 24, swell: 0.1, trembles: 410 }, breath: { through: [1900, 0.8], peak: 0.05, shape: [10, 90, 0.35, 45] }, send: { room: 0.1 }
    },
    // The key of the reed says where each small note begins.
    { plays: 'air', level: 0.36, air: [2200, 1.1, 0.24, 2, 25] },
    { plays: 'woodBar', level: 0.07, octave: 1, pan: 0.12, force: 0.5, light: [[0.6, 0], [0.85, 1]], send: { room: 0.1 } }
  ],
  memory: [
    { plays: 'bassClarinet', only: 'shadow', level: 0.045, pan: -0.4, force: 0.25, dark: 800, body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.1 } },
    {
      plays: 'bassClarinet', only: 'alone', octave: -1, level: 0.086, pan: -0.25,
      partials: [1, 0.03, 0.6, 0.03, 0.38, 0.02, 0.2, 0.015, 0.1], eq: [[150, -7, 0.6]],
      body: { rest: 0.55, settle: 150, attack: 62, trembles: 500, bright: [14, 8] },
      breath: { through: [2100, 0.8], peak: 0.16, shape: [14, 140, 0.22, 50] }, send: { room: 0.12 }
    },
    // A bowed string an octave above it, later to speak.
    { plays: 'cello', only: 'alone', level: 0.073, pan: 0.4, force: 0.45, dark: [2000, 3200], light: [[0.2, 0.7], [0.7, 1]], body: { rest: 0.75, settle: 200, attack: 95, trembles: 500 }, send: { room: 0.12 } },
    // The pad of a key closes a hole: a small thud and a touch of air.
    { plays: 'tones', only: 'alone', hertz: 610, level: 0.06, pan: -0.25, tones: [[1, 0.3, 1.5, 26], [1.62, 0.16, 1, 16]] }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.158, force: 0.4, dark: 520, body: { rest: 0.32, settle: 185, attack: 20 }, send: { room: 0.04 } },
    { plays: 'pizzicato', level: 0.125, rings: 420, force: 0.5, dark: 900, send: { room: 0.05 } }
  ],
  figure: [
    { plays: 'slitBlock', level: 0.064, octave: 1, pan: 0.7, swings: true, force: 0.5, send: { room: 0.1 }, answers: 8 }
  ],
  bell: [{ plays: 'kalimba', level: 0.045, rings: 260, pan: 0.5, force: 0.4, send: { room: 0.1, far: 0.15 } }],
  pad: [
    // Hollow: the first and the third voice only, a bow that breathes once in every bar.
    { plays: 'cello', voices: [0], level: 0.095, pan: -0.35, force: 0.3, dark: 700, eq: [[350, -4, 0.8]], body: { rest: 0.7, settle: 300, attack: 220, swell: 0.5 }, send: { room: 0.1 } },
    { plays: 'cello', voices: [2], level: 0.08, pan: 0.6, force: 0.3, dark: 700, eq: [[350, -4, 0.8]], body: { rest: 0.7, settle: 300, attack: 300, swell: 0.5 }, send: { room: 0.1 } },
    { plays: 'strings', level: 0.42, light: [[0.2, 0], [0.8, 1]], opens: 145, closes: 20, tone: [320, 1400, 1.3], eq: [[350, -7, 0.8], [900, -8, 0.6]], send: { room: 0.12 } }
  ],
  dips: { by: 3, back: 320 },
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.158, answers: -9 },
    { plays: 'drumSkin', answers: 4, level: 0.32, dark: 520, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.05 } }
  ],
  shake: [
    // Something small that lives in the wood, and ticks.
    { plays: 'tones', hertz: 1720, level: 0.075, pan: 0.6, tones: [[1, 0.6, 1, 16], [1.53, 0.4, 0.8, 10]], light: [[0.45, 1], [0.8, 0.4]] },
    { plays: 'shaker', level: 0.23, pan: 0.5, dark: [4200, 14000], light: [[0.45, 0], [0.8, 1]], send: { room: 0.08 } }
  ],
  knock: [
    { plays: 'knock', level: 0.23, pan: -0.35, send: { room: 0.1 } },
    { plays: 'brush', level: 0.17, pan: 0.4, light: [[0.4, 0], [0.8, 1]], send: { room: 0.08 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, dark: [1200, 9000], send: { room: 0.1 } }],
  jump: [{ plays: 'cry', level: 0.11, pan: -0.12, voice: [1, 0.5, 0.6, 0.65, 0.7, 0.6, 0.5, 0.35, 0.2], bend: [6, 7], mouth: [600, 950, 0.9], air: 2.4, lasts: 190, dark: 5000, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.28, pan: 0.12, falls: [['drumSkin', 0, 1], ['knock', 80, 0.6], ['drumSkin', 150, 0.6], ['knock', 210, 0.35], ['shaker', 210, 0.6], ['shaker', 300, 0.35]], send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.08 } }],
  found: [{ plays: 'kalimba', level: 0.1, rings: 700, pan: 0.2, force: 0.5, send: { room: 0.1, far: 0.2 } }],
  // The wood stops; the forest goes on breathing, in a big room for the only time.
  exit: {
    layer: {
      plays: 'bassClarinet', octave: -1, level: 0.1, pan: -0.1, force: 0.3, dark: 1200,
      body: { rest: 0.6, settle: 700, attack: 260, trembles: 900 }, breath: { through: [1700, 0.8], peak: 0.12, shape: [120, 500, 0.4, 200] }, send: { hall: 0.3 }
    },
    after: 1500, cuts: true
  },
  beds: []
};
