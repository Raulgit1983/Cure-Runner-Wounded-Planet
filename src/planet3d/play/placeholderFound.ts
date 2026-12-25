import {
  AdditiveBlending,
  BackSide,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry
} from 'three';
import type { FoundObject, Kit } from '../contracts';

/**
 * What waits at the end of each world, in plain shapes until its builder draws
 * it: the Nota Sol, the mountain's fragment, and for the forest only a ring of
 * pale light, because what is found there is still Raúl's to decide.
 */
export type FoundKind = 'nota-sol' | 'moonlight-shard' | 'pending-neutral';

const CLEF: ReadonlyArray<readonly [number, number]> = [
  [-0.12, -0.92], [-0.02, -1.04], [0.12, -0.96], [0.12, -0.7], [0.02, -0.1], [-0.08, 0.55], [0.04, 0.96], [0.2, 0.82],
  [0.14, 0.5], [-0.14, 0.2], [-0.36, -0.12], [-0.26, -0.48], [0.08, -0.58], [0.34, -0.36], [0.26, -0.06], [0.0, -0.02],
  [-0.12, -0.2], [-0.02, -0.36]
];

const shapes: Record<FoundKind, { geometry: () => BufferGeometry; colour: string }> = {
  'nota-sol': {
    geometry: () =>
      new TubeGeometry(new CatmullRomCurve3(CLEF.map(([x, y]) => new Vector3(x * 0.72, y * 0.72, 0))), 90, 0.055, 7),
    colour: '#ffc94d'
  },
  'moonlight-shard': { geometry: () => new OctahedronGeometry(0.5).scale(0.62, 1.15, 0.5), colour: '#a9dbe4' },
  'pending-neutral': { geometry: () => new TorusGeometry(0.42, 0.07, 10, 40), colour: '#dfe8e0' }
};

const glowCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d');
  if (pen) {
    const wash = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    wash.addColorStop(0, 'rgba(255,255,255,0.8)');
    wash.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    wash.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = wash;
    pen.fillRect(0, 0, 64, 64);
  }
  return canvas;
};

export const createPlaceholderFound = ({ disposer }: Kit, kind: FoundKind): FoundObject => {
  const { geometry: create, colour } = shapes[kind];
  const geometry = disposer.add(create());
  const node = new Group();
  const body = new Mesh(geometry, disposer.add(new MeshBasicMaterial({ color: colour })));
  const ink = new Mesh(geometry, disposer.add(new MeshBasicMaterial({ color: '#2b2630', side: BackSide })));
  ink.scale.setScalar(1.09);
  const map = disposer.add(new CanvasTexture(glowCanvas()));
  const halo = new Sprite(
    disposer.add(new SpriteMaterial({ map, color: new Color(colour), blending: AdditiveBlending, depthWrite: false, transparent: true }))
  );
  node.add(halo, ink, body);
  node.visible = false;
  let shown = 0;
  let glow = 0;
  return {
    node,
    get shown() {
      return shown;
    },
    set shown(value) {
      shown = value;
    },
    get glow() {
      return glow;
    },
    set glow(value) {
      glow = value;
    },
    update(time, _seconds, camera, calm) {
      node.visible = shown > 0.01;
      node.quaternion.copy(camera.quaternion);
      const turn = calm ? 0 : Math.sin(time * 1.3) * 0.35;
      body.rotation.y = turn;
      ink.rotation.y = turn;
      halo.scale.setScalar(2.4 + glow * 1.6);
      halo.material.opacity = 0.35 + glow * 0.45;
    }
  };
};
