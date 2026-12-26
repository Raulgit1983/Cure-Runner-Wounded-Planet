import type { EndingNote, SymbolId, WrittenPhrase, WrittenScore } from '../contracts';
import type { Course } from '../game/course';
import { phraseBeats, symbols } from '../game/notation';

/**
 * How a world ends, as plain numbers. Everything is counted from the moment the
 * hero and the object meet, which is the beat of the last written note: that
 * note is still sounding while the light leaves his feet.
 */
export const ENDING = {
  /**
   * The world holds its breath: everything slows down and the lights lower a
   * little. Not more: the colour of the sky follows them, and a world that has
   * just woken up must not look asleep again while he holds what he found.
   */
  breath: 0.7,
  breathLight: 0.88,
  breathPace: 0.25,
  /** The ground has come to rest under him. */
  still: 1.15,
  /** Who takes the object from the ground rises to it by himself, this high. */
  lift: 0.8,
  /** The ring of light runs from his feet to the far side. */
  ring: { from: 0.85, to: 4.7 },
  /** The camera leaves in two steps; Tiburoncín circles him in between. */
  halfWay: { from: 1.7, to: 3.1, at: 0.44 },
  loop: { from: 2.3, to: 4.3 },
  allOut: { from: 4, to: 5.9 },
  /** The collected notes come up from the ground, in the order they were played. */
  notes: { from: 2.4, to: 4.9, flight: 1.15 },
  /** The world's own gesture. Each world starts its own from `cues.finale`. */
  wave: { from: 4.7, to: 6.7 },
  climb: { from: 6, every: 5 },
  /** The closing words, and the soonest moment for the card: they are read first. */
  line: 6.4,
  card: 8.4,
  /** Reduced motion: one cut, softened by a cross-fade, instead of a flight. */
  cut: 2.4
} as const;

/** Beats, counted back from the meeting. */
export const LAST_STRETCH = 16;
/** Share of the song after which the place where it ends can be seen. */
const SEEN_FROM = 0.6;

export interface Stretch {
  /** Beat of the last written note: the object waits there. */
  meet: number;
  /** From here on a column of light stands on the horizon. */
  seen: number;
  /** From here on the ground lights itself ahead. */
  lights: number;
  /** The song comes back whole here: one bar of heart alone after the last one. */
  theme: number;
  /** And here it is over. */
  over: number;
}

/** What a tap asks for during the ending. */
export type Haste = 'none' | 'words' | 'card';
/** Until here a tap is still the end of the run: he was jumping. */
const HURRY_AFTER = 2;
/** After this long without a touch, in seconds, a tap is meant: it is not a thumb still jumping. */
const MEANT_AFTER = 1.5;

/**
 * A tap brings the words sooner. It never takes their time away, and it does
 * not cut the song: for that he has to tap again once he has read them. Whoever
 * goes on drumming to the music hears it to the end. `rested`: seconds since
 * the touch before this one.
 */
export const hasteAfterTap = (haste: Haste, seconds: number, rested: number): Haste => {
  if (seconds >= ENDING.card) return rested >= MEANT_AFTER ? 'card' : haste;
  return haste === 'none' && seconds > HURRY_AFTER ? 'words' : haste;
};
/** How many times faster the ending goes: only on the way to the words. */
export const paceOfEnding = (haste: Haste, seconds: number) => (haste !== 'none' && seconds < ENDING.line ? 5 : 1);
/** The song he put together is heard whole before anything is asked of him. */
export const cardIsDue = (haste: Haste, seconds: number, songIsOver: boolean) =>
  seconds >= ENDING.card && (songIsOver || haste === 'card');

