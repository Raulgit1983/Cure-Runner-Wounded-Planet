import { describe, expect, it } from 'vitest';
import { CHOMPER_RULES as R, ChomperEncounter } from '@/game/systems/boss/ChomperEncounter';
import { HERO_HEIGHT } from '../../content/worldConfig';
import { songs } from '../../scores/songs';
import { aheadOf, CYCLE_SECONDS, heightOf, noteBeat, songBeat, songStart } from './arenaSpace';
import { createCueBot } from './bot';

describe('arena space', () => {
  it('keeps the order the rules rely on', () => {
    expect(aheadOf(R.projectileStartX)).toBeGreaterThan(2);
    expect(aheadOf(R.projectileEndX)).toBeLessThan(-2);
    expect(heightOf(R.lowY)).toBeLessThan(HERO_HEIGHT * 0.3);
    expect(heightOf(R.noteY)).toBeGreaterThan(HERO_HEIGHT);
    // Clear air between a standing head and the high discharge.
    expect(heightOf(R.highY + R.projectileRadius)).toBeGreaterThan(HERO_HEIGHT + 0.2);
  });
});

describe('the song of the encounter', () => {
  it('is exactly two bars per cycle and never runs backwards', () => {
    expect((8 / CYCLE_SECONDS) * 60).toBeCloseTo(songs.chomper.bpm, 9);
    const encounter = new ChomperEncounter();
    encounter.start();
    let before = -1;
    for (let i = 0; i < 60 * 12; i += 1) {
      const s = encounter.snapshot();
      if (s.phase === 'lost') break;
      const beat = songBeat(s);
      expect(beat).toBeGreaterThan(before);
      if (s.phase === 'attack' && s.phaseElapsed < 0.01) expect(beat % 8).toBeCloseTo(2, 1);
      before = beat;
      encounter.advance(1 / 60);
    }
  });

  it('has one written note for each one Chomper gives back', () => {
    expect(songs.chomper.phrases.M.notes).toHaveLength(R.notesToWin);
  });

  it('hears a caught note on the beat, as it is written, and at once enough', () => {
    for (const { at } of songs.chomper.phrases.M.notes) expect(at % 1).toBe(0);
    for (let beats = 8; beats < 16; beats += 0.01) {
      const beat = noteBeat(beats);
      expect(beat % 1).toBe(0);
      expect(beat).toBeGreaterThanOrEqual(beats - 1e-5);
      expect(beat - beats).toBeLessThan(1);
    }
  });

  it('begins on a bar, after the sixth note has been heard', () => {
    for (let beats = 8; beats < 16; beats += 0.01) {
      const start = songStart(beats);
      expect(start % 4).toBe(0);
      expect(start).toBeGreaterThanOrEqual(noteBeat(beats) + 2);
      expect(start - beats).toBeLessThan(7);
    }
  });

  it('can be won untouched by jumping on the cue', () => {
    const encounter = new ChomperEncounter();
    const bot = createCueBot();
    encounter.start();
    for (let i = 0; i < 60 * 60 && encounter.snapshot().phase !== 'won'; i += 1) {
      if (bot(encounter.snapshot())) encounter.jump();
      encounter.advance(1 / 60);
    }
    const s = encounter.snapshot();
    expect(s.phase).toBe('won');
    expect(s.lives).toBe(R.lives);
    expect(s.cycle).toBe(R.notesToWin - 1);
  });
});
