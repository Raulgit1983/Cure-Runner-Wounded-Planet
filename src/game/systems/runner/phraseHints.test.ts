import { describe, expect, it } from 'vitest';

import { runnerConfig } from '@/game/content/runnerConfig';
import { runnerPhrases } from '@/game/content/runnerPhrases';

import { HINT_LEAD_PX, phraseHintAnchorX } from './phraseHints';

describe('teaching hints name something on screen', () => {
  it('anchors each hint to what its line talks about', () => {
    expect(phraseHintAnchorX(runnerPhrases.onboarding_jump!)).toBe(194); // the mud
    expect(phraseHintAnchorX(runnerPhrases.onboarding_double!)).toBe(170); // the hound
    expect(phraseHintAnchorX(runnerPhrases.onboarding_upper!)).toBe(214); // the ledge's near edge
    expect(phraseHintAnchorX(runnerPhrases.onboarding_reserve!)).toBe(82); // no obstacle: the first note
  });

  it('fires with the obstacle inside the frame and over a second to react', () => {
    expect(runnerConfig.hero.screenX + HINT_LEAD_PX).toBeLessThanOrEqual(360 - 20);
    expect(HINT_LEAD_PX / (runnerConfig.movement.baseSpeed * (1 + runnerConfig.movement.displaySpeedBonus)))
      .toBeGreaterThan(1);
  });
});
