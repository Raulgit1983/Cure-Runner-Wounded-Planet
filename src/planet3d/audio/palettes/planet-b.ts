import type { Palette } from '../palette';

/**
 * B. A music box and its works. The tine is the note, and a reed behind it,
 * hardly there, keeps its value; the machine is a mechanism that can be counted.
 * When the world answers it is the bellows of a small reed organ.
 */
export const planetB: Palette = {
  volume: 0.8,
  trim: 0,
  space: {
    room: 'walls',
    // December's echo, on every note: this band's own bet.
    echo: { beats: 0.75, again: 0.24, tone: 2000 },
    far: { beats: 1.5, again: 0.4, tone: 2400 }
  },
  loose: { level: 0.08, late: 6 },

  lead: [
    // The pluck of the first planet: the tone, its octave, its twelfth and a flash of metal.
    {
      plays: 'tones', level: 0.38, tones: [[1, 1, 4, 560], [2, 0.28, 3, 300], [3, 0.14, 3, 260], [5.4, 0.16, 1, 60]],
      dark: [1400, 9000], eq: [[340, -5, 0.7], [1400, 5, 0.6]], send: { room: 0.1, echo: 0.24, what: 'strike' }
    },
    { plays: 'musicBox', level: 0.13, octave: 1, rings: 360, force: 0.5, light: [[0, 0.35], [1, 1]], dark: [2400, 14000], send: { room: 0.06, echo: 0.2 } },
    { plays: 'clarinet', level: 0.13, force: 0.35, dark: 1700, eq: [[340, -4, 0.7]], body: { rest: 0.2, settle: 45 }, send: { room: 0.1 } },
    // The octave climbs in with the light.
    { plays: 'celesta', level: 0.11, octave: 1, pan: 0.12, rings: 500, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.08, echo: 0.25 } }
  ],
  memory: [
    { plays: 'vibraphone', only: 'shadow', level: 0.045, pan: -0.45, rings: 900, force: 0.3, send: { room: 0.15 } },
    // Free reeds with the odd partials in front, and the air of their bellows.
    {
      plays: 'organ', only: 'alone', level: 0.07, pan: -0.3, partials: [1, 0.16, 0.42, 0.07, 0.2, 0.04, 0.1, 0.02, 0.05],
      body: { rest: 0.53, settle: 100, attack: 58, bright: [9, 5.2] },
      breath: { through: [2700, 0.86], peak: 0.16, shape: [12, 125, 0.22, 45] }, send: { room: 0.1 }
    }
  ],
  bass: [
    { plays: 'sub', level: 0.18, dark: 400, eq: [[340, -2, 0.8]], body: { rest: 0.4, settle: 185 } },
    { plays: 'pizzicato', only: 'bar', level: 0.12, rings: 600, force: 0.3, dark: 900, send: { room: 0.06 } }
  ],
  figure: [
    { plays: 'tones', level: 0.045, octave: 1, tones: [[1, 1, 6, 235], [4.07, 0.15, 2, 90]], pan: 0.5, swings: true, answers: 6 },
    // The tick of the comb.
    { plays: 'air', level: 0.045, air: [2650, 1.15, 0.2, 2, 40], pan: 0.5, swings: true, answers: 6 }
  ],
  bell: [
    { plays: 'glockenspiel', level: 0.045, rings: 1000, pan: 0.55, force: 0.35, light: [[0.75, 0], [1, 1]], send: { room: 0.1, far: 0.35 } },
    { plays: 'celesta', level: 0.07, rings: 700, pan: 0.5, force: 0.4, light: [[0.75, 1], [1, 0.4]], send: { room: 0.1, far: 0.3 } }
  ],
  pad: [
    { plays: 'analogue', level: 0.24, light: [[0, 0.75], [1, 1]], opens: 145, closes: 20, tone: [230, 1100, 1.3], eq: [[350, -4, 0.8], [900, -6, 0.6]], seats: [0, 0.75, -0.7], send: { room: 0.12 } },
    { plays: 'organ', voices: [2], level: 0.028, pan: 0.45, dark: 1200, light: [[0.35, 0], [0.7, 1]], send: { room: 0.12 } }
  ],
  dips: { by: 1.5, back: 220 },
  answer: { by: { bass: -14, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.24, answers: -11 },
    { plays: 'drumSkin', level: 0.5, dark: 450, eq: [[330, -4, 0.9]], send: { room: 0.04 } }
  ],
  shake: [
    { plays: 'shaker', level: 0.16, pan: 0.5, dark: [4200, 14000], light: [[0, 0.3], [1, 1]], send: { room: 0.08 } },
    // The works of the toy: one tooth on each side, always on the step.
    { plays: 'air', level: 0.08, air: [6800, 2.5, 1, 1, 16], light: [[0.2, 0.3], [1, 1]], pan: 0.6, swings: true }
  ],
  knock: [{ plays: 'knock', level: 0.19, pan: -0.35, send: { room: 0.12 } }],
  swell: [{ plays: 'swell', level: 0.18, send: { room: 0.1, echo: 0.1 } }],
  stumble: [{ plays: 'stumble', level: 0.3, send: { room: 0.1 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.06, echo: 0.2 } }],
  found: [
    { plays: 'glockenspiel', level: 0.05, rings: 1500, pan: 0.2, force: 0.4, send: { hall: 0.12, far: 0.3 } },
    // The deep bell only where its own third belongs to the song.
    { plays: 'bell', keys: [0], octave: -2, level: 0.09, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  // The works stop, and one tine is still moving.
  exit: { layer: { plays: 'tones', level: 0.16, octave: 1, tones: [[1, 1, 4, 3000], [4.07, 0.12, 2, 1500]], send: { hall: 0.25 } }, after: 1200, cuts: true },
  beds: []
};
