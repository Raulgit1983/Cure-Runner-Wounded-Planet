import { InstancedMesh, Texture, type BufferGeometry, type Material, type Object3D } from 'three';

type Drawn = Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };

/**
 * When the device takes the picture away (WebGL calls it a lost context), all
 * that was uploaded is gone, but three.js would still try to delete it later,
 * in a context that no longer knows it. Said now, while nothing can be deleted,
 * it forgets; whatever is drawn after that is uploaded again by itself.
 */
export const letGo = (root: Object3D) => {
  const seen = new Set<{ dispose(): void }>();
  root.traverse((object) => {
    const { geometry, material } = object as Drawn;
    if (geometry) seen.add(geometry);
    if (object instanceof InstancedMesh) seen.add(object);
    for (const one of Array.isArray(material) ? material : material ? [material] : []) {
      seen.add(one);
      const values: unknown[] = Object.values(one);
      if ('uniforms' in one) for (const { value } of Object.values(one.uniforms as Record<string, { value: unknown }>)) values.push(value);
      for (const value of values) if (value instanceof Texture) seen.add(value);
    }
  });
  for (const resource of seen) resource.dispose();
};
