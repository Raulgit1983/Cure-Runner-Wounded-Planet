/**
 * Panels that appear by themselves (a hit, a fail, the finish) land under a
 * thumb that is still tapping to jump. Their buttons answer only once the
 * player has had time to see them.
 */
export const PANEL_ARM_MS = 400;

export class PanelArming {
  private shownAt = Infinity;

  /** `now` is the scene clock, so a hidden tab does not arm a panel by itself. */
  show(now: number) {
    this.shownAt = now;
  }

  reset() {
    this.shownAt = Infinity;
  }

  isReady(now: number) {
    return now - this.shownAt >= PANEL_ARM_MS;
  }
}
