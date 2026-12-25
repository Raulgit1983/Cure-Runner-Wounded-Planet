import type Phaser from 'phaser';
import { openJourney3D } from '@/planet3d';
import { confirmExit } from './confirmExit';

/** What the shared poster needs from the game that shows it. */
export interface JourneyPosterHost {
  /** Where the poster is drawn: the 2D game frame, or the 3D dialog. */
  readonly parent: HTMLElement;
  /** 2D only. */
  readonly scene?: Phaser.Scene;
  /** Opens the 3D journey. Without it the poster does not offer it. */
  openJourney3D?(): void;
  /** Asks before leaving; runs `leave` only on a yes. */
  confirmLeave(leave: () => void): void;
  /** Hands over the function that takes the poster away. */
  onTeardown(remove: () => void): void;
}

/** The 2D game sleeps underneath; its canvas must not hear the 3D scene's taps. */
export const phaserPosterHost = (scene: Phaser.Scene): JourneyPosterHost => {
  let planetOpen = false;
  return {
    parent: document.querySelector<HTMLElement>('.game-frame') ?? document.body,
    scene,
    confirmLeave: (leave) => confirmExit(scene, leave),
    onTeardown: (remove) => void scene.events.once('shutdown', remove),
    openJourney3D() {
      if (planetOpen) return;
      planetOpen = true;
      const { game } = scene;
      const { input } = game;
      const wasPaused = game.isPaused;
      const wasListening = input.enabled;
      let restored = false;
      const restore = () => {
        if (restored) return;
        restored = true;
        planetOpen = false;
        input.enabled = wasListening;
        if (!wasPaused) game.resume();
      };
      input.enabled = false;
      game.pause();
      openJourney3D({ onClose: restore }).catch(restore);
    }
  };
};
