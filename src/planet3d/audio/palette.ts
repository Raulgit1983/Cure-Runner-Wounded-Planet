import type { EchoSpec, PlaceName } from './space';

/**
 * Who plays what in a world, and how: plain data, meant to be read in one
 * sitting and changed by ear. `voices.ts` plays it; the notes come from the
 * score and are the same whatever is written here.
 *
 * A role is a short list of layers, all playing the same note. A layer is one
 * instrument with its loudness, its place between the speakers, what it gives
 * to room and echo, and how it follows the light of the world, 0 to 1.
 *
 * Times are in milliseconds and loudness is a peak, as an engineer writes them:
 * 0.3 is a full voice, 0.03 is somebody at the back.
 */

/** Hold their note for as long as it is written. */
export const HELD = ['clarinet', 'bassClarinet', 'flute', 'brass', 'organ', 'cello', 'sub'] as const;
/** Struck or plucked: they speak at once and die away. */
export const STRUCK = [
  'kalimba', 'marimba', 'vibraphone', 'musicBox', 'celesta', 'glockenspiel', 'bell', 'pizzicato', 'harp', 'piano',
  // The bars that the moon and the forest bring.
  'glass', 'woodBar', 'slitBlock',
  // The long tines of a musical box, and its short ones.
  'comb', 'pin'
] as const;
/**
 * The hands of the band. They have no pitch to be told. The heart is the whole drum, or its low sweep and its skin apart.
 * The last three are a mechanism: its tick and tock, a lever that falls, and the key that winds it, for a `swell`.
 */
export const HANDS = [
  'frameDrum', 'drumLow', 'drumSkin', 'shaker', 'brush', 'knock', 'swell', 'bubble', 'tick', 'lever', 'key', 'splash'
] as const;

/** Pairs of light and share, from dark to lit; straight lines between them. */
export type Curve = ReadonlyArray<readonly [light: number, share: number]>;

/** How much of a layer goes where, 0 to 1. The dry sound always goes out whole. */
export interface Send {
  /** The small room the palette has chosen. */
  room?: number;
  /** The hall of two seconds. Bells and endings, low: it makes mud. */
  hall?: number;
  /** The echo that keeps the beat. */
  echo?: number;
  /** The long echo, for bells that have time for it. */
  far?: number;
  /** What the echoes hear of a note: all of it, or only its first moment. */
  what?: 'all' | 'strike';
  /** Which notes they hear: every one, long ones and the last of a phrase, or only the last of a phrase. */
  when?: 'every' | 'long' | 'end';
}

interface Common {
  /** Loudest moment of a plain note (G4, on the first beat). */
  level: number;
  /** Octaves up or down from the written note. */
  octave?: -2 | -1 | 0 | 1 | 2;
  /** -1 left, 1 right. The tune, the bass and the heart stay near 0. */
  pan?: number;
  /** Changes sides with every note. */
  swings?: boolean;
  send?: Send;
  /** How present it is in each light. Without it, always. At a share of 0 it does not play at all. */
  light?: Curve;
  /** How hard it is played, 0 to 1: colour, not loudness. Two numbers: for a note that leans least and most. */
  force?: number | readonly [least: number, most: number];
  /** Lowpass in Hz; two numbers: it opens with the light, from the dark to full light. Highpass in Hz, and bumps or dips: [Hz, dB, Q]. */
  dark?: number | readonly [dark: number, lit: number];
  thin?: number;
  eq?: ReadonlyArray<readonly [hertz: number, decibels: number, q: number]>;
  /** It answers this many beats later: 0.5 at most, and never in the tune. */
  after?: number;
  /** It plays only some of the notes, 0 to 1. Always the same ones. Never in the tune. */
  odds?: number;
  /**
   * It plays only: long notes (a beat and a half or more); the first note of a
   * bar; what the memory sings under the player; what the memory sings alone.
   */
  only?: 'long' | 'bar' | 'shadow' | 'alone';
  /** It plays only these notes, 0 for C to 11 for B: a bell has a third of its own that not every chord wants. */
  keys?: readonly number[];
  /** dB in an answer, for this layer alone, instead of what `answer.by` says of its role. */
  answers?: number;
}

