import { describe, expect, it } from 'vitest';

import { PANEL_ARM_MS, PanelArming } from './panelArming';

describe('PanelArming', () => {
  it('ignores presses until the panel has been on screen long enough', () => {
    const arming = new PanelArming();
    expect(arming.isReady(99999)).toBe(false);
    arming.show(1000);
    expect(arming.isReady(1000 + PANEL_ARM_MS - 1)).toBe(false);
    expect(arming.isReady(1000 + PANEL_ARM_MS)).toBe(true);
    arming.reset();
    expect(arming.isReady(99999)).toBe(false);
  });
});
