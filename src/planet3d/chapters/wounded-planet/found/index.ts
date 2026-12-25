import { AdditiveBlending, CanvasTexture, Color, Group, Sprite, SpriteMaterial } from 'three';
import type { FoundObject, Kit } from '../../../contracts';
import { createToy } from '../../../render/toy';
import { buildNotaSol } from './notaSol';

/** Soft light behind it, so it never gets lost against the dawn. */
const lightCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  if (pen) {
    const wash = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    wash.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    wash.addColorStop(0.42, 'rgba(255, 255, 255, 0.42)');
    wash.addColorStop(1, 'rgba(255, 255, 255, 0)');
    pen.fillStyle = wash;
    pen.fillRect(0, 0, 128, 128);
  }
  return canvas;
};

/** World 1: the Nota Sol, waiting where the run ends. It faces the camera. */
export const createFound = (kit: Kit): FoundObject => {
  const { disposer } = kit;
  const node = new Group();
  /** Sways inside `node`, which only follows the camera. */
  const medal = new Group();
  const toy = createToy(kit, buildNotaSol(kit.detail === 'light'), { bones: [medal], thickness: 0.014, marks: 1.6 });
  const map = disposer.add(new CanvasTexture(lightCanvas()));
  const light = new Sprite(
    disposer.add(new SpriteMaterial({ map, color: new Color('#ffcf70'), blending: AdditiveBlending, depthWrite: false, transparent: true }))
  );
  light.position.z = -0.25;
  light.renderOrder = 1;
  // A step towards the camera: his horns pass behind it, not through it.
  const near = new Group();
  near.position.z = 0.7;
  near.add(light, medal);
  node.add(near, toy.node);
  node.visible = false;

  return {
    node,
    shown: 0,
    glow: 0,
    update(time, _seconds, camera, calm) {
      node.visible = this.shown > 0.01;
      if (!node.visible) return;
      node.quaternion.copy(camera.quaternion);
      // It turns once as it comes, then only sways, like something on a thread.
      const arriving = 1 - Math.min(1, this.shown * 1.04);
      medal.rotation.set(
        calm ? 0 : Math.sin(time * 0.9) * 0.05,
        calm ? 0.12 : Math.sin(time * 1.3) * 0.34 + arriving * Math.PI * 2,
        calm ? 0 : Math.sin(time * 1.1 + 0.6) * 0.05
      );
      toy.glow = 0.12 + this.glow * 0.34;
      toy.pose();
      light.scale.setScalar(2.3 + this.glow * 0.7);
      light.material.opacity = 0.3 + this.glow * 0.4;
    }
  };
};
