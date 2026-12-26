import { BufferGeometry, Group, InstancedMesh, Mesh, ShaderMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { letGo } from './letGo';

describe('a lost picture', () => {
  it('lets go of everything drawn, once each, whether it is visible or not', () => {
    const gone: unknown[] = [];
    const watched = <T extends BufferGeometry | ShaderMaterial | Texture | InstancedMesh>(resource: T) => {
      (resource as BufferGeometry).addEventListener('dispose', () => gone.push(resource));
      return resource;
    };
    const texture = watched(new Texture());
    const geometry = watched(new BufferGeometry());
    const one = watched(new ShaderMaterial({ uniforms: { uDrawing: { value: texture }, uTime: { value: 0 } } }));
    const two = watched(new ShaderMaterial({ uniforms: { uDrawing: { value: texture } } }));
    const many = watched(new InstancedMesh(geometry, two, 3));
    const hidden = new Group();
    hidden.visible = false;
    hidden.add(many);
    const root = new Group();
    root.add(new Mesh(geometry, one), hidden);
    letGo(root);
    expect(new Set(gone)).toEqual(new Set([texture, geometry, one, two, many]));
    expect(gone).toHaveLength(5);
  });
});