/** A held note as a gesture: it speaks, withdraws to a plateau, and stays there to its written end. */
export interface Gesture {
  /** The plateau, as a share of the first moment. */
  rest: number;
  /** Time constant of the way down to it, ms. */
  settle: number;
  /** Until it is all there, ms. */
  attack?: number;
  /** How much a long note grows in the middle, as a share. */
  swell?: number;
  /** A long note begins to tremble after this, ms. False: it never does. */
  trembles?: number | false;
  /** For winds and organ, a lid over their colour: a lowpass this many times the note, at first and once it has settled. */
  bright?: readonly [first: number, settled: number];
}
/** Air that goes with a held note from its beat to its end. It takes the place of the breath the instrument was born with. */
export interface Breath {
  /** The band it is heard in: Hz, and how narrow. */
  through: readonly [hertz: number, q: number];
  /** Its loudest moment, before that band, as a share of the note. */
  peak: number;
  /** ms to its peak; ms from the start until it has settled; what stays, as a share of the peak; ms to go, inside the note. */
  shape: readonly [rises: number, settles: number, stays: number, goes: number];
  /** On the notes between the first and the last of a phrase, this share of it. 1 if nothing is said. */
  inner?: number;
}
export interface HeldLayer extends Common {
  plays: (typeof HELD)[number];
  body?: Gesture;
  /** For winds and organ. `false`: none at all, for whoever is too far behind for it to be heard. */
  breath?: Breath | false;
  /** For winds and organ: how strong each partial is, the first being the note, instead of those they were born with. */
  partials?: readonly number[];
}
export interface StruckLayer extends Common {
  plays: (typeof STRUCK)[number];
  /**
   * Longest time it rings, ms. Tune, memory and bass are damped at their written
   * end all the same; for figure, bells and good news this is how long they sound.
   */
  rings?: number;
  /** A finger laid on it after the strike: what is left of it, and how soon (ms). Its own dying goes on underneath. */
  touched?: Pick<Gesture, 'rest' | 'settle'>;
  /** For the vibraphone: turns per second of its motor, and how deep. */
  motor?: readonly [hertz: number, depth: number];
  /** For the bell: the third it hides. Without it, a major one. */
  third?: 'minor' | 'major';
}
/** One tone of a strike: times the note, times the level, ms to its peak, ms to its end. */
export type Tone = readonly [ratio: number, gain: number, attack: number, end: number];
export interface TonesLayer extends Common {
  plays: 'tones';
  /** Pure tones that begin together. None outlives the written note. */
  tones: readonly Tone[];
  /** The pitch they are counted from, for a sound that is not a note. */
  hertz?: number;
}
export interface AirLayer extends Common {
  plays: 'air';
  /** A puff through a filter: Hz, Q, times the level, ms to its peak, ms to its end (85 % of the note at most). */
  air: readonly [hertz: number, q: number, gain: number, attack: number, end: number];
}
export interface HandLayer extends Common {
  plays: (typeof HANDS)[number];
}
/** The cry of a jump, shaped like a U: it falls to its note, turns there, and goes up as he does. */
export interface CryLayer extends Common {
  plays: 'cry';
  /** What is rubbed or blown: the strength of each partial. */
  voice: readonly number[];
  /** Semitones above its note, at the beginning and at the end. */
  bend: readonly [first: number, last: number];
  /** The mouth it comes out of: two places in Hz, and the share of the second. */
  mouth: readonly [low: number, high: number, share: number];
  /** The air that escapes with it, as a share. */
  air: number;
  /** ms. */
  lasts: number;
}
/** Several strokes of the hands, falling one after another: who, ms after the first, share of the level. */
export interface FallLayer extends Common {
  plays: 'fall';
  falls: ReadonlyArray<readonly [who: Exclude<(typeof HANDS)[number], 'swell' | 'key'>, at: number, share: number]>;
}
export type Layer = CryLayer | FallLayer | HeldLayer | StruckLayer | TonesLayer | AirLayer | HandLayer;

/** What holds the chords. */
export interface PadLayer extends Pick<Common, 'level' | 'octave' | 'pan' | 'send' | 'light' | 'dark' | 'thin' | 'eq' | 'force' | 'answers'> {
  /** The analogue pad and the section of strings stay for a whole song; the others play the chord as notes. */
  plays: 'analogue' | 'strings' | HeldLayer['plays'];
  /** Which voices of the chord it plays, 0 the lowest. Not for the analogue and the strings, which play them all. */
  voices?: readonly number[];
  body?: Gesture;
  breath?: Breath | false;
  /** Time constants of its entry, and of its end in a written silence, ms. */
  opens?: number;
  closes?: number;
  /** Lowpass in Hz in the dark and in full light, and the bend between. */
  tone?: readonly [dark: number, lit: number, bend: number];
  /** For the analogue: where each voice sits. It has no chorus then. */
  seats?: readonly number[];
  /** Through the chorus of three players. */
  chorus?: boolean;
}
export interface Bed extends Pick<Common, 'level' | 'pan' | 'send' | 'light' | 'dark' | 'thin' | 'eq'> {
  /** Specks of dust, or wind in the trunks or on the shore. */
  plays: 'dust' | 'forest' | 'shore';
  /** The note the wind sings, with its fifth. */
  sings?: number;
}

