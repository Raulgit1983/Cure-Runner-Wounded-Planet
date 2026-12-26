import { describe, expect, it } from 'vitest';
import { songs } from '../scores/songs';
import { heightOfStep, midiOf, parsePhrase, phraseBeats, soundingOf, symbols, valueOf } from './notation';

const all = Object.values(songs);
const phrasesOf = (score: (typeof all)[number]) => Object.values(score.phrases);

describe('written symbols', () => {
  it('last exactly as long as their heads', () => {
    for (const [id, spec] of Object.entries(symbols)) {
      if (id === 'r') {
        expect(spec.heads).toHaveLength(0);
        continue;
      }
      let at = 0;
      for (const head of spec.heads) {
        expect(head.at).toBe(at);
        at += head.beats;
      }
      expect(at).toBe(spec.beats);
    }
  });

  it('carry one beam or flag per halving of the beat', () => {
    for (const spec of Object.values(symbols)) {
      spec.heads.forEach((head, index) => {
        const lines = spec.flags + spec.beams.filter(([from, to]) => index >= from && index <= to).length;
        expect(lines).toBe(Math.max(0, Math.log2(1 / head.beats)));
      });
    }
  });

  it('refuse a bar that is not full, an unknown symbol and a beam off the beat', () => {
    expect(() => parsePhrase('q0 q1 | w0', 4)).toThrow();
    expect(() => parsePhrase('q0 z1 h2 | w0', 4)).toThrow();
    expect(() => parsePhrase('e0 ee(0,1) e0 h2 | w0', 4)).toThrow();
    expect(() => parsePhrase('ee(0) q0 h2 | w0', 4)).toThrow();
  });
});

describe.each(all.map((score) => [score.chapter, score] as const))('song of %s', (_name, score) => {
  it('fills every bar and never crosses a bar line', () => {
    for (const phrase of phrasesOf(score)) {
      let at = 0;
      for (const mark of phrase.marks) {
        expect(mark.at).toBe(at);
        const { beats } = symbols[mark.symbol];
        expect(Math.floor(at / score.meter)).toBe(Math.floor((at + beats - 0.25) / score.meter));
        at += beats;
      }
      expect(at).toBe(phraseBeats(score));
      expect(phrase.chords).toHaveLength(2);
    }
  });

  it('keeps every head on the grid with its own value', () => {
    for (const phrase of phrasesOf(score)) {
      for (const note of phrase.notes) {
        expect((note.at * 4) % 1).toBe(0);
        expect(note.value).toBe(valueOf(note.beats));
      }
    }
  });

  it('uses a lone eighth only inside the syncopation eighth, quarter, eighth', () => {
    for (const phrase of phrasesOf(score)) {
      const line = phrase.marks.map((mark) => mark.symbol).join(' ');
      expect(line.replaceAll('e q e', '').split(' ')).not.toContain('e');
    }
  });

  it('puts higher notes higher, on white keys only', () => {
    const white = new Set([0, 2, 4, 5, 7, 9, 11]);
    const steps = phrasesOf(score).flatMap((phrase) => phrase.notes.map((note) => note.step));
    for (const a of steps) {
      expect(white.has(midiOf(score, a) % 12)).toBe(true);
      for (const b of steps) {
        expect(Math.sign(heightOfStep(a) - heightOfStep(b))).toBe(Math.sign(midiOf(score, a) - midiOf(score, b)));
      }
    }
  });

  it('only names phrases it has', () => {
    for (const id of [...score.form, ...score.theme]) if (id !== 'R') expect(score.phrases[id]).toBeDefined();
  });
});

describe('what is new, and where', () => {
  const used = (chapter: keyof typeof songs) =>
    songs[chapter].form.flatMap((id) => (id === 'R' ? [] : songs[chapter].phrases[id].marks.map((mark) => mark.symbol)));

  it('comes one thing at a time', () => {
    const planet = used('wounded-planet');
    const { form, phrases } = songs['wounded-planet'];
    const opening = form.slice(0, form.indexOf('B1')).flatMap((id) => (id === 'R' ? [] : phrases[id].marks));
    expect(opening.some((mark) => mark.symbol === 'ee')).toBe(false);
    expect(planet).not.toContain('r');
    for (const fast of ['ssss', 'ess', 'sse'] as const) {
      expect(planet).not.toContain(fast);
      expect(used('moonlight-mountain')).not.toContain(fast);
      expect(used('black-forest')).toContain(fast);
    }
  });
});

describe('when a head sounds', () => {
  it('waits for its beat when touched early, and always ends on time', () => {
    expect(soundingOf({ beat: 4, beats: 1 }, 3.75)).toEqual({ beat: 4, beats: 1 });
    for (const beats of [0.25, 0.5, 1, 2, 3, 4]) {
      for (let late = 0; late <= 0.22; late += 0.01) {
        const sound = soundingOf({ beat: 8, beats }, 8 + late);
        expect(sound.beat).toBeGreaterThanOrEqual(8 + late - 1e-9);
        // A semicorchea touched at the very end of its time rings a hair longer.
        const over = sound.beat + sound.beats - (8 + beats);
        expect(over).toBeGreaterThanOrEqual(-1e-9);
        expect(over).toBeLessThanOrEqual(beats === 0.25 ? 0.1 : 1e-9);
      }
    }
  });

  it('is never silent when it lights, and a quick one sounds as it is touched', () => {
    for (const beats of [0.25, 0.5]) {
      for (let late = 0.01; late <= 0.22; late += 0.01) {
        const sound = soundingOf({ beat: 8, beats }, 8 + late);
        expect(sound.beat).toBe(8 + late);
        expect(sound.beats).toBeGreaterThanOrEqual(beats / 2);
      }
    }
  });
});
