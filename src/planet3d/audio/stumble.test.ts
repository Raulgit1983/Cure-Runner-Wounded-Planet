import { describe, expect, it } from 'vitest';
import type { ChapterId } from '../contracts';
import { FIXED_STEP } from '../content/worldConfig';
import { createRunModel } from '../game/runModel';
import { songs } from '../scores/songs';
import { secondsUntil } from './stumble';

const lights = Array.from({ length: 73 }, (_, i) => [Math.sin(i), Math.cos(i), 0] as const);

describe('a beat after a stumble', () => {
  it('is where it always was while nobody stumbles', () => {
    for (const steady of [-0.3, 0, 0.1, 2]) expect(secondsUntil(steady, 1)).toBe(steady);
  });

  it.each(['wounded-planet', 'moonlight-mountain', 'black-forest'] as ChapterId[])('comes when the run of %s gets there', (id) => {
    const score = songs[id];
    const model = createRunModel({ score, lights });
    model.begin();
    /** Whoever never jumps trips over everything. */
    const clock: Array<{ time: number; beats: number; tempo: number }> = [];
    let stumbles = 0;
    for (let time = 0; model.phase === 'running' && time < 60; time += FIXED_STEP) {
      clock.push({ time, beats: model.beats, tempo: model.tempo });
      stumbles += model.step(FIXED_STEP).filter(({ type }) => type === 'hit').length;
    }
    expect(stumbles).toBeGreaterThan(3);
    let compared = 0;
    clock.forEach(({ time, beats, tempo }, index) => {
      if (tempo >= score.bpm) return;
      for (const steps of [5, 20, 60, 150]) {
        const later = clock[index + steps];
        // The next stumble is not known yet.
        if (!later || clock.slice(index, index + steps).some((one, k, all) => k > 0 && one.tempo < all[k - 1].tempo - 1e-9)) continue;
        compared += 1;
        const steady = ((later.beats - beats) * 60) / score.bpm;
        expect(Math.abs(secondsUntil(steady, tempo / score.bpm) - (later.time - time))).toBeLessThan(0.012);
      }
    });
    expect(compared).toBeGreaterThan(200);
  });
});
