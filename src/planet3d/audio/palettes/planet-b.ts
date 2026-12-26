import type { Palette } from '../palette';

/**
 * B. A music box and its works. The tine is the note, and a reed behind it
 * keeps its value; the machine is a mechanism that can be counted.
 * When the world answers it is the bellows of a small reed organ.
 */
export const planetB: Palette = {
  volume: 0.8,
  trim: 0.82,
  space: {
    room: 'walls',
    // December's echo: for the end of a phrase, the pins and good news. After every note it would be a strike nobody wrote.
    echo: { beats: 0.75, again: 0.24, tone: 1900 },
    far: { beats: 1.5, again: 0.4, tone: 2400 }
  },
  loose: { level: 0.08, late: 6 },

  lead: [
    // A tine of the comb, plucked on the beat and touched at once: it is the note.
    {
      plays: 'comb', level: 0.53, force: [0.35, 0.7], touched: { rest: 0.05, settle: 70 },
      dark: [1100, 14000], eq: [[340, -6, 0.7], [1300, 3, 0.6]], send: { room: 0.1, echo: 0.16, what: 'strike', when: 'end' }
    },
    // The reed is its shadow: it lets the tine speak first, and keeps the value to the end.
    { plays: 'clarinet', level: 0.128, force: 0.35, dark: [1300, 2400], eq: [[340, -7.5, 0.7], [1300, 4, 0.7]], body: { rest: 0.38, settle: 45, swell: 0.06, bright: [12, 5] }, send: { room: 0.13 } },
    // With the light the tune climbs: first the small box an octave above, then the hammers of a celesta. Always under the written note.
    { plays: 'musicBox', level: 0.08, octave: 1, rings: 270, force: 0.5, light: [[0.08, 0], [0.3, 0.35], [0.8, 1]], send: { room: 0.06, echo: 0.15, when: 'end' } },
    { plays: 'celesta', level: 0.05, octave: 1, pan: 0.12, rings: 380, force: 0.4, light: [[0.45, 0], [0.7, 1]], send: { room: 0.08, echo: 0.19, when: 'end' } }
  ],
  memory: [
    { plays: 'vibraphone', only: 'shadow', level: 0.045, pan: -0.65, rings: 900, force: 0.3, send: { room: 0.15 } },
    // Free reeds with the odd partials in front, and the air of their bellows.
    {
      plays: 'organ', only: 'alone', level: 0.129, pan: -0.37, dark: [1500, 14000], light: [[0.25, 0.71], [0.5, 1], [0.8, 0.84]], partials: [1, 0.2, 0.34, 0.08, 0.24, 0.06, 0.18, 0.04, 0.11, 0.03, 0.06],
      body: { rest: 0.53, settle: 100, attack: 58, bright: [8, 4] },
      breath: { through: [2700, 0.86], peak: 0.14, shape: [12, 125, 0.22, 45] }, eq: [[330, -3, 0.7]], send: { room: 0.1 }
    }
  ],
  bass: [
    { plays: 'sub', level: 0.2, dark: 400, eq: [[340, -2, 0.8]], body: { rest: 0.4, settle: 185 } },
    { plays: 'pizzicato', only: 'bar', level: 0.12, rings: 600, force: 0.3, dark: 900, send: { room: 0.06 } }
  ],
  figure: [
    // The short tines and their pins: round, a point of metal, and over. An octave up, so it steps back when the world sings.
    { plays: 'pin', level: 0.058, octave: 1, rings: 300, force: 0.5, pan: 0.7, swings: true, answers: -3, send: { echo: 0.2 } }
  ],
  bell: [
    { plays: 'celesta', level: 0.07, rings: 700, pan: 0.6, force: 0.4, light: [[0.97, 1], [1, 0]], send: { room: 0.1, far: 0.3 } },
    // Kept for the end: the small bars, and the deep bell where its own third belongs to the song.
    { plays: 'glockenspiel', level: 0.045, rings: 1000, pan: 0.55, force: 0.35, light: [[0.97, 0], [1, 1]], send: { room: 0.1, far: 0.35 } },
    { plays: 'bell', keys: [0], octave: -2, level: 0.05, rings: 2600, force: 0.5, light: [[0.97, 0], [1, 1]], send: { hall: 0.12 } }
  ],
  pad: [
    { plays: 'analogue', level: 0.26, light: [[0, 0.55], [1, 1]], opens: 145, closes: 20, tone: [230, 1700, 1.3], eq: [[170, -4, 0.8], [350, -6, 0.8], [900, -6, 0.6]], seats: [0, 0.9, -0.9], send: { room: 0.12 } },
    { plays: 'organ', voices: [2], level: 0.028, pan: 0.7, dark: [1000, 2600], light: [[0.35, 0], [0.7, 1]], send: { room: 0.12 } }
  ],
  dips: { by: 3, back: 220 },
  answer: { by: { bass: -18, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.14, answers: -14 },
    { plays: 'drumSkin', answers: 2.5, level: 0.39, dark: 450, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.04 } }
  ],
  shake: [
    // The escapement: tick on one side, tock on the other. It is the first of the works to be heard.
    { plays: 'tick', level: 0.12, pan: 0.45, swings: true, dark: [5000, 9000], light: [[0, 0.6], [1, 1]], send: { room: 0.08 }, answers: -3 },
    // With the light it runs twice as fast: another one, tiny, a small step behind.
    { plays: 'tick', level: 0.08, pan: -0.45, swings: true, after: 0.25, dark: 9000, light: [[0.2, 0], [0.45, 1]] },
    // Seeds, when the day comes.
    { plays: 'shaker', level: 0.13, pan: 0.5, dark: 6000, eq: [[2800, 5, 0.7]], light: [[0.35, 0], [0.8, 1]], send: { room: 0.08 }, answers: -4 }
  ],
  knock: [{ plays: 'lever', level: 0.17, pan: -0.35, send: { room: 0.12 } }],
  // Somebody winds the key, twice round, before each part.
  swell: [{ plays: 'key', level: 0.18, pan: 0.2, dark: 5200, send: { room: 0.1 } }],
  jump: [{ plays: 'cry', level: 0.056, pan: -0.12, voice: [0.6, 0.5, 0.8, 0.5, 0.7, 0.4, 0.4, 0.2], bend: [2, 3.5], mouth: [620, 1050, 0.6], air: 1.7, lasts: 200, dark: 4500, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.2, pan: 0.12, falls: [['lever', 0, 1], ['tick', 60, 0.8], ['tick', 105, 0.7], ['tick', 160, 0.55], ['tick', 235, 0.4], ['tick', 330, 0.28]], send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.06, echo: 0.2 } }],
  found: [
    { plays: 'glockenspiel', level: 0.05, rings: 1500, pan: 0.2, force: 0.4, send: { hall: 0.12, far: 0.3 } },
    // The deep bell only where its own third belongs to the song.
    { plays: 'bell', keys: [0], octave: -2, level: 0.09, rings: 3500, force: 0.5, send: { hall: 0.15 } }
  ],
  // The works stop, and one tine goes on: the one of the tune, that nobody touches any more.
  exit: { layer: { plays: 'comb', level: 0.3, octave: 1, rings: 4000, force: 0.5, send: { hall: 0.25 } }, after: 1200, cuts: true },
  beds: []
};
