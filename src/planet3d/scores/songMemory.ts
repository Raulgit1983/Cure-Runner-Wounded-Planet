import type { EndingNote, SongMemory, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf } from '../game/notation';
import { endingOf } from './fourSongs';

/** What the encounter's song also needs: which single heads have come back. */
export interface HeadMemory {
  hasHead(phrase: WrittenPhrase, index: number): boolean;
}

/**
 * What the player has put into the song. A phrase caught whole stays for good;
 * a variation counts for its original, because both fill the same place.
 */
export const createSongMemory = (score: WrittenScore): SongMemory & HeadMemory => {
  const kept = new Set<string>();
  /** Heads ever caught, by slot, as beats inside the phrase. */
  const ever = new Map<string, Set<number>>();
  /**
   * Heads of the pass being run, one list per phrase. Two passes overlap: the
   * first head of a phrase is touched a moment before its bar line, and the
   * phrase before it is only over a moment after.
   */
  const passes = new Map<WrittenPhrase, Set<number>>();
  let answer: WrittenPhrase | null = null;

  const isIn = (phrase: WrittenPhrase, at: number) => ever.get(phrase.slot)?.has(at) === true;

  return {
    caught(phrase, index) {
      let pass = passes.get(phrase);
      // A head can be caught once per pass: seeing it again means a new one.
      if (!pass || pass.has(index)) passes.set(phrase, (pass = new Set()));
      pass.add(index);
      const beats = ever.get(phrase.slot) ?? new Set<number>();
      beats.add(phrase.notes[index].at);
      ever.set(phrase.slot, beats);
      if (pass.size === phrase.notes.length) {
        kept.add(phrase.slot);
        answer = phrase;
      }
    },
    passed(phrase) {
      passes.delete(phrase);
    },
    isKept: (slot) => kept.has(slot),
    get keptCount() {
      return kept.size;
    },
    hasHead: (phrase, index) => isIn(phrase, phrase.notes[index].at),
    takeAnswer() {
      const phrase = answer;
      answer = null;
      return phrase;
    },
    ending() {
      return endingOf(score).flatMap((part) =>
        part.phrase.notes.map(
          ({ at, beats, step }): EndingNote => ({
            beat: part.from + at,
            beats,
            midi: midiOf(part.score, step),
            // The worlds already run have closed their own songs: they are his.
            lead: part.score !== score || kept.has(part.phrase.slot) || isIn(part.phrase, at)
          })
        )
      );
    }
  };
};
