import Phaser from 'phaser';

import { framebufferSize } from '@/game/config/renderScale';
import { BootScene } from '@/game/scenes/BootScene';

export const createGameConfig = (parent: string): Phaser.Types.Core.GameConfig => {
  return {
    banner: false,
    type: Phaser.AUTO,
    parent,
    width: framebufferSize.width,
    height: framebufferSize.height,
    backgroundColor: '#10141d',
    scene: [BootScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: framebufferSize.width,
      height: framebufferSize.height
    },
    // The cue layer owns the app's only AudioContext; Phaser's would sit unused.
    audio: { noAudio: true },
    input: {
      activePointers: 2,
      touch: {
        capture: true
      }
    },
    render: {
      antialias: true,
      antialiasGL: true,
      pixelArt: false,
      powerPreference: 'high-performance'
    }
  };
};
