import type { Palette } from '../palette';

/**
 * A. A small chamber band of wood and breath, in a room of wood. The player is a
 * touch of wood and the reed that takes it up; the lighter the world, the more
 * the reed sings, until a flute joins an octave above. When the world answers, a
 * reed takes air; from the second answer on another one is with it, an octave
 * below. Between them something of wood strikes small and dry, and at dawn the
 * same broken chord passes from the wood to plucked strings.
 */
export const planetA: Palette = {
  volume: 0.6,
  trim: -1.05,
  space: {
    room: 'nook',
    echo: { beats: 0.75, again: 0.22, tone: 1800 },
    far: { beats: 1.5, again: 0.36, tone: 2600 }
  },
  loose: { level: 0.1, late: 8 },

  lead: [
    // The reed: it speaks, darkens and withdraws, and grows a little again in a long note.
    {
      plays: 'clarinet', level: 0.345, light: [[0, 0.72], [0.5, 1]], force: [0.55, 0.85], dark: [1100, 6500], eq: [[340, -6, 0.7], [1300, 3.5, 0.7]],
      body: { rest: 0.46, settle: 62, attack: 11, swell: 0.1, bright: [8, 3.8] }, send: { room: 0.16 }
    },
    // The point of light in front of it.
    { plays: 'kalimba', level: 0.23, rings: 220, force: 0.8, dark: [3200, 11000], eq: [[340, -7, 0.7]], send: { room: 0.16, echo: 0.105, when: 'end' } },
    // Dawn: somebody joins an octave above.
    { plays: 'flute', level: 0.08, octave: 1, pan: 0.12, light: [[0.4, 0], [0.75, 1]], body: { rest: 0.42, settle: 65, attack: 20 }, send: { room: 0.2 } },
    // Only when the whole world is awake: a small bell with every note of the last returns.
    { plays: 'glockenspiel', level: 0.05, octave: 1, pan: -0.12, rings: 420, force: 0.4, light: [[0.85, 0], [1, 1]], send: { room: 0.2 } }
  ],
  memory: [
    { plays: 'clarinet', only: 'shadow', level: 0.045, pan: -0.6, force: 0.25, dark: 1200, eq: [[300, -5, 0.7]], body: { rest: 0.55, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.2 } },
    // The one that takes air, and holds.
    {
      plays: 'clarinet', only: 'alone', level: 0.113, light: [[0.15, 0.85], [0.6, 1]], pan: -0.37, force: [0.35, 0.8], dark: [1400, 9000], eq: [[330, -6, 0.7], [1200, 3, 0.7]],
      body: { rest: 0.53, settle: 100, attack: 58, trembles: 410, bright: [9, 5.2] },
      breath: { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.18, 45] }, send: { room: 0.16 }
    },
    // The second time there are two of them, in two registers. The low one leaves its floor empty.
    {
      plays: 'bassClarinet', only: 'alone', octave: -1, level: 0.034, pan: -0.15, force: 0.35, dark: 900, thin: 200, light: [[0.25, 0], [0.4, 1]],
      body: { rest: 0.6, settle: 130, attack: 70, trembles: false }, send: { room: 0.16 }
    }
  ],
  bass: [
    { plays: 'bassClarinet', level: 0.215, force: 0.45, dark: 650, body: { rest: 0.4, settle: 185, attack: 24 }, send: { room: 0.06 } },
    { plays: 'pizzicato', only: 'bar', level: 0.19, rings: 700, force: 0.4, dark: 1000, send: { room: 0.08 } }
  ],
  figure: [
    // Short and dry: the bar, and the wood that touches it.
    { plays: 'marimba', level: 0.055, rings: 240, touched: { rest: 0.05, settle: 48 }, pan: 0.6, force: 0.6, dark: [2400, 9000], light: [[0.5, 1], [0.8, 0.5]], send: { room: 0.2 }, answers: 7 },
    { plays: 'air', level: 0.08, air: [1900, 1.15, 0.2, 2, 40], pan: 0.6, answers: 7 },
    // The same chord in the light, on the other side: gut instead of wood.
    { plays: 'pizzicato', level: 0.07, rings: 320, pan: -0.55, force: 0.55, dark: 4200, light: [[0.45, 0], [0.7, 1]], send: { room: 0.25 }, answers: 2 }
  ],
  bell: [
    { plays: 'vibraphone', level: 0.055, rings: 1400, pan: 0.5, force: 0.4, send: { room: 0.15, far: 0.3 } },
    { plays: 'glockenspiel', level: 0.03, rings: 700, pan: 0.6, force: 0.35, odds: 0.3, light: [[0.5, 0], [0.8, 1]], send: { room: 0.1, far: 0.3 } }
  ],
  pad: [
    {
      plays: 'strings', level: 0.7, light: [[0, 0.4], [0.5, 0.75], [1, 1]], opens: 145, closes: 20, tone: [340, 1900, 1.3],
      eq: [[175, 1, 0.8], [360, -8, 0.8], [900, -6, 0.6]], send: { room: 0.25 }
    },
    // The floor: one bow on the lowest voice. It leaves with the bass when the world answers.
    { plays: 'cello', voices: [0], level: 0.27, force: 0.3, dark: 420, body: { rest: 0.75, settle: 250, attack: 140, swell: 0.15 }, send: { room: 0.12 }, answers: -8 }
  ],
  dips: { by: 2.5, back: 320 },
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    // The floor of it leaves with the bass; the skin comes a step forward, so that the beat is still counted on a phone.
    { plays: 'drumLow', level: 0.17, answers: -9 },
    { plays: 'drumSkin', answers: 4, level: 0.52, dark: 500, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.06 } }
  ],
  shake: [{ plays: 'shaker', level: 0.2, pan: 0.5, dark: [4200, 15000], light: [[0, 0.25], [1, 1]], send: { room: 0.1 }, answers: -4 }],
  knock: [
    { plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.12 } },
    { plays: 'brush', level: 0.12, pan: 0.4, send: { room: 0.1 } }
  ],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.1 } }],
  jump: [{ plays: 'cry', level: 0.1, pan: -0.12, voice: [0.5, 0.12, 1, 0.1, 0.8, 0.08, 0.5, 0.05, 0.25], bend: [4, 5], mouth: [600, 950, 0.6], air: 2.2, lasts: 220, dark: 6000, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.36, pan: 0.12, falls: [['drumSkin', 0, 0.6], ['shaker', 0, 1], ['shaker', 70, 0.75], ['shaker', 125, 0.6], ['shaker', 215, 0.5], ['shaker', 270, 0.35], ['shaker', 370, 0.22]], send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.1 } }],
  found: [
    { plays: 'vibraphone', level: 0.09, rings: 1500, pan: 0.2, force: 0.5, send: { room: 0.15, far: 0.25 } },
    { plays: 'glockenspiel', level: 0.03, rings: 1200, pan: -0.2, force: 0.35, send: { hall: 0.12, far: 0.25 } }
  ],
  // The strings stop; one bar goes on in a big room, the only time it is heard.
  exit: { layer: { plays: 'vibraphone', level: 0.2, pan: 0.1, force: 0.4, send: { hall: 0.3 } }, after: 1200, cuts: true },
  beds: []
};
