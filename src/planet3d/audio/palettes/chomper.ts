import type { Palette } from '../palette';

/**
 * The encounter: a low reed with two voices. The player has the reed: a hollow
 * one, with a pad that shuts under it like a door and a low tone that
 * dies before it, so that each note he catches stands in front of what has been gathered.
 * What has been gathered is the other head: a soft horn in the dark. It does not
 * get louder from round to round so much as it finds company: a bow an octave
 * below, then the bell of the horn opens, and at the end a reed joins it, and
 * the two voices are one.
 *
 * Few players, a dry shore, long gaps: whatever warns him has room.
 */
export const chomper: Palette = {
  volume: 0.8,
  trim: 3.6,
  space: {
    room: 'walls',
    echo: { beats: 0.75, again: 0.22, tone: 1500 },
    far: { beats: 1.5, again: 0.34, tone: 1800 }
  },
  loose: { level: 0.07, late: 6 },
  lead: [
    // Odd partials in front, and what moves is a lid over them.
    {
      plays: 'bassClarinet', level: 0.3, partials: [1, 0.12, 0.43, 0.045, 0.18, 0.025, 0.085, 0.015, 0.04],
      body: { rest: 0.3, settle: 48, bright: [6.5, 2.6] },
      eq: [[420, -2.5, 0.8]],
      breath: { through: [1900, 0.8], peak: 0.2, shape: [6, 70, 0.2, 40], inner: 0.8 }, send: { room: 0.1 }
    },
    // The big tube answers an octave below the note, and is gone before it. No other world has this.
    { plays: 'tones', level: 0.2, tones: [[0.5, 1, 6, 480], [1, 0.8, 3, 240], [3.01, 0.16, 2, 90]], send: { room: 0.08, echo: 0.1, what: 'strike', when: 'end' } },
    // The pad that shuts.
    { plays: 'air', level: 0.26, air: [1150, 1.6, 0.3, 2, 45] }
  ],
  memory: [
    { plays: 'brass', only: 'shadow', level: 0.05, pan: -0.3, force: 0.3, body: { rest: 0.6, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.12 } },
    {
      plays: 'brass', only: 'alone', level: 0.08, pan: -0.24, force: [0.4, 0.5], dark: [750, 2600], eq: [[400, -3, 0.8]],
      body: { rest: 0.55, settle: 110, attack: 58, trembles: 420 },
      breath: { through: [1700, 0.8], peak: 0.13, shape: [14, 125, 0.22, 45] }, send: { room: 0.14 }
    },
    { plays: 'cello', only: 'alone', octave: -1, level: 0.05, pan: 0.2, force: 0.4, light: [[0.2, 0], [0.34, 0.7], [1, 0.85]], body: { rest: 0.6, settle: 140, attack: 70 }, send: { room: 0.12 } },
    { plays: 'clarinet', only: 'alone', level: 0.045, pan: 0.36, force: 0.35, light: [[0.6, 0], [0.68, 0.6], [1, 0.75]], body: { rest: 0.55, settle: 110, attack: 64, trembles: 410 }, breath: false, send: { room: 0.14 } }
  ],
  bass: [
    { plays: 'sub', level: 0.15, body: { rest: 0.4, settle: 185 } },
    { plays: 'cello', level: 0.085, octave: 1, force: 0.35, dark: 900, body: { rest: 0.45, settle: 180, attack: 26 }, send: { room: 0.08 } }
  ],
  // The back of the bow on a muffled string.
  figure: [
    { plays: 'pizzicato', level: 0.09, rings: 260, pan: -0.5, swings: true, force: 0.35, send: { room: 0.1, echo: 0.16 } },
    { plays: 'air', level: 0.085, air: [1500, 2.2, 0.5, 1, 26], pan: -0.5, swings: true }
  ],
  bell: [{ plays: 'bell', third: 'minor', level: 0.05, octave: -1, rings: 1800, pan: 0.22, force: 0.35, send: { far: 0.2 } }],
  pad: [
    { plays: 'analogue', level: 0.2, light: [[0, 0.8], [1, 1]], opens: 200, closes: 20, tone: [280, 950, 1.3], eq: [[170, -4, 0.8], [350, -4, 0.8]], seats: [0, 0.85, -0.85], send: { room: 0.1 } }
  ],
  dips: { by: 1.5, back: 240 },
  heart: [
    { plays: 'drumLow', level: 0.13 },
    { plays: 'drumSkin', level: 0.3, dark: 420, thin: 120, eq: [[330, -4, 0.9]], send: { room: 0.06 } }
  ],
  shake: [{ plays: 'shaker', level: 0.12, pan: 0.45, dark: [3000, 9000], send: { room: 0.1 } }],
  knock: [{ plays: 'knock', level: 0.16, pan: -0.35, send: { room: 0.14 } }],
  swell: [{ plays: 'swell', level: 0.14, dark: 2600, send: { room: 0.12 } }],
  jump: [{ plays: 'cry', level: 0.055, pan: -0.12, voice: [0.8, 0.6, 1, 0.9, 0.8, 0.5, 0.3], bend: [3, 4], mouth: [540, 900, 0.8], air: 1.8, lasts: 240, dark: 3000, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.16, pan: 0.12, falls: [['drumSkin', 0, 1], ['brush', 40, 0.8], ['brush', 190, 0.5], ['shaker', 330, 0.3]], dark: 3500, send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.1 } }],
  found: [{ plays: 'vibraphone', level: 0.09, octave: -1, rings: 1500, pan: 0.2, force: 0.4, send: { room: 0.15 } }],
  beds: []
};
