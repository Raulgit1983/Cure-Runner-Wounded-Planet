import { uiText } from '@/ui/nativeText';
import Phaser from 'phaser';

/**
 * Shared rounded panel button used by every in-game overlay (pause, help,
 * fail, finish, continuation). Moved verbatim out of JourneyScene so overlay
 * modules and the scene build identical buttons from one factory.
 */
export const createPanelButton = (
  scene: Phaser.Scene,
  label: string,
  width: number,
  onPress: () => void,
  fontSize = '15px',
  /** The way onward: at most one per panel, solid like the welcome's "Jugar". */
  primary = false
) => {
  const panel = scene.add.graphics();
  panel.fillStyle(primary ? 0xe6ff81 : 0x121a21, primary ? 1 : 0.94);
  panel.lineStyle(2, primary ? 0xf6ffd0 : 0xdde8cf, primary ? 0.5 : 0.16);
  panel.fillRoundedRect(-width * 0.5, -23, width, 46, 14);
  panel.strokeRoundedRect(-width * 0.5, -23, width, 46, 14);
  panel.fillStyle(primary ? 0xffffff : 0xf4ffd8, primary ? 0.16 : 0.03);
  // A sheen along the top edge, clear of the label. The radius may never exceed
  // half the height, or Phaser smears the shape.
  panel.fillRoundedRect(-width * 0.5 + 10, -19, width - 20, 8, 4);

  const text = uiText(scene, 0, 0, label, {
      fontFamily: 'Trebuchet MS, Verdana, sans-serif',
      fontSize: `${Math.max(15, parseFloat(fontSize))}px`,
      fontStyle: 'bold',
      color: primary ? '#14232d' : '#f7f6ec',
      stroke: '#0a1015',
      strokeThickness: primary ? 0 : 1,
      align: 'center'
    })
    .setOrigin(0.5)
    .setResolution(2);

  const hit = scene.add
    .rectangle(0, 0, width, 46, 0x000000, 0.001)
    .setInteractive({ useHandCursor: true });

  const button = scene.add.container(0, 0, [panel, text, hit]).setSize(width, 46);

  hit.on(
    'pointerdown',
    (
      _pointer: Phaser.Input.Pointer,
      _localX: number,
      _localY: number,
      event: Phaser.Types.Input.EventData
    ) => {
      event.stopPropagation();
      onPress();
    }
  );
  hit.on('pointerover', () => {
    button.setScale(1).setAlpha(1);
  });
  hit.on('pointerout', () => {
    button.setScale(1).setAlpha(0.98);
  });

  return button.setAlpha(0.98);
};
