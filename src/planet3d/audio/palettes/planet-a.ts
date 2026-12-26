import type { Palette } from '../palette';

/**
 * A. A small chamber band of wood and breath. The player is a reed with a small
 * strike of wood in front of it; when the world answers, two reeds take air, one
 * an octave under the other, and a marimba strikes short and dry between them.
 */
export const planetA: Palette = {
  volume: 0.6,
  trim: -0.7,
  space: {
    // A little air behind the two walls: the only room of the three bands during the run.
    room: 'nook',
    echo: { beats: 0.75, again: 0.22, tone: 1800 },
    far: { beats: 1.5, again: 0.36, tone: 2600 }
  },
  loose: { level: 0.1, late: 8 },

  lead: [
    // The reed sings the written value; a finger on wood says when it began.
    { plays: 'clarinet', level: 0.34, force: [0.55, 0.85], dark: [1000, 6500], eq: [[340, -7.5, 0.7], [1300, 5, 0.7]], body: { rest: 0.46, settle: 65, attack: 15 }, send: { room: 0.16 } },
    { plays: 'kalimba', level: 0.21, rings: 220, force: 0.5, dark: [1300, 9000], eq: [[340, -6, 0.7]], send: { room: 0.16, echo: 0.105, when: 'end' } },
    // Dawn: somebody joins an octave above.
    { plays: 'flute', level: 0.075, octave: 1, pan: 0.12, light: [[0.4, 0], [0.75, 1]], body: { rest: 0.42, settle: 65, attack: 20 }, send: { room: 0.15 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.045, pan: -0.65, force: 0.25, dark: 1200, eq: [[340, -3, 0.8]], body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.2 } },
    // Two reeds in two registers. The upper one takes air, and holds.
    {
      plays: 'clarinet', only: 'alone', level: 0.067, pan: -0.37, force: 0.55,
      body: { rest: 0.53, settle: 100, attack: 58, trembles: 410, bright: [9, 5.2] },
      breath: { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.18, 45] }, send: { room: 0.16 }
    },
    { plays: 'bassClarinet', only: 'alone', octave: -1, level: 0.024, pan: -0.15, force: 0.35, dark: 900, body: { rest: 0.6, settle: 130, attack: 70, trembles: false }, send: { room: 0.16 } }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.215, force: 0.45, dark: 650, body: { rest: 0.4, settle: 185, attack: 24 }, send: { room: 0.06 } },
    { plays: 'pizzicato', only: 'bar', level: 0.19, rings: 700, force: 0.4, dark: 1000, send: { room: 0.08 } }
  ],
  figure: [
    // Short and dry: the bar, and the wood that touches it.
    { plays: 'marimba', level: 0.045, rings: 240, touched: { rest: 0.05, settle: 45 }, pan: 0.6, force: 0.45, dark: [1800, 7000], send: { room: 0.1 }, answers: 9 },
    { plays: 'air', level: 0.05, air: [1900, 1.15, 0.2, 2, 40], pan: 0.6, answers: 9 }
  ],
  bell: [
    { plays: 'vibraphone', level: 0.08, rings: 1000, pan: 0.5, force: 0.4, send: { room: 0.15, far: 0.3 } },
    { plays: 'glockenspiel', level: 0.03, rings: 700, pan: 0.6, force: 0.35, odds: 0.3, light: [[0.5, 0], [0.8, 1]], send: { room: 0.1, far: 0.3 } }
  ],
  pad: [
    { plays: 'strings', level: 0.8, light: [[0, 0.45], [1, 1]], opens: 145, closes: 20, tone: [320, 1400, 1.3], eq: [[350, -7, 0.8], [900, -8, 0.6]], send: { room: 0.15 } },
    { plays: 'cello', voices: [0], level: 0.13, pan: -0.2, force: 0.3, dark: 500, light: [[0.2, 0], [0.5, 1]], body: { rest: 0.75, settle: 250, attack: 140 }, send: { room: 0.1 } }
  ],
  dips: { by: 1.5, back: 260 },
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.17, answers: -9 },
    { plays: 'drumSkin', level: 0.52, dark: 500, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.06 } }
  ],
  shake: [{ plays: 'shaker', level: 0.2, pan: 0.5, dark: [4200, 14000], light: [[0, 0.35], [1, 1]], send: { room: 0.1 } }],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.12 } },
    { plays: 'brush', level: 0.15, pan: 0.4, send: { room: 0.1 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.1 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.1 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.1 } }],
  found: [
    { plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.15, far: 0.25 } },
    { plays: 'glockenspiel', level: 0.03, rings: 1200, pan: -0.2, force: 0.35, send: { hall: 0.12, far: 0.25 } }
  ],
  // The strings stop; one bar goes on in a big room, the only time it is heard.
  exit: { layer: { plays: 'vibraphone', level: 0.2, pan: 0.1, force: 0.4, send: { hall: 0.3 } }, after: 1200, cuts: true },
  beds: []
};
