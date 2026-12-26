import type { Palette } from '../palette';

/**
 * The moon: glass and breath. The player strikes a bar of glass, and a body of
 * air inside it keeps the note to its end; the moon answers with breath alone,
 * and only what it says has an echo. A small harp counts the waltz, plucked
 * strings mark its first beat, and the floor is light on purpose: up here
 * things weigh less.
 */
export const moon: Palette = {
  volume: 0.8,
  trim: 1.2,
  space: {
    room: 'walls',
    // The reflection: one beat later, and only of what the moon says or a phrase ends with.
    echo: { beats: 1, again: 0.3, tone: 2600 },
    far: { beats: 1.5, again: 0.36, tone: 3000 }
  },
  loose: { level: 0.07, late: 6 },

  lead: [
    // The note is the glass, and a finger on it at once.
    { plays: 'glass', level: 0.3, force: [0.45, 0.7], touched: { rest: 0.24, settle: 70 }, send: { room: 0.15, echo: 0.12, what: 'strike', when: 'end' } },
    // Its smaller sister, an octave up: hardly a note, more a glint.
    { plays: 'glass', level: 0.09, octave: 1, pan: 0.1, rings: 260, force: 0.6, light: [[0, 0.65], [1, 1]], send: { room: 0.15 } },
    // What keeps its value: a soft tone that leans into a long note, so that the glass flashes and then hums over the bows. Its air belongs to the moon.
    {
      plays: 'flute', level: 0.162, force: 0.35, partials: [1, 0.34, 0.14, 0.04], eq: [[380, -4, 0.8]],
      body: { rest: 0.55, settle: 60, swell: 0.13, trembles: 700 }, breath: false, send: { room: 0.15 }
    },
    // The octave is for the arrival.
    { plays: 'glockenspiel', level: 0.062, octave: 1, pan: 0.12, rings: 500, force: 0.4, light: [[0.6, 0], [0.9, 1]], send: { room: 0.06 } }
  ],
  memory: [
    { plays: 'flute', only: 'shadow', level: 0.03, pan: -0.6, force: 0.3, dark: 1600, body: { rest: 0.6, settle: 120, attack: 42, trembles: 410 }, breath: false, send: { room: 0.2 } },
    {
      plays: 'flute', only: 'alone', level: 0.056, pan: -0.42, force: 0.45, eq: [[380, -3, 0.8]], body: { rest: 0.8, settle: 160, attack: 100, swell: 0.12, trembles: 360 },
      breath: { through: [2600, 1.2], peak: 0.28, shape: [22, 160, 0.45, 60] }, send: { room: 0.2, echo: 0.3 }
    },
    // The rim of a glass, rubbed, on the other side: the player's own instrument, singing instead of ringing.
    { plays: 'organ', only: 'alone', level: 0.018, octave: 1, pan: 0.7, partials: [1, 0.03], body: { rest: 0.9, settle: 200, attack: 150, trembles: false }, breath: false, send: { room: 0.2, echo: 0.3 } }
  ],
  bass: [
    // It rises after the drum and the glass have spoken: the three together were the loudest moment of the song.
    { plays: 'sub', level: 0.17, dark: 420, eq: [[340, -2, 0.8]], light: [[0, 0.65], [0.5, 1]], body: { rest: 0.32, settle: 185, attack: 45 } },
    { plays: 'pizzicato', level: 0.075, rings: 700, force: 0.4, dark: 1100, send: { room: 0.06 } },
    // The first of three is for the whole hand.
    { plays: 'pizzicato', only: 'bar', level: 0.075, rings: 700, force: 0.4, dark: 1700, send: { room: 0.06 } }
  ],
  figure: [
    { plays: 'harp', level: 0.05, rings: 170, pan: 0.75, swings: true, force: 0.6, eq: [[330, -3, 0.8]], answers: 6, send: { room: 0.06 } }
  ],
  bell: [
    { plays: 'glass', level: 0.095, octave: -2, rings: 2600, pan: 0.7, force: 0.5, send: { room: 0.15, far: 0.3 } }
  ],
  pad: [
    // Cold at first, and then bowed: they trade places with the light.
    { plays: 'analogue', level: 0.2, light: [[0, 1], [1, 0.4]], opens: 145, closes: 20, tone: [260, 1000, 1.3], eq: [[170, -4, 0.8], [350, -7, 0.8], [900, -6, 0.6]], seats: [0, 0.9, -0.9, 0.5], send: { room: 0.2 } },
    { plays: 'strings', level: 0.145, octave: 1, light: [[0, 0.2], [1, 1]], opens: 145, closes: 20, tone: [900, 3000, 1.3], thin: 520, eq: [[900, -7, 0.6]], send: { room: 0.25 } }
  ],
  dips: { by: 3, back: 320 },
  answer: { by: { bass: -12, knock: -5, pad: -3 }, goes: 90, returns: 55 },

  heart: [
    { plays: 'drumLow', level: 0.14, light: [[0, 0.7], [0.5, 1]], answers: -9 },
    { plays: 'drumSkin', answers: 5, level: 0.25, light: [[0, 0.75], [0.5, 1]], dark: 500, thin: 190, eq: [[330, -4, 0.9]], send: { room: 0.04 } }
  ],
  // A thimble on a glass, and its other side.
  shake: [
    { plays: 'tones', hertz: 4700, level: 0.07, tones: [[1, 1, 1, 70], [1.51, 0.6, 1, 45], [2.27, 0.35, 1, 30]], pan: 0.6, swings: true, light: [[0, 0.3], [0.6, 0.5], [1, 1]] },
    { plays: 'shaker', level: 0.25, pan: 0.5, dark: [4200, 14000], light: [[0.2, 0.12], [0.6, 0.4], [1, 1]], send: { room: 0.08 } }
  ],
  knock: [{ plays: 'brush', level: 0.08, pan: -0.4, send: { room: 0.08 } }],
  swell: [{ plays: 'swell', level: 0.11, send: { room: 0.1, echo: 0.1 } }],
  jump: [{ plays: 'cry', level: 0.065, pan: -0.12, voice: [0.15, 0.2, 0.6, 0.2, 1, 0.15, 0.3], bend: [3, 5], mouth: [700, 1200, 0.8], air: 1.8, lasts: 250, dark: 6000, send: { room: 0.12 } }],
  stumble: [{ plays: 'fall', level: 0.15, pan: 0.12, falls: [['splash', 0, 1], ['brush', 0, 0.6], ['brush', 190, 0.3]], dark: 9000, send: { room: 0.12 } }],
  shield: [{ plays: 'bubble', level: 0.13, send: { room: 0.06, echo: 0.2 } }],
  found: [{ plays: 'glass', level: 0.065, rings: 1100, pan: 0.2, force: 0.5, send: { hall: 0.12, far: 0.3 } }],
  // The band has stopped, and a big glass is still sounding on the far side of the mountain.
  exit: { layer: { plays: 'glass', level: 0.1, octave: -1, rings: 4000, force: 0.2, send: { hall: 0.4 } }, after: 1400, cuts: true },
  beds: []
};
