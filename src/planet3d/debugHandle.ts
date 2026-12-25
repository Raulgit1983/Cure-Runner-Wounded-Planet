import type { QualityTier } from './core/qualityLadder';
import type { PlanetRuntime, PlanetState } from './runtime';
import type { PlanetSession, SessionState } from './session';

export type DebugState = PlanetState & SessionState;

/** DEV only. Lets a script jump to any moment and look at it. */
export interface PlanetDebugHandle {
  /** Stops the live loop, advances the simulation and draws one picture. */
  step(seconds: number): DebugState;
  getState(): DebugState;
  /** Light of the planet, 0..1, applied at once. */
  setProgress(progress: number): DebugState;
  setQuality(tier: QualityTier | null): DebugState;
  /** Seconds into the opening shot; pass Infinity to skip it. */
  setIntro(seconds: number): DebugState;
  /** Back to the live loop. */
  resume(): void;
  /** A competent player takes over (or lets go). Works with `step` and live. */
  autoplay(on: boolean): DebugState;
  /** Steps until the condition holds or `limit` seconds pass, then draws. */
  until(test: (state: DebugState) => boolean, limit?: number): DebugState;
  readonly runtime: PlanetRuntime;
  readonly session: PlanetSession;
}

declare global {
  interface Window {
    __planet3d?: PlanetDebugHandle;
  }
}

export const attachDebugHandle = (runtime: PlanetRuntime, session: PlanetSession) => {
  const state = (): DebugState => ({ ...runtime.getState(), ...session.getState() });
  const redraw = () => {
    runtime.step(0);
    return state();
  };
  window.__planet3d = {
    runtime,
    session,
    autoplay(on) {
      session.autoplay(on);
      return state();
    },
    until(test, limit = 200) {
      runtime.stop();
      for (let waited = 0; waited < limit && !test(state()); waited += 1 / 60) runtime.advance(1 / 60);
      return redraw();
    },
    step(seconds) {
      runtime.step(seconds);
      return state();
    },
    getState: state,
    setProgress(progress) {
      runtime.stop();
      runtime.setProgress(progress, true);
      return redraw();
    },
    setQuality(tier) {
      runtime.setQuality(tier);
      return redraw();
    },
    setIntro(seconds) {
      runtime.stop();
      runtime.skipIntro();
      if (Number.isFinite(seconds)) runtime.rig.introTime = seconds;
      runtime.step(1 / 60);
      return state();
    },
    resume: () => runtime.start()
  };
  return () => {
    delete window.__planet3d;
  };
};