export const stretchOf = (course: Pick<Course, 'phrases' | 'start' | 'end' | 'score'>): Stretch => {
  const last = course.phrases[course.phrases.length - 1];
  const written = last?.written?.notes;
  // `at(-1)` does not exist before Safari 15.4.
  const note = written?.[written.length - 1];
  const meet = note ? last.start + note.at : course.end - course.score.meter;
  const theme = course.end + course.score.meter;
  return {
    meet,
    seen: course.start + (course.end - course.start) * SEEN_FROM,
    lights: meet - LAST_STRETCH,
    theme,
    over: theme + course.score.theme.length * phraseBeats(course.score)
  };
};

// ------------------------------------------------ what was collected, in order
/** One head the player touched, and where on the ground it stood. */
export interface Taken {
  phrase: WrittenPhrase;
  /** Which pass of the form, so that two passes are never drawn as one group. */
  pass: number;
  index: number;
  beat: number;
}

/** One sign of the orbit: a whole symbol, or what was caught of a group. */
export interface OrbitSign {
  /** `s`: a semicorchea by itself, when the rest of its group was missed. */
  symbol: SymbolId | 's';
  steps: number[];
  /** Beat on the ground, one per head. */
  beats: number[];
  /** When each head sounds in the song that comes back, in beats; -1: it does not. */
  sounds: number[];
  lasts: number[];
}

/**
 * The collected notes as signs, in playing order. A group caught whole keeps
 * its beam; what is left of a broken one is written the way a single note of
 * that value is written, so nothing on screen says a false length.
 */
export const orbitOf = (taken: readonly Taken[], score: WrittenScore, ending: readonly EndingNote[]): OrbitSign[] => {
  const length = phraseBeats(score);
  /** Where each note of the returning song came from: place in the bar and pitch. */
  const heard = new Map<string, { beat: number; beats: number }>();
  const position = new Map<string, { beat: number; beats: number }>();
  for (const note of ending) {
    if (!note.lead) continue;
    const place = Math.floor(note.beat / length);
    const phrase = score.phrases[score.theme[place]];
    const at = note.beat - place * length;
    const written = phrase?.notes.find((entry) => entry.at === at);
    if (!phrase || !written) continue;
    heard.set(`${phrase.slot} ${at} ${written.step}`, note);
    position.set(`${phrase.slot} ${at}`, note);
  }
  /** Pitches of the returning song that some collected head has exactly. */
  const exact = new Set(
    taken.map(({ phrase, index }) => `${phrase.slot} ${phrase.notes[index].at} ${phrase.notes[index].step}`)
  );
  const soundOf = (phrase: WrittenPhrase, index: number) => {
    const { at, step } = phrase.notes[index];
    const same = heard.get(`${phrase.slot} ${at} ${step}`);
    if (same) return same;
    // Caught only in the varied form: the song sings the original in its place.
    const place = position.get(`${phrase.slot} ${at}`);
    if (!place) return undefined;
    const original = [...heard].find(([, note]) => note === place)?.[0];
    return original && exact.has(original) ? undefined : place;
  };

  const signs: OrbitSign[] = [];
  for (let first = 0; first < taken.length; ) {
    const { phrase, pass, index } = taken[first];
    const { mark } = phrase.notes[index];
    let count = 1;
    while (
      first + count < taken.length &&
      taken[first + count].pass === pass &&
      phrase.notes[taken[first + count].index]?.mark === mark
    ) count += 1;
    const { symbol } = phrase.marks[mark];
    const whole = count === symbols[symbol].heads.length;
    const group = taken.slice(first, first + count);
    for (const part of whole ? [group] : group.map((one) => [one])) {
      const sounds = part.map((one) => soundOf(phrase, one.index));
      signs.push({
        symbol: whole ? symbol : phrase.notes[part[0].index].beats < 0.5 ? 's' : 'e',
        steps: part.map((one) => phrase.notes[one.index].step),
        beats: part.map((one) => one.beat),
        sounds: sounds.map((sound) => sound?.beat ?? -1),
        lasts: sounds.map((sound) => sound?.beats ?? 0)
      });
    }
    first += count;
  }
  return signs;
};