/**
 * What the band does while the world answers alone: who steps back and who comes
 * forward. Whatever moves is on its way before the answer begins and back before
 * the next phrase does, so that neither first beat is touched.
 */
export interface AnswerScene {
  /** dB for a whole role: below 0 it makes room, above 0 it comes forward. */
  by: Partial<Record<'bass' | 'figure' | 'bell' | 'heart' | 'shake' | 'knock' | 'pad', number>>;
  /** ms: the way there, over when the answer begins; the way back, over when it ends. Straight lines of amplitude. */
  goes: number;
  returns: number;
}
/** How the last song of a world ends: the band stops, and one single thing is still sounding. */
export interface Exit {
  /** Struck with the last note of the tune, and never damped with it. */
  layer: Layer;
  /** For how long after the band has stopped, ms. */
  after: number;
  /** The pad stops with the band, at once. Without this it dies away. */
  cuts?: boolean;
}

export interface Palette {
  /** Volume of the whole song. Makes songs of the same loudness out of different bands. */
  volume: number;
  /** The last word on it, in dB, for whoever sets two bands equally loud in the game and changes nothing else. */
  trim?: number;
  /** The way out rounds loud moments like an old tube, and holds them back. Without it, it only guards against the very loudest. */
  warm?: boolean;
  space: {
    room: PlaceName;
    /** For `send.echo` and `send.far`. */
    echo: EchoSpec;
    far: EchoSpec;
  };
  /** The band is made of people: how uneven its loudness is, as a share, and how late its notes, ms. Never the tune; never the time of the heart. */
  loose: { level: number; late: number };

  /** The player. At least one held layer, with a gesture. */
  lead: readonly Layer[];
  /** The song remembering, under him or alone. Its level is the one under him. */
  memory: readonly Layer[];
  bass: readonly Layer[];
  /** The broken chord. */
  figure: readonly Layer[];
  bell: readonly Layer[];
  pad: readonly PadLayer[];
  /** While the tune sounds the pad steps back this much, in dB, and takes this long to return, ms. */
  dips?: { by: number; back: number };
  answer?: AnswerScene;
  exit?: Exit;

  heart: readonly Layer[];
  shake: readonly Layer[];
  knock: readonly Layer[];
  /** The breath before a new part. */
  swell: readonly Layer[];
  /** Every jump, as low as it can be and still be there. */
  jump: readonly Layer[];
  /** A trip, a bubble that takes a knock, and good news: three notes going up. */
  stumble: readonly Layer[];
  shield: readonly Layer[];
  found: readonly Layer[];
  /** What is there all the time and nobody notices. */
  beds: readonly Bed[];
}

export type Role = 'lead' | 'memory' | 'bass' | 'figure' | 'bell' | 'heart' | 'shake' | 'knock' | 'swell' | 'jump' | 'stumble' | 'shield' | 'found';
/** The volume of the band as a factor. */
export const volumeOf = ({ volume, trim = 0 }: Pick<Palette, 'volume' | 'trim'>) => volume * 10 ** (trim / 20);

export const isHeld = (layer: { plays: string }): layer is HeldLayer => (HELD as readonly string[]).includes(layer.plays);
export const isStruck = (layer: { plays: string }): layer is StruckLayer => (STRUCK as readonly string[]).includes(layer.plays);

/** Where a lowpass stands in that light: by steps that sound equal. */
export const darkAt = (dark: number | readonly [number, number], light: number) =>
  typeof dark === 'number' ? dark : dark[0] * (dark[1] / dark[0]) ** light;

/** The share a curve gives in that light. */
export const shareAt = (curve: Curve | undefined, light: number) => {
  if (!curve) return 1;
  const next = curve.findIndex(([at]) => at > light);
  if (next < 0) return curve[curve.length - 1][1];
  if (next === 0) return curve[0][1];
  const [from, before] = curve[next - 1];
  const [to, after] = curve[next];
  return before + ((after - before) * (light - from)) / (to - from);
};
