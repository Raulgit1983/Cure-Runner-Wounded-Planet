import type { SongMemory, WrittenPhrase } from '../contracts';
import type { Course } from '../game/course';

/**
 * Which bar is on the paper. A page is turned as soon as there is nothing left
 * to catch on it, so that the next bar can be read before it is played. When
 * the world answers, what it sings back is written too.
 */
export interface Pages {
  /** Entry of the form on the paper, and which of its two bars. */
  readonly entry: number;
  readonly bar: 0 | 1;
  /** Null: nothing is written there. */
  readonly phrase: WrittenPhrase | null;
  /** Heads in gold, as indices into the notes of that phrase. */
  readonly gold: ReadonlySet<number>;
  /** Head of an answer that is sounding now, or -1. */
  readonly sounding: number;
  /** A head has been heard. True if it stands on this page. */
  ink(entry: number, index: number, beats: number): boolean;
  /** True if there is something new to paint. */
  step(beats: number): boolean;
  /** What the world sings in that entry. Whoever asks first settles it. */
  answerOf(entry: number): WrittenPhrase | null;
  /** The same for the first answer from `entry` on: the music may ask a little ahead of it. */
  nextAnswer(entry: number): WrittenPhrase | null;
}

/** The last head stays this long in gold before the page is turned. In beats. */
const SEEN = 0.3;
/** At the latest, whatever is left: before the second bar, before a new phrase. */
const LATEST = { bar: 0.25, phrase: 0.5 };
/** An answer comes and goes with its song: no page before or after it is turned sooner. */
const AROUND_ANSWER = 2;

type Written = Pick<Course, 'phrases' | 'notes' | 'score'>;

export const createPages = (course: Written, memory: Pick<SongMemory, 'takeAnswer'>): Pages => {
  const { phrases, score } = course;
  const { meter } = score;
  const answers = new Map<number, WrittenPhrase | null>();
  const gold = new Set<number>();
  let entry = 0;
  let bar: 0 | 1 = 0;
  let phrase: WrittenPhrase | null = null;
  let sounding = -1;
  /** Beat of the last sign on this page, heads and rests alike. */
  let lastSign = 0;
  let inkedAt = Number.NEGATIVE_INFINITY;

  const answerOf = (index: number) => {
    let answer = answers.get(index);
    if (answer === undefined) answers.set(index, (answer = memory.takeAnswer()));
    return answer;
  };

  const lay = () => {
    const from = bar * meter;
    lastSign = from;
    if (phrase) {
      for (const { at } of phrase.notes) if (at >= from && at < from + meter) lastSign = Math.max(lastSign, at);
      for (const at of phrase.rests) if (at >= from && at < from + meter) lastSign = Math.max(lastSign, at);
    }
    lastSign += phrases[entry].start;
  };
  const open = (index: number) => {
    entry = index;
    bar = 0;
    const { written } = phrases[index];
    phrase = written ?? answerOf(index);
    gold.clear();
    // What the world sings back is his already.
    if (!written) phrase?.notes.forEach((_, head) => gold.add(head));
    lay();
  };

  /** Something on this page may still be caught. */
  const waits = (from: number) => {
    for (const note of course.notes) {
      if (note.phrase === entry && note.state === 'waiting' && note.beat >= from && note.beat < from + meter) return true;
    }
    return false;
  };
  const isOver = (beats: number) => {
    const from = phrases[entry].start + bar * meter;
    const end = from + meter;
    if (beats >= end - (bar ? LATEST.phrase : LATEST.bar)) return true;
    const isAnswer = !phrases[entry].written;
    if (bar ? isAnswer || !phrases[entry + 1].written : false) {
      return beats >= Math.max(end - AROUND_ANSWER, lastSign + SEEN) && !waits(from);
    }
    // Within an answer the page follows the song.
    return !isAnswer && beats >= Math.max(lastSign, inkedAt) + SEEN && !waits(from);
  };

  open(0);

  return {
    get entry() {
      return entry;
    },
    get bar() {
      return bar;
    },
    get phrase() {
      return phrase;
    },
    gold,
    get sounding() {
      return sounding;
    },
    answerOf,
    nextAnswer(index) {
      for (let i = Math.max(0, index); i < phrases.length; i += 1) if (!phrases[i].written) return answerOf(i);
      return null;
    },
    ink(index, head, beats) {
      if (index !== entry) return false;
      gold.add(head);
      inkedAt = beats;
      return true;
    },
    step(beats) {
      let news = false;
      while ((bar === 0 || entry + 1 < phrases.length) && isOver(beats)) {
        if (bar) open(entry + 1);
        else {
          bar = 1;
          lay();
        }
        news = true;
      }
      let heard = -1;
      if (phrase && !phrases[entry].written) {
        const at = beats - phrases[entry].start;
        for (let i = 0; i < phrase.notes.length; i += 1) {
          const note = phrase.notes[i];
          if (at >= note.at && at < note.at + note.beats) heard = i;
        }
      }
      if (heard !== sounding) {
        sounding = heard;
        news = true;
      }
      return news;
    }
  };
};
