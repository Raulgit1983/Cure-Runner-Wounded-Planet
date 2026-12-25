import { CanvasTexture, LinearMipmapLinearFilter, type Matrix4, type Object3D, Vector3 } from 'three';
import type { Disposer } from '../../render/disposer';
import type { Toy } from '../../render/toy';

const PIXELS = 128;

/**
 * His own shape in one small picture, for the shadow he throws on the ground.
 * Drawn once with a 2D pen from the very triangles of the model, seen from the
 * front, so no shadow map and no second render are needed.
 */
export const drawSilhouette = (
  toy: Toy,
  bones: readonly Object3D[],
  /** World units across the picture, and height of the feet in it (0..1). */
  { canvas: units, footline, ground }: { canvas: number; footline: number; ground: number },
  disposer: Disposer
) => {
  const picture = document.createElement('canvas');
  picture.width = picture.height = PIXELS;
  const pen = picture.getContext('2d');
  if (pen) {
    toy.pose();
    const { position, aBone } = toy.body.geometry.attributes;
    const index = toy.body.geometry.index!;
    const places: Matrix4[] = bones.map((bone) => bone.matrixWorld);
    const p = new Vector3();
    const scale = PIXELS / units;
    pen.beginPath();
    for (let i = 0; i < index.count; i += 3) {
      for (let corner = 0; corner < 3; corner += 1) {
        const vertex = index.getX(i + corner);
        p.fromBufferAttribute(position, vertex).applyMatrix4(places[aBone.getX(vertex)]);
        const x = PIXELS / 2 + p.x * scale;
        const y = PIXELS * (1 - footline) - (p.y - ground) * scale;
        if (corner === 0) pen.moveTo(x, y);
        else pen.lineTo(x, y);
      }
      pen.closePath();
    }
    pen.fillStyle = pen.strokeStyle = '#000';
    // The outline closes the hairlines between two triangles.
    pen.lineWidth = 1.5;
    pen.stroke();
    pen.fill('nonzero');
  }
  const texture = disposer.add(new CanvasTexture(picture));
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
};
