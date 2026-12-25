import type { EndingNote, SongMemory, WrittenPhrase, WrittenScore } from '../contracts';
import { midiOf, phraseBeats } from '../game/notation';

/**
 * What the player has put into the song. A phrase caught whole stays for good;
 * a variation counts for its original, because both fill the same place.
 */
export const createSongMemory = (score: WrittenScore): SongMemory => {
  const kept = new Set<string>();
  /** Heads ever caught, by slot, as beats inside the phrase. */
  const ever = new Map<string, Set<number>>();
  const now = new Set<number>();
  let answer: WrittenPhrase | null = null;

  return {
    caught(phrase, index) {
      now.add(index);
      const beats = ever.get(phrase.slot) ?? new Set<number>();
      beats.add(phrase.notes[index].at);
      ever.set(phrase.slot, beats);
      if (now.size === phrase.notes.length) {
        kept.add(phrase.slot);
        answer = phrase;
      }
    },
    passed() {
      now.clear();
    },
    isKept: (slot) => kept.has(slot),
    get keptCount() {
      return kept.size;
    },
    takeAnswer() {
      const phrase = answer;
      answer = null;
      return phrase;
    },
    ending() {
      return score.theme.flatMap((id, place) => {
        const phrase = score.phrases[id];
        return phrase.notes.map(
          ({ at, beats, step }): EndingNote => ({
            beat: place * phraseBeats(score) + at,
            beats,
            midi: midiOf(score, step),
            lead: kept.has(phrase.slot) || ever.get(phrase.slot)?.has(at) === true
          })
        );
      });
    }
  };
};
